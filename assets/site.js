(function () {
  // The caption under the tile panel names the app under the pointer or focus.
  var caption = document.querySelector(".panel-caption");
  if (caption) {
    var initial = caption.innerHTML;
    var tiles = document.querySelectorAll(".tile[data-name]");
    Array.prototype.forEach.call(tiles, function (tile) {
      function show() {
        var name = document.createElement("strong");
        name.textContent = tile.getAttribute("data-name");
        var kind = document.createElement("span");
        kind.textContent = "· " + tile.getAttribute("data-kind");
        caption.replaceChildren(name, kind);
      }
      function reset() {
        caption.innerHTML = initial;
      }
      tile.addEventListener("mouseenter", show);
      tile.addEventListener("focus", show);
      tile.addEventListener("mouseleave", reset);
      tile.addEventListener("blur", reset);
    });
  }

  // Remember the language a visitor picks.
  var switches = document.querySelectorAll("[data-lang]");
  Array.prototype.forEach.call(switches, function (link) {
    link.addEventListener("click", function () {
      try {
        localStorage.setItem("lang", link.getAttribute("data-lang"));
      } catch (e) {}
    });
  });

  // On the Turkish page, point visitors whose browser is not in Turkish to the English page.
  var note = document.querySelector(".lang-note");
  if (note) {
    try {
      var saved = localStorage.getItem("lang");
      var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
      var turkish = Array.prototype.some.call(langs, function (l) {
        return /^tr\b/i.test(l);
      });
      if (!saved && !turkish) note.hidden = false;
    } catch (e) {}
  }
})();
