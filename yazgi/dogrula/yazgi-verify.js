// Open-source verifier for the game's sealed cards. Runs in a browser
// (WebCrypto) or in Node 20+ (globalThis.crypto). Mirrors lib/core/seal.dart
// and lib/core/run.dart; tool/crosscheck.mjs checks that they agree.
//
// What it checks:
//   * a free run: SHA-256(key) is the seal shown before the first card;
//   * the daily run: hashing the day's key `day` times gives the published head;
//   * every page: the blots, medallions and the order of the cards in the
//     pile, recomputed from the key (and, with a run code, from the cards the
//     player added or removed between pages).

'use strict';

const GAME = { seedPrefix: 'yazgi:tohum:', codePrefix: 'YZ1.' };

const STARTING = ['k01','k02','k03','k04','k05','k06','k07','k08','k09','k10','k11','k12','k13','k14'];
const EXTRAS = ['e01','e02','e03','e04','e05','e06'];
const CARD_IDS = [...STARTING, ...EXTRAS, 'x00'];
const CARDS_PER_PAGE = { 7: 9, 8: 11, 9: 13 };
const BOSS_COUNT = 8, BOSS_BASE = 4;
const MOD_COUNT = 48, MOD_BASE = 24;
const PAGES_PER_RUN = 4;

const enc = new TextEncoder();
const subtle = globalThis.crypto.subtle;

function hex(bytes) { return [...bytes].map(b => b.toString(16).padStart(2, '0')).join(''); }
function unhex(h) {
  h = h.trim().toLowerCase();
  if (h.length % 2 || /[^0-9a-f]/.test(h)) throw new Error('not hex');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(2 * i, 2), 16);
  return out;
}
async function sha256(bytes) { return new Uint8Array(await subtle.digest('SHA-256', bytes)); }

