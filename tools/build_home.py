#!/usr/bin/env python3
"""Build the unit399.github.io home page from tools/apps.json.

Writes index.html (Turkish) and en/index.html (English). To add an app: put its
icon in assets/icons/<slug>.webp, add an entry to tools/apps.json (and its slug to
panel_order), then run:

    python tools/build_home.py

An entry with neither "play" nor "appstore" stays off the page, so a coming app
can wait there, ready: give it a store link and run the script again.
"""

import html
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "tools" / "apps.json").read_text(encoding="utf-8"))
SITE = DATA["site"].rstrip("/")


def is_live(app):
    """An app goes on the page once it has a store link. Until then its entry
    can wait in apps.json and panel_order, ready: add "play" or "appstore"."""
    return bool(app.get("play") or app.get("appstore"))


KNOWN = {app["slug"] for sec in DATA["sections"] for app in sec["apps"]}
UNKNOWN = [slug for slug in DATA["panel_order"] if slug != "*" and slug not in KNOWN]
if UNKNOWN:
    raise SystemExit(f"panel_order names apps that are not in apps.json: {', '.join(UNKNOWN)}")
for sec in DATA["sections"]:
    sec["apps"] = [app for app in sec["apps"] if is_live(app)]
LIVE = {app["slug"] for sec in DATA["sections"] for app in sec["apps"]}
DATA["panel_order"] = [slug for slug in DATA["panel_order"] if slug == "*" or slug in LIVE]
DEV = DATA["developer"]

PLAY = "https://play.google.com/store/apps/details?id={}"
APPSTORE = "https://apps.apple.com/app/id{}"

TEXT = {
    "tr": {
        "path": "/",
        "prefix": "",
        "locale": "tr_TR",
        "title": "unit399 · Oyunlar ve koçluk uygulamaları",
        "description": (
            "unit399'un Google Play ve App Store'daki uygulamaları: bulmacalar, pasyans, mahjong, "
            "etkileşimli hikayeler, koçluk ve kolaylaştırma araçları ve bir dalış günlüğü."
        ),
        "skip": "İçeriğe geç",
        "lang_nav": "Dil",
        "h1": "Oyunlar, koçluk araçları ve bir dalış günlüğü.",
        "lede": (
            "unit399'un Google Play ve App Store'daki {n} uygulaması. "
            "Her kartta mağaza bağlantıları ve gizlilik politikası var."
        ),
        "jump": "Bölümler",
        "panel": "Tüm uygulamalar",
        "caption": "{n} uygulama · simgeye dokun, kartına git",
        "apps_word": "uygulama",
        "on_store": "{name}, {store}",
        "privacy": "Gizlilik",
        "page": "Uygulama sayfası",
        "foot_stores": "Mağazalardaki geliştirici sayfaları",
        "foot_play": "Google Play'de tüm uygulamalar",
        "foot_appstore": "App Store'da tüm uygulamalar",
        "foot_contact": "İletişim",
        "note": "This page is also in English.",
        "note_link": "Read it in English",
    },
    "en": {
        "path": "/en/",
        "prefix": "../",
        "locale": "en_US",
        "title": "unit399 · Games and coaching apps",
        "description": (
            "The unit399 apps on Google Play and the App Store: puzzles, solitaire, mahjong, "
            "interactive stories, tools for coaches and facilitators, and a dive log."
        ),
        "skip": "Skip to content",
        "lang_nav": "Language",
        "h1": "Games, coaching tools and a dive log.",
        "lede": (
            "All {n} unit399 apps on Google Play and the App Store. "
            "Each card has the store links and the privacy policy."
        ),
        "jump": "Sections",
        "panel": "All apps",
        "caption": "{n} apps · tap an icon to jump to its card",
        "apps_word": "apps",
        "on_store": "{name} on {store}",
        "privacy": "Privacy",
        "page": "App page",
        "foot_stores": "Developer pages in the stores",
        "foot_play": "All apps on Google Play",
        "foot_appstore": "All apps on the App Store",
        "foot_contact": "Contact",
        "note": None,
        "note_link": None,
    },
}


def e(value):
    return html.escape(value, quote=True)


def all_apps():
    return [app for section in DATA["sections"] for app in section["apps"]]


