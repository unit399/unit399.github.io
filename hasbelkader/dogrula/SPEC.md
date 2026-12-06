# Hasbelkader deal check: specification

Hasbelkader deals every hand from a shuffle the player can recompute. The
scheme follows Zinhar's commit-reveal dice, with a shuffle in place of dice.
`verify.py` (Python 3, standard library only) implements it independently of
the app.

## Scheme

1. **Key chain.** Before a match the app draws a secret 32-byte key `k_K`
   (K = the most hands the match can need) and builds the chain backwards:
   `k_(h-1) = SHA-256(k_h)`, down to `k_1`.
2. **Seal.** The app shows the seal `SHA-256(k_1)` (64 hex digits, and an
   ebru picture drawn from its 32 bytes) *before* the player gives a seed.
3. **Player seed.** Text the player types, or the code made from the ink
   drops they let fall on the tray (`xxxx-xxxx-xxxx`). Leading and trailing
   spaces are removed; the rest is used as UTF-8.
4. **Byte stream.** Hand `h` uses key `k_h`. Its bytes are the blocks
   `HMAC-SHA256(key = k_h, message = "<seed>:<c>")` for `c = 0, 1, 2, ...`
   (`c` in decimal), concatenated.
5. **Shuffle.** The deck starts as the ids `0..N-1` in order (N = 52; 106
   for 51). For `i = N-1` down to `1`: let `m = i + 1`; read stream bytes
   until one, `b`, is below `256 - (256 mod m)`; let `j = b mod m`; swap
   positions `i` and `j`. Position 0 is then the top of the deck.
6. **Reveal.** When hand `h` ends the app reveals `k_h`. Every hand that is
   dealt uses the next key, dead hands included (a dead hand is dealt again
   with the next key).

Check: `SHA-256(k_1)` equals the seal, `SHA-256(k_h)` equals `k_(h-1)`, and
the recomputed deck gives the cards that were played.

## Card ids

Ids `0..51` are cards: `suit * 13 + rank - 1`, suits ♠ 0, ♥ 1, ♣ 2, ♦ 3,
ranks A = 1 … K = 13. In 51 there are two decks: ids `0..103` map to
`id mod 52`, and `104`, `105` are the jokers.

## Deals (from the top, deck[0] first)

* **Pişti:** deck[0..3] to the centre, deck[3] face up (if a Jack, deck[2]
  is turned up on it, and so on; four Jacks: dead hand). Then 4 cards each,
  one at a time, from the seat after the dealer; again whenever every hand
  is empty.
* **Batak, King:** deck[i] to seat `(dealer + 1 + i) mod 4`, 13 each.
* **51:** deck[i] to seat `(dealer + 1 + i) mod 4` for i < 56; deck[56]
  face up starts the discard pile; deck[57] is the top of the stock.

Dealer rotation: the first dealer is the last seat; then the seat after the
previous dealer (a dead hand keeps its dealer). King: the holder of 2♦
declares the first hand; then the declarer moves one seat on and the
previous declarer deals.

## Record format

```
HASBELKADER 1
game pisti|batak|king|51
rules <game rules code>
level <0 Çırak | 1 Kalfa | 2 Usta>
seats h:Name b:Name ...
seal <hex>
seed <seed>
hand <n> key <hex> dealer <seat> [declarer <seat>] [dead]
log <seat>:<action> ...
score <points by score column>
...
totals <points by score column>
```

Actions: Pişti `p<card>`; Batak `b<bid>` (0 = pass), `t<suit>`,
`p<card>`; King `c<contract>` (0–3 trump ♠♥♣♦, 4 el, 5 kupa, 6 erkek,
7 kız, 8 rıfkı, 9 son iki), `p<card>`. For 51 the log holds draws, melds,
lay-offs and discards; `verify.py` checks a 51 record's key chain and decks
and prints each hand's deal, but does not replay its moves (the app does).

## What this cannot prove

The seal and the reveal are made on one device, offline. A passing check
shows the deals came from keys fixed before the player's seed and were not
changed afterwards. It cannot show that the device's random generator was
unpredictable when it drew `k_K`, and a player who reads the app's private
storage could learn future keys of their own match (it would only spoil
their own game: the bots never see it).
