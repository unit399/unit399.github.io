#!/usr/bin/env python3
"""Hasbelkader deal checker. Standard library only.

Reads a match record (the text the app copies or shares, starting with
"HASBELKADER 1") and checks, without the app:

  1. each revealed key hashes to the previous link (the seal for the first
     hand), so the keys were fixed before the player's seed;
  2. each hand's deck, recomputed from the key and the seed (see SPEC.md);
  3. for Pisti, Batak and King: every card a seat played was dealt to it.

Usage:  python verify.py record.txt      (or pipe the record on stdin)
        python verify.py --deck KEYHEX SEED N   (print one shuffled deck)
"""
import hashlib
import hmac
import sys

SUITS = "♠♥♣♦"  # spades hearts clubs diamonds
RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]


def label(code):
    if code == 52:
        return "★"
    return RANKS[code % 13] + SUITS[code // 13]


def code_of_id(game, i):
    if game != "51":
        return i
    return 52 if i >= 104 else i % 52


def stream(key, seed):
    c = 0
    while True:
        block = hmac.new(key, f"{seed}:{c}".encode("utf-8"), hashlib.sha256).digest()
        for b in block:
            yield b
        c += 1


def shuffled_deck(key, seed, n):
    s = stream(key, seed.strip())
    deck = list(range(n))
    for i in range(n - 1, 0, -1):
        m = i + 1
        limit = 256 - (256 % m)
        while True:
            b = next(s)
            if b < limit:
                break
        j = b % m
        deck[i], deck[j] = deck[j], deck[i]
    return deck


def deal(game, deck, dealer, seats):
    """Cards each seat receives over the whole hand (ids)."""
    out = [[] for _ in range(seats)]
    if game in ("batak", "king"):
        for i in range(52):
            out[(dealer + 1 + i) % 4].append(deck[i])
    elif game == "pisti":
        nxt = 4  # deck[0..3] go to the centre
        while nxt < 52:
            for _ in range(4):
                for k in range(1, seats + 1):
                    out[(dealer + k) % seats].append(deck[nxt])
                    nxt += 1
    elif game == "51":
        for i in range(14 * seats):
            out[(dealer + 1 + i) % seats].append(deck[i])
    return out


def parse(text):
    rec = {"hands": []}
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    if not lines or lines[0] != "HASBELKADER 1":
        raise SystemExit("not a Hasbelkader record (first line must be HASBELKADER 1)")
    hand = None
    for l in lines[1:]:
        word, _, rest = l.partition(" ")
        if word == "hand":
            t = rest.split()
            hand = {"index": int(t[0]), "key": t[2], "dealer": int(t[4]),
                    "dead": "dead" in t, "log": []}
            rec["hands"].append(hand)
        elif word == "log" and hand is not None:
            hand["log"] = rest.split()
        elif word in ("game", "rules", "seal", "seed", "seats", "level", "totals"):
            rec[word] = rest
    return rec


def check(text):
    rec = parse(text)
    game = rec.get("game", "")
    seed = rec.get("seed", "").strip()
    seats = len(rec.get("seats", "").split())
    link = rec.get("seal", "").strip().lower()
    n = 106 if game == "51" else 52
    print(f"game {game}, {seats} seats, seed '{seed}'")
    print(f"seal {link}")
    ok = True
    for h in rec["hands"]:
        key = bytes.fromhex(h["key"])
        link_ok = hashlib.sha256(key).hexdigest() == link
        link = h["key"].lower()
        deck = shuffled_deck(key, seed, n)
        hands = deal(game, deck, h["dealer"], seats)
        plays_ok = True
        if game in ("pisti", "batak", "king"):
            for e in h["log"]:
                seat, _, code = e.partition(":")
                if code.startswith("p"):
                    if int(code[1:]) not in hands[int(seat)]:
                        plays_ok = False
        good = link_ok and plays_ok
        ok = ok and good
        tag = "dead hand" if h["dead"] else ""
        print(f"\nhand {h['index']}: key link {'OK' if link_ok else 'BROKEN'}, "
              f"plays {'OK' if plays_ok else 'NOT FROM THE DEAL'} {tag}")
        for s, cards in enumerate(hands):
            print(f"  seat {s}: " + " ".join(label(code_of_id(game, i)) for i in cards))
        print("  deck: " + " ".join(label(code_of_id(game, i)) for i in deck))
    print("\nALL CHECKS PASSED" if ok else "\nSOME CHECKS FAILED")
    return ok


def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    if len(argv) >= 2 and argv[1] == "--deck":
        key, seed, n = bytes.fromhex(argv[2]), argv[3], int(argv[4])
        print(" ".join(str(x) for x in shuffled_deck(key, seed, n)))
        return 0
    if len(argv) >= 2:
        with open(argv[1], encoding="utf-8") as f:
            text = f.read()
    else:
        text = sys.stdin.read()
    return 0 if check(text) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