def tile(app, lang, index, prefix):
    return (
        f'<a class="tile" href="#{e(app["slug"])}" style="--i:{index}" '
        f'data-name="{e(app["name"][lang])}" data-kind="{e(app["kind"][lang])}">'
        f'<img src="{prefix}assets/icons/{e(app["slug"])}.webp" alt="{e(app["name"][lang])}" '
        f'width="256" height="256"></a>'
    )


def card(app, lang, prefix):
    t = TEXT[lang]
    name = app["name"][lang]
    links = []
    if app.get("play"):
        links.append(
            f'<a class="store" href="{e(PLAY.format(app["play"]))}" '
            f'aria-label="{e(t["on_store"].format(name=name, store="Google Play"))}">Google Play</a>'
        )
    if app.get("appstore"):
        links.append(
            f'<a class="store" href="{e(APPSTORE.format(app["appstore"]))}" '
            f'aria-label="{e(t["on_store"].format(name=name, store="App Store"))}">App Store</a>'
        )
    extra = []
    if app.get("page"):
        extra.append(
            f'<a class="minor" href="{e(SITE + app["page"][lang])}" '
            f'aria-label="{e(name)}: {e(t["page"])}">{e(t["page"])}</a>'
        )
    extra.append(
        f'<a class="minor" href="{e(SITE + app["privacy"][lang])}" '
        f'aria-label="{e(name)}: {e(t["privacy"])}">{e(t["privacy"])}</a>'
    )
    return f"""
        <li class="app" id="{e(app["slug"])}">
          <img class="app-icon" src="{prefix}assets/icons/{e(app["slug"])}.webp" alt="" width="64" height="64" loading="lazy">
          <div class="app-body">
            <p class="app-kind">{e(app["kind"][lang])}</p>
            <h3 class="app-name">{e(name)}</h3>
            <p class="app-blurb">{e(app["blurb"][lang])}</p>
            <div class="app-links">
              {" ".join(links)}
              <span class="minors">{" ".join(extra)}</span>
            </div>
          </div>
        </li>"""


def section(sec, lang, prefix):
    t = TEXT[lang]
    sid = sec["id"][lang]
    count = len(sec["apps"])
    intro = f'\n          <p>{e(sec["intro"][lang])}</p>' if sec.get("intro") else ""
    cards = "".join(card(app, lang, prefix) for app in sec["apps"])
    return f"""
    <section class="shelf" id="{e(sid)}" aria-labelledby="h-{e(sid)}">
      <div class="wrap shelf-grid">
        <div class="shelf-head">
          <h2 id="h-{e(sid)}">{e(sec["title"][lang])} <span class="count">{count}<span class="vh"> {e(t["apps_word"])}</span></span></h2>{intro}
        </div>
        <ul class="apps" role="list">{cards}
        </ul>
      </div>
    </section>"""


