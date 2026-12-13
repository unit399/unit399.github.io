# Mühürdar dice: the scheme

This is the whole scheme behind the dice in Mühürdar. Anyone can check a
finished game with it, by hand, with `muhurdar-verify.js`, or with their own
code. The app (`lib/core/fair.dart`, `lib/core/record.dart`) and this page
must agree byte for byte; `tool/crosscheck.mjs` checks that they do.

## 1. Seal and seed

1. Before a game the app draws a secret 32-byte key `k` and shows the
   **seal** `SHA-256(k)`, in lower-case hex.
2. Only then does the player give a **seed**: a few taps on the seal stone
   (the app turns them into `xxxx-xxxx-xxxx`) or any text. The seed enters
   the dice trimmed of leading and trailing spaces and nothing else, as
   UTF-8.
3. After the game the app reveals `k`. If `SHA-256(k)` is the seal, the key
   was fixed before the player's seed was known.

A **challenge code** (`B-7Q2M4K`) fixes the key instead:
`k = SHA-256("muhurdar:meydan:" + CODE)`, where CODE is the code in upper
case without spaces or dashes. Everyone with the code gets the same dice;
the seal is still shown and checked the same way.

## 2. The byte stream

`stream(k, m)` is the bytes of `HMAC-SHA256(k, m)`, then of
`HMAC-SHA256(k, m + ":1")`, `HMAC-SHA256(k, m + ":2")`, ... for as long as
they are needed.

* A **die** reads the next byte `b`; if `b < 252` the die is `b % 6 + 1`,
  otherwise the byte is skipped and the next one is read. 252 is the
  largest multiple of 6 that fits a byte, so every face has the same chance.
* `below(n)` (for 1 ≤ n ≤ 256) reads bytes until one is below
  `256 - 256 % n` and returns it `% n`.
* `faces(k, m, w)` is the first `w` dice of `stream(k, m)`.

## 3. Throws

Every game has a fixed number of dice **slots** (`genislik`, the width):
Kızma Birader 1, Beşli Zar 5, Yalancı Zar 5, 10.000 and Kazı sezonu 6.

A throw is made by one seat (0..3) and throws some of the slots. The
**n-th throw of a seat** (n counts that seat's own throws from 0) is:

| Dice mode (`duzen`) | Values |
| --- | --- |
| `normal` | `faces(k, seed + ":p" + seat + ":" + n, width)` |
| `ayni` (same dice) | `faces(k, seed + ":a:" + n, width)`, the same for every seat |
| `torba` (dice bag) | tokens from the seat's bag, see below |

In `normal` and `ayni` a thrown slot takes the value at its own position;
a slot that is held keeps its die and takes nothing. So which dice a player
holds never changes what the other dice show.

**Dice bag.** Each seat has its own bag of 36 tokens, six of each face. Bag
`b` (0, 1, ...) of seat `s` is the list `1,1,1,1,1,1,2,...,6` shuffled by
Fisher–Yates with `stream(k, seed + ":t" + s + ":" + b)`: for `i` from 35
down to 1, `j = below(i + 1)`, swap items `i` and `j`. A throw takes one
token per thrown slot from the front of the bag, in slot order; when a bag
is empty the seat's next bag is opened.

## 4. Finds (Kazı sezonu)

The header `buluntular` lists every find in a fixed order. The offer before
stage `t` is drawn from the finds the player does not own yet, in that
order: with `S = stream(k, seed + ":r:" + t)`, three times remove and offer
`pool[S.below(pool.length)]`. The record line is
`buluntu <stage> <offered, comma-separated> <chosen>`; the chosen find
leaves the pool.

## 5. Sealed intents (Yalancı Zar)

When a bot bids it seals what it means by it. For intent `i` of round `r`:

* `salt = hex(HMAC-SHA256(k, seed + ":niyet:" + r + ":" + i))[0..16]`
* `seal = hex(SHA-256(salt + "|" + text))[0..10]`

The seal is shown with the bid during the game; the text (for example
`blof|5x6|el=0|p=18`: a bluff, bid five sixes, none in hand, chance 18 %)
is opened after the game. The record line is
`niyet <round> <index> <seal> <text>`.

## 6. The record ("kazı fişi")

Plain text, one item per line:

```
muhurdar 1
oyun kizma|besli|onbin|kosu|yalanci
duzen normal|ayni|torba
genislik <slots>
muhur <seal hex>
tohum <seed>
koltuk <seat> <kisi|bot0|bot1|bot2> <name>
buluntular <id,id,...>           (Kazı sezonu only)
tarih <ISO 8601 time>
anahtar <key hex>                (after the game)
atis <seat> <slots> <values>     e.g. "atis 1 024 615": seat 1 threw slots 0, 2, 4
buluntu <stage> <id,id,id> <chosen>
niyet <round> <index> <seal> <text>
hamle ... / sonuc ...            (moves and results, shown, not checked)
```

`atis` lines are in the order the throws were made. Lines the verifier does
not know are shown and ignored.
