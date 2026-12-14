# Yazgı cards: the scheme

This is the whole scheme behind the cards, blots and medallions in Yazgı.
Anyone can check a finished run with it, by hand, with `yazgi-verify.js`, or
with their own code. The app (`lib/core/seal.dart`, `lib/core/run.dart`,
`lib/core/share.dart`) and this page must agree byte for byte;
`tool/crosscheck.mjs` in the app's folder checks that they do.

## 1. The key and the seal

Every run has a secret 32-byte key `k`. The **seal** is `SHA-256(k)` in
lower-case hex.

* **Free run.** The app draws `k` at random and shows the seal before the
  first card. Only then may the player type a seed text (optional). After the
  run the app shows `k`; if `SHA-256(k)` is the seal, the key was fixed before
  the seed was known.
* **Seeded run.** `k = SHA-256("yazgi:tohum:" + text)`, the text trimmed of
  leading and trailing spaces, as UTF-8. Everyone with the same text gets the
  same run (tier 3, 7×7).
* **Daily run.** The keys of the days form a hash chain:
  `key(d − 1) = SHA-256(key(d))`, day 0 being 1 December 2026 (the day changes
  at midnight on the player's own clock). The app shows `seal(d) = SHA-256(key(d))`
  on the day; that is also `key(d − 1)`, the key of the day before. The head
  of the chain, `key(0)`, is published in `HEAD.txt`:

  ```
  0ae39873ddcbf6654c4274a4a9b8a030c5f1821605e03706ecd5f422e6e10d35
  ```

  Hashing `key(d)` `d` times must give the head.

## 2. The byte stream

`stream(k, m)` is the bytes of `HMAC-SHA256(k, m)`, then of
`HMAC-SHA256(k, m + ":1")`, `HMAC-SHA256(k, m + ":2")`, … for as long as
they are needed.

* `below(n)` reads bytes until one is `< 256 − (256 mod n)` and returns it
  `mod n` (rejection sampling, no bias).
* `shuffle(k, m, list)` is Fisher–Yates from the last index down:
  for `i = len − 1 … 1`, `j = below(i + 1)` from `stream(k, m)`, swap `i, j`.

Every message starts with the run's **tag**:

| run    | tag                    |
|--------|------------------------|
| daily  | `gun:<day>`            |
| free   | `serbest:<seed text>`  |
| seeded | `tohum`                |

## 3. What the stream decides

* **Rules.** From `stream(k, tag + "|kurallar")`: three draws with `below`
  from the pool `kumeler, kenar, satir, sutun, komsu:0, komsu:1, komsu:2,
  komsu:3, dortRenk, kose, capraz, merkez, ufak, tekParca, serit`; after each
  draw every entry with the same rule (before the colon) leaves the pool.
* **Boss.** `below(8)` from `stream(k, tag + "|boss")` (the daily run and the
  full game), `below(4)` otherwise, into: Bookworm, Candle drips, Damp,
  Mirror, Lamp out, Scribe's slip, Half leaf, Open window.
* **Page p's layout.** `shuffle(k, tag + "|sayfa|" + p, [0 … n²−1])`: the
  first 2 cells (3 at tier 6 and up) are blots, the next 2 are medallions.
* **Page p's pile.** `shuffle(k, tag + "|deste|" + p, deck)`: the cards turn
  in this order. A page turns 9 cards on 7×7, 11 on 8×8, 13 on 9×9.
* **Deck.** It starts as `k01 … k14`. Between pages the player may take the
  utility offer, read from `stream(k, tag + "|ek|" + p)`: `below(3)` gives
  remove / ink / add, then `below(6)` picks the added card `e01 … e06`. A
  remove becomes ink when the deck has no more than one card spare.

## 4. The run code

`YZ1.` + base64url (no padding) of: version `1`, mode (0 free, 1 daily,
2 seeded), tier, n, flags (1 full, 2 ink seep); then the day as two bytes
(daily), or the 32-byte key and the seed text (free), or the seed text
(seeded), each text as a length byte and UTF-8; then the actions:

| op | bytes | action |
|----|-------|--------|
| 0  | a, pos | draw: shape `a>>6`, colour `a>>3&7` (7 = hidden), turns `a>>1&3`, mirror `a&1`, top-left `pos` |
| 1  |        | undo |
| 2  |        | new card |
| 3  |        | finish the page |
| 4  |        | continue after the tally |
| 5  | i, arg | offer `i` (255 = none), arg 255 none, ≥128 replace charm `arg−128`, else card index |
| 6  |        | go on to endless pages |

The verifier replays only what the stream decides; the score itself is the
app's arithmetic, which the replay screen in the app shows move by move.
