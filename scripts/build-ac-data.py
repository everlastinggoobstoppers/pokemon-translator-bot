"""Build data/animal-crossing.json: Animal Crossing names in English and Japanese.

Sources:
  - Villagers and special characters (all games, with rōmaji): Nookipedia, https://nookipedia.com
    (CC BY-SA 4.0), read from each page's infobox (ja-name / ja-name-r) through the MediaWiki API.
  - Fish, bugs, sea creatures, fossils, art and items (New Horizons): the community "Data
    Spreadsheet for Animal Crossing New Horizons" and its Translations sheet, as JSON from https://github.com/Norviah/animal-crossing.
    Also fills in any New Horizons villager or character that Nookipedia didn't give a Japanese name for.

Usage: python3 scripts/build-ac-data.py
"""
import json, os, re, sys, time, urllib.parse, urllib.request

UA = {"User-Agent": "pokemon-translator-bot/1.3 (https://github.com/everlastinggoobstoppers/pokemon-translator-bot)"}
WIKI_API = "https://nookipedia.com/w/api.php"
NORVIAH = "https://raw.githubusercontent.com/Norviah/animal-crossing/master/json/data/"

# Norviah file → (kind, category). Photos and posters are skipped: they are just "<villager>'s photo".
SHEETS = [
    ("Fish", "fish", None), ("Insects", "bug", None), ("Sea Creatures", "sea creature", None),
    ("Fossils", "fossil", None), ("Artwork", "art", None),
    ("Housewares", "item", "furniture"), ("Miscellaneous", "item", "furniture"),
    ("Wall-mounted", "item", "furniture"), ("Ceiling Decor", "item", "furniture"),
    ("Interior Structures", "item", "furniture"), ("Gyroids", "item", "gyroid"),
    ("Rugs", "item", "rug"), ("Wallpaper", "item", "wallpaper"), ("Floors", "item", "flooring"),
    ("Fencing", "item", "fence"), ("Tools-Goods", "item", "tool"), ("Music", "item", "song"),
    ("Tops", "item", "clothing"), ("Bottoms", "item", "clothing"), ("Dress-Up", "item", "clothing"),
    ("Headwear", "item", "clothing"), ("Accessories", "item", "clothing"), ("Socks", "item", "clothing"),
    ("Shoes", "item", "clothing"), ("Bags", "item", "clothing"), ("Umbrellas", "item", "clothing"),
    ("Clothing Other", "item", "clothing"), ("Other", "item", "material"),
]


def get_json(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def wiki(**params):
    params.update(format="json", formatversion="2")
    return get_json(WIKI_API + "?" + urllib.parse.urlencode(params))


def category(name):
    titles, cont = [], {}
    while True:
        d = wiki(action="query", list="categorymembers", cmtitle=f"Category:{name}",
                 cmnamespace="0", cmlimit="500", **cont)
        titles += [m["title"] for m in d["query"]["categorymembers"]]
        if "continue" not in d:
            return titles
        cont = {"cmcontinue": d["continue"]["cmcontinue"]}


def clean(s):
    s = re.sub(r"<ref[^>]*>.*?</ref>|<ref[^>]*/>|<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<br\s*/?>.*", "", s)          # keep only the first of several names
    s = re.sub(r"\{\{[^{}|]*\|([^{}|]*)[^{}]*\}\}", r"\1", s)  # {{template|text}} → text
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)    # [[link|text]] → text
    s = re.sub(r"<[^>]+>|'''?|\{\{|\}\}", "", s)
    return s.strip()


def field(text, name):
    m = re.search(rf"^\s*\|\s*{re.escape(name)}\s*=([^\n]*)", text, re.M)
    return clean(m.group(1)) if m else ""


def characters(cat, kind):
    rows = []
    titles = category(cat)
    for i in range(0, len(titles), 50):
        d = wiki(action="query", prop="revisions", rvprop="content", rvslots="main",
                 titles="|".join(titles[i:i + 50]))
        for page in d["query"]["pages"]:
            text = page["revisions"][0]["slots"]["main"]["content"]
            ja = field(text, "ja-name")
            if not ja or not re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", ja):  # e.g. "N/A"
                continue
            row = {"en": re.sub(r"\s*\(.*\)$", "", page["title"]), "ja": ja,
                   "romaji": field(text, "ja-name-r"), "kind": kind}
            species = field(text, "species").lower()
            if kind == "villager" and species:
                row["species"] = species
            rows.append(row)
        time.sleep(0.5)  # be polite to the wiki
    print(f"Nookipedia {cat}: {len(rows)} of {len(titles)} pages have a Japanese name", file=sys.stderr)
    return sorted(rows, key=lambda r: r["en"].lower())


def norviah(sheet):
    return get_json(NORVIAH + urllib.parse.quote(sheet) + ".json")


def main():
    rows = characters("Villagers", "villager") + characters("Special characters", "character")
    have = {r["en"].lower() for r in rows}

    by_ja = {r["ja"]: r for r in rows}

    # New Horizons villagers/characters Nookipedia gave no Japanese name for. A New Horizons name
    # for a character Nookipedia already has (e.g. "K.K." for K.K. Slider) becomes an alias.
    for sheet, kind in (("Villagers", "villager"), ("Special NPCs", "character")):
        for x in norviah(sheet):
            t = x.get("translations") or {}
            if x["name"].lower() in have or not t.get("jPja"):
                continue
            same = by_ja.get(t["jPja"])
            if same and same["kind"] == kind:
                same.setdefault("aliases", []).append(x["name"])
                have.add(x["name"].lower())
            else:
                row = {"en": x["name"], "ja": t["jPja"], "romaji": "", "kind": kind}
                if kind == "villager" and x.get("species"):
                    row["species"] = x["species"].lower()
                rows.append(row)
                by_ja[row["ja"]] = row
                have.add(x["name"].lower())

    for sheet, kind, cat in SHEETS:
        added = 0
        for x in norviah(sheet):
            t = x.get("translations") or {}
            en, ja = (t.get("uSen") or x["name"]).strip(), (t.get("jPja") or "").strip()
            if not ja or en.lower() in have:
                continue
            have.add(en.lower())
            row = {"en": en, "ja": ja, "kind": kind}
            if cat:
                row["category"] = cat
            rows.append(row)
            added += 1
        print(f"Norviah {sheet}: {added}", file=sys.stderr)

    out = os.path.join(os.path.dirname(__file__), "..", "data", "animal-crossing.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    print(f"wrote {len(rows)} entries to data/animal-crossing.json")


main()
