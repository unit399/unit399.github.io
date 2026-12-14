# Yazgı verifier

A single page that checks the sealed cards of a Yazgı run.

* `index.html`: the page. Paste a run code, press **Doğrula / Verify**.
* `yazgi-verify.js`: the checking code, with no dependencies. It runs in any
  browser with Web Crypto and in Node 20+.
* `SPEC.md`: the scheme, written out so you can check it with your own code.
* `HEAD.txt`: the head of the daily key chain.

Nothing is sent anywhere: the page only uses the browser's own SHA-256 and
HMAC-SHA256. It shares no code with the app; `tool/crosscheck.mjs` in the
app's folder runs the runs the app played through this file.

**An honest limitation.** The daily chain's last key is inside the app, so
someone who takes the app apart can work out the cards of days still to come.
What the seal does prove is that the studio cannot change a day, past or
future, once the app is out: every day's key is tied to the published head.

Licence: MIT (see `LICENSE`).

---

Yazgı koşularının mühürlü kartlarını denetleyen tek sayfa. Oyunun sonundaki
koşu kodunu yapıştırıp **Doğrula**'ya basın. Hesabı tarayıcının kendisi
yapar, hiçbir şey bir sunucuya gitmez.

**Dürüst bir sınır.** Günlük zincirin son anahtarı uygulamanın içindedir;
uygulamayı söken biri ileriki günlerin kartlarını hesaplayabilir. Mühür,
stüdyonun uygulama yayımlandıktan sonra hiçbir günü değiştiremeyeceğini
kanıtlar.
