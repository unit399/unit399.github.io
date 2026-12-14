# Dehliz verifier

Checks that a Dehliz descent's decks were fixed before it was played.

* **Free descent:** paste its code. The verifier shows the key and its
  SHA-256 seal (compare it with the seal the game showed before the first
  step) and rebuilds the deck of every floor and the boons offered after it.
* **Daily well:** paste the code and the day's key (the game shows it the
  next day). The verifier checks the key against the chain anchor below and
  rebuilds the decks.

Chain anchor (published with the game):

    212aa34721b15495e54c7caea9db78cec4c445da4059e970afebb4efc703291e

Use it in a browser (`index.html`, works offline) or with Node:

    node dehliz-verify.js "DHZ1.…"
    node dehliz-verify.js "DHZ1.…" <dailyKeyHex>
    node dehliz-verify.js --vectors vectors.json

The rules are in `SPEC.md`. MIT licence (`LICENSE`).

An honest note: the day keys live inside the app, so a curious person could
read future days. The seal proves something narrower and still useful: no
deck was changed after the game came out, and everyone gets the same decks.
