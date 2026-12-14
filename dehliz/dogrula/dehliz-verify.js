// Dehliz verifier: rebuilds every floor's deck and the boon offers of a
// descent from its key and seed, checks the seal of a free descent and the
// key of a daily one against the published chain anchor, and reads a
// descent code. No dependencies; runs in a browser or with Node.
//
//   node dehliz-verify.js <DHZ1.code> [dailyKeyHex]
//   node dehliz-verify.js --vectors vectors.json
//
// The rules are in SPEC.md. MIT licence.
(function (root) {
  'use strict';

  // ------------------------------------------------------------ SHA-256
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function sha256(bytes) {
    const len = bytes.length;
    const total = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes);
    m[len] = 0x80;
    const bits = len * 8;
    const view = new DataView(m.buffer);
    view.setUint32(total - 4, bits >>> 0);
    view.setUint32(total - 8, Math.floor(bits / 0x100000000));
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + 4 * i);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    const out = new Uint8Array(32);
    const ov = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) ov.setUint32(4 * i, h[i]);
    return out;
  }

  function hmacSha256(key, msg) {
    let k = key.length > 64 ? sha256(key) : key;
    const pad = new Uint8Array(64);
    pad.set(k);
    const ipad = new Uint8Array(64 + msg.length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      ipad[i] = pad[i] ^ 0x36;
      opad[i] = pad[i] ^ 0x5c;
    }
    ipad.set(msg, 64);
    opad.set(sha256(ipad), 64);
    return sha256(opad);
  }

  const utf8 = (s) => new TextEncoder().encode(s);
  const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  function fromHex(hex) {
    const t = hex.trim().toLowerCase();
    if (t.length % 2 || !/^[0-9a-f]*$/.test(t)) throw new Error('not a hex string');
    const out = new Uint8Array(t.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(t.substr(2 * i, 2), 16);
    return out;
  }

  // ------------------------------------------------------------ the stream (SPEC §2)
  class ByteStream {
    constructor(key, message) {
      this.key = key;
      this.message = message;
      this.block = new Uint8Array(0);
      this.pos = 0;
      this.no = -1;
    }
    next() {
      if (this.pos >= this.block.length) {
        this.no++;
        const m = this.no === 0 ? this.message : this.message + ':' + this.no;
        this.block = hmacSha256(this.key, utf8(m));
        this.pos = 0;
      }
      return this.block[this.pos++];
    }
    below(bound) {
      const limit = 256 - (256 % bound);
      for (;;) {
        const b = this.next();
        if (b < limit) return b % bound;
      }
    }
  }

  function sealedShuffle(items, stream) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = stream.below(i + 1);
      const t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return out;
  }

  // ------------------------------------------------------------ the rules (SPEC §3)
  const BOONS = ['yag', 'bileme', 'ors', 'hekim', 'heybe', 'kartal', 'kurt', 'yuzuk', 'nazar', 'kaynak', 'tuccar', 'devYuregi', 'simurg', 'keskin', 'golge'];
  const ROLES = ['pehlivan', 'avci', 'dervis', 'kurnaz', 'ozan'];
  const TEMPLATES = {
    1: [[2, 2, 3, 3, 4, 4, 5, 5, 6], [3, 4, 5], [2, 3], [4, 5], [2, 4], 2, 4],
    2: [[2, 3, 3, 4, 5, 5, 6, 6, 7], [3, 4, 6], [2, 3], [4, 5], [3, 5], 2, 5],
    3: [[3, 3, 4, 5, 5, 6, 7, 7, 8], [4, 5, 6], [3, 4], [5, 6], [3, 6], 2, 6],
    4: [[3, 4, 5, 5, 6, 7, 7, 8, 9], [4, 6, 7], [3, 4], [5, 6], [4, 6], 2, 7],
    5: [[4, 4, 5, 6, 7, 7, 8, 8, 9], [5, 6, 7], [3, 5], [6, 7], [4, 7], 3, 7],
    6: [[4, 5, 6, 7, 8, 8, 9, 9, 10], [5, 7, 8], [4, 5], [6, 7], [5, 8], 3, 8],
    7: [[5, 6, 7, 7, 8], [6, 7, 8, 9], [4, 6], [6, 7], [6, 9], 2, 8],
  };
  const SPECIALS = {
    0: ['t3', 'c6', 'f3', 'o3', 'h'],
    1: ['t4', 'c8', 'f4', 'o3', 'h'],
    2: ['t5', 'c10', 'f5', 'o3', 'h'],
    3: ['t6', 'c12', 'f5', 'o3', 'h'],
  };
  const regionOf = (floor) => (floor >= 7 ? 3 : Math.floor((floor - 1) / 2));
  const atLeast1 = (v) => (v < 1 ? 1 : v);

  function unshuffledDeck(key, seed, floor, curse, boonPool) {
    const [mon, wea, shi, pot, gold, specials, extra] = TEMPLATES[floor];
    const s = seed.trim();
    const out = [];
    for (const v of mon) out.push('m' + v);
    if (curse >= 7) out.push('m' + extra);
    for (const v of wea) out.push('w' + v);
    for (const v of shi) out.push('s' + atLeast1(v - (curse >= 5 ? 1 : 0)));
    for (const v of pot) out.push('p' + atLeast1(v - (curse >= 4 ? 1 : 0)));
    for (const v of gold) out.push('g' + v);
    const pool = SPECIALS[regionOf(floor)].slice();
    const stream = new ByteStream(key, s + ':ozel:' + floor);
    for (let i = 0; i < specials && pool.length; i++) {
      const token = pool.splice(stream.below(pool.length), 1)[0];
      if (token === 'h') {
        const boon = boonPool.length === 0 ? 0 : boonPool[stream.below(boonPool.length)];
        out.push('h' + boon);
      } else {
        out.push(token);
      }
    }
    return out;
  }

  function deckOf(key, seed, floor, curse, boonPool) {
    return sealedShuffle(unshuffledDeck(key, seed, floor, curse, boonPool), new ByteStream(key, seed.trim() + ':kat:' + floor));
  }

  function offerAfter(key, seed, floor, curse, boonPool) {
    const pool = boonPool.slice();
    const stream = new ByteStream(key, seed.trim() + ':nimet:' + floor);
    const out = [];
    const n = curse >= 1 ? 2 : 3;
    for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(stream.below(pool.length), 1)[0]);
    return out;
  }

  // ------------------------------------------------------------ seals (SPEC §1, §4)
  const sealOf = (key) => toHex(sha256(key));

  function verifyDailyKey(keyHex, day, anchor) {
    let c = fromHex(keyHex);
    if (c.length !== 32 || day < 0) return false;
    for (let i = 0; i <= day; i++) c = sha256(c);
    return toHex(c) === anchor.trim().toLowerCase();
  }

  // ------------------------------------------------------------ codes (SPEC §5)
  function b64urlDecode(t) {
    const s = t.replace(/-/g, '+').replace(/_/g, '/');
    const pad = s + '==='.slice((s.length + 3) % 4);
    if (typeof atob === 'function') return Uint8Array.from(atob(pad), (ch) => ch.charCodeAt(0));
    return new Uint8Array(Buffer.from(pad, 'base64'));
  }

  function decodeRun(code) {
    let t = code.trim().replace(/\s/g, '');
    if (!t.startsWith('DHZ1.')) throw new Error('not a Dehliz code');
    const b = b64urlDecode(t.slice(5));
    let p = 0;
    const next = () => {
      if (p >= b.length) throw new Error('short code');
      return b[p++];
    };
    if (next() !== 1) throw new Error('unknown version');
    const mode = next() === 1 ? 'daily' : 'normal';
    const role = next();
    const curse = next();
    const mask = next() | (next() << 8);
    let day = 0;
    let key = null;
    if (mode === 'daily') day = (next() << 8) | next();
    else key = Uint8Array.from({ length: 32 }, () => next());
    const seedLen = next();
    const seed = new TextDecoder().decode(Uint8Array.from({ length: seedLen }, () => next()));
    const n = (next() << 8) | next();
    const moves = Array.from({ length: n }, () => next());
    if (p !== b.length) throw new Error('extra bytes');
    const boonPool = [];
    for (let i = 0; i < BOONS.length; i++) if (mask & (1 << i)) boonPool.push(i);
    return { mode, role: ROLES[role], curse, day, key, seed, boonPool, moves };
  }

  /// Everything the verifier can say about a code. For a daily descent the
  /// day's key (shown in the game the next day) must be given.
  function report(code, dailyKeyHex, anchor) {
    const r = decodeRun(code);
    const lines = [];
    let key = r.key;
    lines.push('mode: ' + r.mode + ', hero: ' + r.role + ', curse: ' + r.curse + ', seed: "' + r.seed + '", moves: ' + r.moves.length);
    if (r.mode === 'normal') {
      lines.push('key:  ' + toHex(key));
      lines.push('seal: ' + sealOf(key) + '  (compare with the seal shown before the descent)');
    } else {
      lines.push('day: ' + r.day);
      if (!dailyKeyHex) {
        lines.push("give the day's key to rebuild the decks");
        return lines.join('\n');
      }
      key = fromHex(dailyKeyHex);
      const ok = verifyDailyKey(dailyKeyHex, r.day, anchor || DAILY_ANCHOR);
      lines.push('daily key ' + (ok ? 'fits the anchor' : 'does NOT fit the anchor'));
      if (!ok) return lines.join('\n');
    }
    for (let f = 1; f <= 7; f++) {
      lines.push('floor ' + f + ': ' + deckOf(key, r.seed, f, r.curse, r.boonPool).join(' '));
      if (f < 7) lines.push('  boons after: ' + offerAfter(key, r.seed, f, r.curse, r.boonPool).map((i) => BOONS[i]).join(', '));
    }
    return lines.join('\n');
  }

  const DAILY_ANCHOR = '212aa34721b15495e54c7caea9db78cec4c445da4059e970afebb4efc703291e';

  const api = { sha256, hmacSha256, toHex, fromHex, ByteStream, sealedShuffle, unshuffledDeck, deckOf, offerAfter, sealOf, verifyDailyKey, decodeRun, report, BOONS, ROLES, DAILY_ANCHOR };
  root.DehlizVerify = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  // ------------------------------------------------------------ command line
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const args = process.argv.slice(2);
    if (args[0] === '--vectors') {
      const v = JSON.parse(require('fs').readFileSync(args[1], 'utf8'));
      const fails = checkVectors(v);
      for (const f of fails) console.log('FAIL ' + f);
      console.log(fails.length === 0 ? 'all vectors agree' : fails.length + ' vectors differ');
      process.exit(fails.length === 0 ? 0 : 1);
    } else if (args[0]) {
      console.log(report(args[0], args[1]));
    } else {
      console.log('usage: node dehliz-verify.js <DHZ1.code> [dailyKeyHex] | --vectors vectors.json');
    }
  }

  function checkVectors(v) {
    const fails = [];
    const eq = (name, a, b) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) fails.push(name + ': ' + JSON.stringify(a) + ' != ' + JSON.stringify(b));
    };
    eq('sha256', toHex(sha256(utf8(v.sha256.input))), v.sha256.hex);
    const st = new ByteStream(fromHex(v.stream.key), v.stream.message);
    eq('stream', Array.from({ length: v.stream.bytes.length }, () => st.next()), v.stream.bytes);
    eq('shuffle', sealedShuffle(v.shuffle.items, new ByteStream(fromHex(v.shuffle.key), v.shuffle.message)), v.shuffle.out);
    for (const d of v.decks) {
      const key = fromHex(d.key);
      eq('deck ' + d.floor + '/' + d.curse, deckOf(key, d.seed, d.floor, d.curse, d.pool), d.deck);
      if (d.offers) eq('offers ' + d.floor + '/' + d.curse, offerAfter(key, d.seed, d.floor, d.curse, d.pool), d.offers);
    }
    for (const k of v.daily) {
      eq('daily ' + k.day, verifyDailyKey(k.key, k.day, v.anchor), true);
      eq('daily wrong ' + k.day, verifyDailyKey(k.key, k.day + 1, v.anchor), false);
    }
    for (const c of v.codes) {
      const r = decodeRun(c.code);
      eq('code', { mode: r.mode, role: r.role, curse: r.curse, day: r.day, seed: r.seed, moves: r.moves, pool: r.boonPool, key: r.key ? toHex(r.key) : null }, c.decoded);
      if (r.key) eq('seal', sealOf(r.key), c.seal);
    }
    return fails;
  }
  api.checkVectors = checkVectors;
})(typeof globalThis !== 'undefined' ? globalThis : this);