class ByteStream {
  constructor(key, message) { this.key = key; this.message = message; this.block = new Uint8Array(0); this.pos = 0; this.no = -1; }
  async init() { this.k = await subtle.importKey('raw', this.key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return this; }
  async next() {
    if (this.pos >= this.block.length) {
      this.no++;
      const m = this.no === 0 ? this.message : `${this.message}:${this.no}`;
      this.block = new Uint8Array(await subtle.sign('HMAC', this.k, enc.encode(m)));
      this.pos = 0;
    }
    return this.block[this.pos++];
  }
  async below(bound) {
    const limit = 256 - (256 % bound);
    for (;;) { const b = await this.next(); if (b < limit) return b % bound; }
  }
}
async function stream(key, message) { return new ByteStream(key, message).init(); }

async function sealedShuffle(key, message, list) {
  const out = [...list];
  const s = await stream(key, message);
  for (let i = out.length - 1; i > 0; i--) {
    const j = await s.below(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

async function chainLinks(keyHex, day, headHex) {
  let k = unhex(keyHex);
  for (let i = 0; i < day; i++) k = await sha256(k);
  return hex(k) === headHex.trim().toLowerCase();
}

function tagOf(h) {
  if (h.mode === 'daily') return `gun:${h.day}`;
  if (h.mode === 'free') return `serbest:${h.seed.trim()}`;
  return 'tohum';
}

async function seededKey(text) { return hex(await sha256(enc.encode(GAME.seedPrefix + text.trim()))); }

// One page's sealed layout and pile.
async function pageOf(h, page, deck) {
  const key = unhex(h.keyHex), tag = tagOf(h), n = h.n;
  const order = await sealedShuffle(key, `${tag}|sayfa|${page}`, [...Array(n * n).keys()]);
  const blots = order.slice(0, h.tier >= 6 ? 3 : 2);
  const medallions = order.slice(blots.length, blots.length + 2);
  const pile = await sealedShuffle(key, `${tag}|deste|${page}`, deck);
  return { page, blots, medallions, extra: order.slice(blots.length + 2, blots.length + 11), pile };
}

// The run's rules (indices into the rule pool), boss (index) and pages.
async function deriveRun(h, log = []) {
  const key = unhex(h.keyHex), tag = tagOf(h);
  const pool = ['kumeler','kenar','satir','sutun','komsu:0','komsu:1','komsu:2','komsu:3','dortRenk','kose','capraz','merkez','ufak','tekParca','serit'];
  const s = await stream(key, `${tag}|kurallar`);
  const rules = [];
  const left = [...pool];
  while (rules.length < 3) {
    const r = left[await s.below(left.length)];
    rules.push(r);
    const id = r.split(':')[0];
    for (let i = left.length - 1; i >= 0; i--) if (left[i].split(':')[0] === id) left.splice(i, 1);
  }
  const bosses = (h.full || h.mode === 'daily') ? BOSS_COUNT : BOSS_BASE;
  const boss = await (await stream(key, `${tag}|boss`)).below(bosses);

  // Follow the deck through the log's offers (only the utility offer touches it).
  const deck = [...STARTING];
  const pages = [await pageOf(h, 0, deck)];
  let page = 0;
  const modCount = h.tier >= 5 ? 1 : 2;
  for (const a of log) {
    const p = a.split(' ');
    if (p[0] !== 'o') continue;
    const es = await stream(key, `${tag}|ek|${page}`);
    const u = await es.below(3);
    const extra = EXTRAS[await es.below(EXTRAS.length)];
    let utility = u === 0 ? 'remove' : u === 1 ? 'ink' : 'add';
    if (utility === 'remove' && deck.length <= CARDS_PER_PAGE[h.n] + 1) utility = 'ink';
    if (p[1] !== '-' && Number(p[1]) === modCount) {
      if (utility === 'remove') deck.splice(deck.indexOf(p[2]), 1);
      if (utility === 'add') deck.push(extra);
    }
    page++;
    pages.push(await pageOf(h, page, deck));
  }
  return { rules, boss, pages };
}

function decodeCode(code) {
  let s = code.trim().replace(/\s/g, '');
  if (!s.startsWith(GAME.codePrefix)) throw new Error('not a run code');
  s = s.slice(GAME.codePrefix.length).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const d = Uint8Array.from(atob(s), c => c.charCodeAt(0));
  let i = 0;
  const next = () => { if (i >= d.length) throw new Error('code cut short'); return d[i++]; };
  if (next() !== 1) throw new Error('unknown version');
  const mode = ['free', 'daily', 'seeded'][next()];
  const tier = next(), n = next(), flags = next();
  const h = { mode, tier, n, full: !!(flags & 1), seep: !!(flags & 2), day: -1, seed: '', keyHex: '' };
  const text = () => { const len = next(); const b = []; for (let k = 0; k < len; k++) b.push(next()); return new TextDecoder().decode(new Uint8Array(b)); };
  if (mode === 'daily') { h.day = next() << 8 | next(); }
  else if (mode === 'free') { const k = []; for (let j = 0; j < 32; j++) k.push(next()); h.keyHex = hex(k); h.seed = text(); }
  else { h.seed = text(); }
  const log = [];
  while (i < d.length) {
    const op = next();
    if (op === 0) { const a = next(), pos = next(); const t = a >> 3 & 7; log.push(`p ${a >> 6} ${t === 7 ? '-' : t} ${a >> 1 & 3} ${a & 1} ${Math.floor(pos / n)} ${pos % n}`); }
    else if (op === 5) { const idx = next(), arg = next(); const f = idx === 255 ? '-' : `${idx}`; log.push(arg === 255 ? `o ${f}` : arg >= 0x80 ? `o ${f} r${arg - 0x80}` : `o ${f} ${CARD_IDS[arg]}`); }
    else log.push({ 1: 'u', 2: 'd', 3: 'b', 4: 'n', 6: 'e' }[op] || '?');
  }
  return { h, log };
}

const api = { hex, unhex, sha256, stream, sealedShuffle, chainLinks, seededKey, deriveRun, decodeCode, GAME };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.Verifier = api;
