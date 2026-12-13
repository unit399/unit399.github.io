/*
 * Mühürdar dice verifier. MIT licence (see LICENSE).
 *
 * Recomputes every throw of a Mühürdar record ("kazı fişi") with the
 * browser's (or Node's) own Web Crypto: SHA-256 for the seal, HMAC-SHA256
 * for the dice. Shares no code with the app. The scheme is in SPEC.md.
 */
(function (root) {
  'use strict';

  const enc = new TextEncoder();
  const subtle = (root.crypto || {}).subtle;

  function hexToBytes(hex) {
    const h = String(hex).trim().toLowerCase();
    if (h.length % 2 !== 0 || !/^[0-9a-f]*$/.test(h)) throw new Error('not a hex string: ' + hex);
    const out = new Uint8Array(h.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(2 * i, 2), 16);
    return out;
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function sha256(bytes) {
    return new Uint8Array(await subtle.digest('SHA-256', bytes));
  }

  const keyCache = new Map();
  async function hmac(keyBytes, msgBytes) {
    const id = bytesToHex(keyBytes);
    let key = keyCache.get(id);
    if (!key) {
      key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      keyCache.set(id, key);
    }
    return new Uint8Array(await subtle.sign('HMAC', key, msgBytes));
  }

  /** The player's seed as it enters the dice: trimmed, nothing else. */
  function normalizeSeed(seed) {
    return String(seed).trim();
  }

  /**
   * The bytes of HMAC-SHA256(key, message), then of "message:1",
   * "message:2", ... Records every block for the step-by-step view.
   */
  function byteStream(keyBytes, message) {
    let block = [];
    let pos = 0;
    let n = -1;
    const trace = [];
    return {
      trace,
      async next() {
        if (pos >= block.length) {
          n++;
          const m = n === 0 ? message : message + ':' + n;
          block = await hmac(keyBytes, enc.encode(m));
          trace.push({ message: m, digest: bytesToHex(block), used: [] });
          pos = 0;
        }
        const b = block[pos++];
        return b;
      },
      /** A uniform integer below `bound` (1..256), by rejection. */
      async below(bound) {
        const limit = 256 - (256 % bound);
        for (;;) {
          const b = await this.next();
          if (b < limit) return b % bound;
        }
      },
    };
  }

  /** `count` dice: bytes below 252 give byte % 6 + 1, the rest are skipped. */
  async function faces(keyBytes, message, count) {
    const s = byteStream(keyBytes, message);
    const out = [];
    while (out.length < count) {
      const b = await s.next();
      const step = s.trace[s.trace.length - 1];
      if (b < 252) {
        out.push((b % 6) + 1);
        step.used.push(b);
      } else {
        step.used.push(-b);
      }
    }
    return { dice: out, trace: s.trace };
  }

  /** A sealed bag of 36 tokens, six of each face, Fisher–Yates. */
  async function shuffle36(keyBytes, message) {
    const tokens = [];
    for (let f = 1; f <= 6; f++) for (let i = 0; i < 6; i++) tokens.push(f);
    const s = byteStream(keyBytes, message);
    for (let i = tokens.length - 1; i > 0; i--) {
      const j = await s.below(i + 1);
      const t = tokens[i];
      tokens[i] = tokens[j];
      tokens[j] = t;
    }
    return tokens;
  }

  /** Replays the throws of a record under its key. */
  async function replayThrows(keyBytes, seed, mode, width, throws) {
    const counts = new Map();
    const bags = new Map();
    const bagNo = new Map();
    const out = [];
    for (const t of throws) {
      const n = counts.get(t.seat) || 0;
      counts.set(t.seat, n + 1);
      let got;
      if (mode === 'torba') {
        got = [];
        for (let i = 0; i < t.slots.length; i++) {
          let bag = bags.get(t.seat);
          if (!bag || bag.length === 0) {
            const b = bagNo.get(t.seat) || 0;
            bagNo.set(t.seat, b + 1);
            bag = await shuffle36(keyBytes, seed + ':t' + t.seat + ':' + b);
            bags.set(t.seat, bag);
          }
          got.push(bag.shift());
        }
      } else {
        const stream = mode === 'ayni' ? 'a' : 'p' + t.seat;
        const { dice } = await faces(keyBytes, seed + ':' + stream + ':' + n, width);
        got = t.slots.map((s) => dice[s]);
      }
      const ok = got.length === t.values.length && got.every((v, i) => v === t.values[i]);
      out.push({ index: out.length, seat: t.seat, n, slots: t.slots, want: t.values, got, ok });
    }
    return out;
  }

  /** Reads a "muhurdar 1" record. */
  function parse(text) {
    const lines = String(text)
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+$/, ''))
      .filter((l) => l.trim().length > 0);
    if (!lines.length || lines[0].trim() !== 'muhurdar 1') throw new Error('The first line must be "muhurdar 1".');
    const rec = { game: null, mode: 'normal', width: 0, seal: null, seed: null, key: null, seats: [], findOrder: [], throws: [], finds: [], intents: [], other: [] };
    for (const raw of lines.slice(1)) {
      const sp = raw.indexOf(' ');
      const word = sp < 0 ? raw.trim() : raw.slice(0, sp).trim();
      const rest = sp < 0 ? '' : raw.slice(sp + 1);
      switch (word) {
        case 'oyun': rec.game = rest.trim(); break;
        case 'duzen': rec.mode = rest.trim(); break;
        case 'genislik': rec.width = Number(rest.trim()); break;
        case 'muhur': rec.seal = rest.trim().toLowerCase(); break;
        case 'tohum': rec.seed = normalizeSeed(rest); break;
        case 'koltuk': rec.seats.push(rest.trim()); break;
        case 'buluntular': rec.findOrder = rest.trim().split(',').filter((s) => s.length); break;
        case 'anahtar': rec.key = rest.trim().toLowerCase(); break;
        case 'atis': {
          const p = rest.trim().split(/\s+/);
          if (p.length !== 3 || !/^\d+$/.test(p[0]) || !/^[0-9]+$/.test(p[1]) || !/^[1-6]+$/.test(p[2]) || p[1].length !== p[2].length) {
            throw new Error('Broken line: ' + raw);
          }
          rec.throws.push({ seat: Number(p[0]), slots: p[1].split('').map(Number), values: p[2].split('').map(Number) });
          break;
        }
        case 'buluntu': {
          const p = rest.trim().split(/\s+/);
          rec.finds.push({ stage: Number(p[0]), offered: (p[1] || '').split(','), chosen: p[2] });
          break;
        }
        case 'niyet': {
          const p = rest.trim().split(' ');
          rec.intents.push({ round: Number(p[0]), index: Number(p[1]), seal: p[2], text: p.slice(3).join(' ') });
          break;
        }
        default: rec.other.push(raw.trim());
      }
    }
    if (rec.seal === null || rec.seed === null || !rec.width) throw new Error('The seal (muhur), the seed (tohum) or the width (genislik) is missing.');
    return rec;
  }

  /** Checks a parsed record: the seal, every throw, the finds, the intents. */
  async function verify(rec) {
    if (rec.key === null) return { revealed: false };
    const key = hexToBytes(rec.key);
    const hash = bytesToHex(await sha256(key));
    const sealOk = hash === rec.seal;
    const throws = await replayThrows(key, rec.seed, rec.mode, rec.width, rec.throws);
    const finds = [];
    const owned = new Set();
    for (const f of rec.finds) {
      const pool = rec.findOrder.filter((id) => !owned.has(id));
      const s = byteStream(key, rec.seed + ':r:' + f.stage);
      const expect = [];
      for (let i = 0; i < 3 && pool.length; i++) expect.push(pool.splice(await s.below(pool.length), 1)[0]);
      const ok = expect.join(',') === f.offered.join(',') && f.offered.includes(f.chosen);
      finds.push({ stage: f.stage, offered: f.offered, expect, chosen: f.chosen, ok });
      owned.add(f.chosen);
    }
    const intents = [];
    for (const it of rec.intents) {
      const salt = bytesToHex(await hmac(key, enc.encode(rec.seed + ':niyet:' + it.round + ':' + it.index))).slice(0, 16);
      const got = bytesToHex(await sha256(enc.encode(salt + '|' + it.text))).slice(0, 10);
      intents.push({ round: it.round, index: it.index, text: it.text, want: it.seal, got, ok: got === it.seal });
    }
    const ok = sealOk && throws.every((t) => t.ok) && finds.every((f) => f.ok) && intents.every((i) => i.ok);
    return { revealed: true, hash, sealOk, throws, finds, intents, ok };
  }

  root.Muhurdar = { hexToBytes, bytesToHex, sha256, hmac, normalizeSeed, byteStream, faces, shuffle36, replayThrows, parse, verify };
})(typeof globalThis !== 'undefined' ? globalThis : this);