def page(lang):
    t = TEXT[lang]
    prefix = t["prefix"]
    apps = all_apps()
    by_slug = {app["slug"]: app for app in apps}
    n = len(apps)

    order = DATA["panel_order"]
    missing = set(by_slug) - set(order)
    if missing:
        raise SystemExit(f"panel_order is missing: {', '.join(sorted(missing))}")
    # Pick a column count that fills the panel's last row. If none does, the
    # unit399 tile grows, first to two cells wide, then to two by two, and we
    # try again; failing that, five columns.
    def fill(cells, prefer=(5, 4, 6)):
        return next((c for c in prefer if cells % c == 0), None)

    cols, mark = fill(len(order)), ""
    if cols is None and "*" in order:
        at = order.index("*")
        for extra, grow, prefer in ((1, "tile-wide", (5, 4, 6)), (3, "tile-big", (5, 6, 4))):
            cells = len(order) + extra
            cols = fill(cells, prefer)
            if cols is None:
                continue
            mark = grow
            if at % cols == cols - 1:
                raise SystemExit(
                    "panel_order: the unit399 tile is two cells wide here and must not "
                    f"start in the last of the {cols} columns; move '*'"
                )
            if grow == "tile-big" and at // cols >= cells // cols - 1:
                raise SystemExit(
                    "panel_order: the unit399 tile is two cells tall here and must not "
                    f"start in the last of the {cells // cols} rows; move '*'"
                )
            break
    cols = cols or 5

    tiles = []
    for index, slug in enumerate(order):
        if slug == "*":
            tiles.append(
                f'<span class="tile tile-mark{" " + mark if mark else ""}" '
                f'style="--i:{index}" aria-hidden="true">'
                f"<span>unit</span><span>399</span></span>"
            )
        else:
            tiles.append(tile(by_slug[slug], lang, index, prefix))

    jump = "".join(
        f'<li><a href="#{e(sec["id"][lang])}">{e(sec["title"][lang])} '
        f'<span class="jump-count">{len(sec["apps"])}</span></a></li>'
        for sec in DATA["sections"]
    )
    sections = "".join(section(sec, lang, prefix) for sec in DATA["sections"])

    tr_href = "./" if lang == "tr" else "../"
    en_href = "en/" if lang == "tr" else "./"
    cur_tr = ' aria-current="page"' if lang == "tr" else ""
    cur_en = ' aria-current="page"' if lang == "en" else ""

    note = ""
    if t["note"]:
        note = (
            f'\n  <p class="lang-note" lang="en" hidden>{e(t["note"])} '
            f'<a href="{en_href}" data-lang="en">{e(t["note_link"])} →</a></p>'
        )

    return f"""<!doctype html>
<html lang="{lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(t["title"])}</title>
  <meta name="description" content="{e(t["description"])}">
  <link rel="canonical" href="{SITE}{t["path"]}">
  <link rel="alternate" hreflang="tr" href="{SITE}/">
  <link rel="alternate" hreflang="en" href="{SITE}/en/">
  <link rel="alternate" hreflang="x-default" href="{SITE}/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="unit399">
  <meta property="og:title" content="{e(t["title"])}">
  <meta property="og:description" content="{e(t["description"])}">
  <meta property="og:url" content="{SITE}{t["path"]}">
  <meta property="og:locale" content="{t["locale"]}">
  <meta name="theme-color" content="#f4f7f6" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0d1430" media="(prefers-color-scheme: dark)">
  <link rel="icon" href="{prefix}assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="{prefix}assets/fonts/young-serif-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="{prefix}assets/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{prefix}assets/site.css">
</head>
<body>
  <a class="skip" href="#main">{e(t["skip"])}</a>{note}
  <header class="top wrap">
    <a class="mark" href="{tr_href if lang == "tr" else en_href}">unit<span>399</span></a>
    <nav class="langs" aria-label="{e(t["lang_nav"])}">
      <a href="{tr_href}" lang="tr" hreflang="tr" data-lang="tr"{cur_tr}>TR</a>
      <a href="{en_href}" lang="en" hreflang="en" data-lang="en"{cur_en}>EN</a>
    </nav>
  </header>

  <main id="main">
    <section class="hero wrap">
      <div class="hero-copy">
        <h1>{e(t["h1"])}</h1>
        <p class="lede">{e(t["lede"].format(n=n))}</p>
        <nav aria-label="{e(t["jump"])}">
          <ul class="jump" role="list">{jump}</ul>
        </nav>
      </div>
      <figure class="panel" aria-label="{e(t["panel"])}">
        <div class="tiles" style="--cols:{cols}">
          {chr(10).join("          " + x for x in tiles).strip()}
        </div>
        <figcaption class="panel-caption"><span>{e(t["caption"].format(n=n))}</span></figcaption>
      </figure>
    </section>
{sections}
  </main>

  <footer class="foot">
    <div class="wrap foot-grid">
      <p class="mark mark-small">unit<span>399</span></p>
      <div>
        <h2 class="foot-title">{e(t["foot_stores"])}</h2>
        <ul role="list">
          <li><a href="{e(DEV["play"])}">{e(t["foot_play"])}</a></li>
          <li><a href="{e(DEV["appstore"])}">{e(t["foot_appstore"])}</a></li>
        </ul>
      </div>
      <div>
        <h2 class="foot-title">{e(t["foot_contact"])}</h2>
        <ul role="list">
          <li><a href="mailto:{e(DEV["email"])}">{e(DEV["email"])}</a></li>
        </ul>
      </div>
    </div>
  </footer>

  <script src="{prefix}assets/site.js" defer></script>
</body>
</html>
"""


def main():
    for lang in ("tr", "en"):
        target = ROOT / ("index.html" if lang == "tr" else "en/index.html")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(page(lang), encoding="utf-8", newline="\n")
        print(f"wrote {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
