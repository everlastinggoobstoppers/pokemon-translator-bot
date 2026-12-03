"""Build data/pokemon.json from Bulbapedia's 'List of Japanese Pokémon names'.
Usage: python3 scripts/build-data.py [path/to/page.wiki]
Without an argument it downloads the wikitext through the MediaWiki API."""
import json, re, sys, urllib.request, os

API = ("https://bulbapedia.bulbagarden.net/w/api.php?action=parse"
       "&page=List_of_Japanese_Pok%C3%A9mon_names&prop=wikitext&format=json")

def load():
    if len(sys.argv) > 1:
        return open(sys.argv[1], encoding="utf-8").read()
    req = urllib.request.Request(API, headers={"User-Agent": "pokemon-translator-bot/1.0"})
    return json.load(urllib.request.urlopen(req))["parse"]["wikitext"]["*"]

def clean(s):
    s = re.sub(r"<ref[^>]*>.*?</ref>|<ref[^>]*/>", "", s)
    s = re.sub(r"<[^>]+>", "", s)
    return s.strip()

rows, seen = [], set()
for m in re.finditer(r"\{\{Lop/foreign\|(\d+)\|([^|]+)\|ja\|([^|]+)\|([^|]+)\|(.+?)\}\}\s*$", load(), re.M):
    num, en, ja, hep, tm = (clean(x) for x in m.groups())
    if (num, en) in seen:
        continue
    seen.add((num, en))
    rows.append({"id": int(num), "en": en, "ja": ja, "romaji": hep, "trademark": tm})

out = os.path.join(os.path.dirname(__file__), "..", "data", "pokemon.json")
json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"wrote {len(rows)} entries, last: {rows[-1]}")
