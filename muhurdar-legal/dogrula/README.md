# Mühürdar dice verifier

A single page that checks the dice of a Mühürdar game ("kazı fişi").

* `index.html`: the page. Paste a record, press **Doğrula / Verify**.
* `muhurdar-verify.js`: the checking code, with no dependencies. It runs in
  any browser with Web Crypto and in Node 18+.
* `SPEC.md`: the scheme, written out so you can check it with your own code.

Nothing is sent anywhere: the page only uses the browser's own SHA-256 and
HMAC-SHA256. It shares no code with the app; `tool/crosscheck.mjs` in the
app's repository runs records the app wrote through this file.

Licence: MIT (see `LICENSE`).

---

Mühürdar'ın zarlarını denetleyen tek sayfa. Uygulamadaki kazı fişini
yapıştırıp **Doğrula**'ya basın. Hesabı tarayıcının kendisi yapar, hiçbir
şey bir sunucuya gitmez.
