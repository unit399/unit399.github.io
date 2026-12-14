# Dehliz: how the decks are sealed

This is the whole rule set a verifier needs. `dehliz-verify.js` follows it,
and `vectors.json` holds fixed inputs with the game's own outputs (the game's
test suite and `node dehliz-verify.js --vectors vectors.json` both check them).

## 1. Keys and seals

* **Free descent.** Before the first step the game draws a secret 32-byte key
  `k` and shows its seal `SHA-256(k)` (hex). The player may type a seed; with
  none, the game picks one like `3fa9-0c71`. When the descent ends the game
  shows `k`. Anyone can check `SHA-256(k) == seal`.
* **Daily well.** All day keys form one hash chain. The anchor
  `212aa34721b15495e54c7caea9db78cec4c445da4059e970afebb4efc703291e`
  was published with the game. Day `d` (0 = 14 December 2026) uses key `K_d`,
  and hashing `K_d` with SHA-256 `d + 1` times gives the anchor. The game shows
  a day's key on the next day. The daily seed is `gunluk-j` with a small
  number `j` (0–9) fixed per day: the first `j` whose decks a checking bot
  (which sees every card) can win.

## 2. The byte stream

`stream(key, message)` gives the bytes of `HMAC-SHA256(key, utf8(message))`,
then of `message + ":1"`, `message + ":2"`, … as more are needed.

`below(n)` (1 ≤ n ≤ 256): read bytes until one is `< 256 - 256 % n`, return
it `% n`.

`shuffle(list, stream)`: for `i` from `len - 1` down to `1`, `j = below(i + 1)`,
swap items `i` and `j`.

The seed enters every message trimmed of spaces at both ends (`s` below).

## 3. The decks

Each of the 7 floors has a template: monsters, weapons, shields, potions, gold,
a number of special cards, and the extra monster of curse 7.

| floor | monsters | weapons | shields | potions | gold | specials | extra |
|---|---|---|---|---|---|---|---|
| 1 | 2 2 3 3 4 4 5 5 6 | 3 4 5 | 2 3 | 4 5 | 2 4 | 2 | 4 |
| 2 | 2 3 3 4 5 5 6 6 7 | 3 4 6 | 2 3 | 4 5 | 3 5 | 2 | 5 |
| 3 | 3 3 4 5 5 6 7 7 8 | 4 5 6 | 3 4 | 5 6 | 3 6 | 2 | 6 |
| 4 | 3 4 5 5 6 7 7 8 9 | 4 6 7 | 3 4 | 5 6 | 4 6 | 2 | 7 |
| 5 | 4 4 5 6 7 7 8 8 9 | 5 6 7 | 3 5 | 6 7 | 4 7 | 3 | 7 |
| 6 | 4 5 6 7 8 8 9 9 10 | 5 7 8 | 4 5 | 6 7 | 5 8 | 3 | 8 |
| 7 | 5 6 7 7 8 | 6 7 8 9 | 4 6 | 6 7 | 6 9 | 2 | 8 |

Special pools by region (floors 1–2, 3–4, 5–6, 7):

| region | pool, in this order |
|---|---|
| 0 | t3 c6 f3 o3 h |
| 1 | t4 c8 f4 o3 h |
| 2 | t5 c10 f5 o3 h |
| 3 | t6 c12 f5 o3 h |

Card letters: `m` monster, `w` weapon, `s` shield, `p` potion, `g` gold,
`t` trap, `c` chest, `f` spring, `o` mirror (omen), `h` charm (the number
after `h` is the boon index, see §6).

The floor's deck before shuffling, in this order:

1. the monsters; with curse ≥ 7, one more monster of the `extra` value;
2. the weapons;
3. the shields, each minus 1 with curse ≥ 5 (at least 1);
4. the potions, each minus 1 with curse ≥ 4 (at least 1);
5. the gold;
6. `specials` cards drawn from a copy of the region's pool with
   `stream(key, s + ":ozel:" + floor)`: each time remove the item at
   `below(pool length)`. A drawn `h` then picks a boon from the descent's boon
   pool (§6) with `below(boon pool length)` from the same stream
   (boon 0 when the pool is empty).

The deck is `shuffle(that list, stream(key, s + ":kat:" + floor))`, drawn
from the front.

## 4. Boon offers

After floor `f` (1–6) the boons offered are drawn without replacement from
a copy of the boon pool with `stream(key, s + ":nimet:" + floor)`: 3 boons,
or 2 with curse ≥ 1.

## 5. Descent codes

`DHZ1.` + base64url (no padding) of:

| bytes | meaning |
|---|---|
| 1 | version, 1 |
| 1 | mode: 0 free, 1 daily |
| 1 | hero: 0 pehlivan, 1 avci, 2 dervis, 3 kurnaz, 4 ozan |
| 1 | curse 0–8 |
| 2 | boon pool mask, little-endian (bit i = boon i) |
| 2 or 32 | daily: day, big-endian; free: the key |
| 1 + n | seed length, seed (UTF-8) |
| 2 + m | move count, big-endian, then one byte per move |

A move byte is `type << 5 | arg`: 0 step (arg = direction × 5 + choice;
directions 0 up, 1 right, 2 down, 3 left), 1 put in the bag (arg = cell),
2 use from the bag, 3 hand to bag, 4 throw away, 5 lock or unlock a hand,
6 take a boon, 7 buy (31 = leave). The game replays a code move by move with
its open rules engine (`lib/core/run.dart`).

## 6. Boons

Index order: 0 yag, 1 bileme, 2 ors, 3 hekim, 4 heybe, 5 kartal, 6 kurt,
7 yuzuk, 8 nazar, 9 kaynak, 10 tuccar, 11 devYuregi, 12 simurg, 13 keskin,
14 golge. A descent's boon pool lists its boons in index order.
