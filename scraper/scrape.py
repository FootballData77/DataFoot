"""
Data Foot - script de collecte des données
==========================================

Ce script va chercher les données sur Transfermarkt (transfermarkt.fr) pour
les 5 grands championnats européens et les enregistre dans le dossier data/
sous forme de fichiers JSON. Le site (index.html) lit ensuite ces fichiers.

Données collectées pour chaque championnat et chaque saison :
  - les clubs (valeur de l'effectif, âge moyen, nombre de joueurs...)
  - les joueurs de chaque club (valeur marchande, poste, âge, nationalité, contrat...)
  - le classement
  - le bilan financier du mercato par club (dépenses, recettes, solde)
  - la liste des transferts (arrivées / départs avec leur prix)
  - les meilleurs buteurs

Utilisation :
    python scraper/scrape.py                      # saison en cours + saison précédente
    python scraper/scrape.py --seasons 2026       # une seule saison
    python scraper/scrape.py --leagues FR1        # seulement la Ligue 1
    python scraper/scrape.py --max-clubs 3        # test rapide (3 clubs par championnat)

Le script attend quelques secondes entre chaque page pour ne pas surcharger
le site (scraping "poli").
"""

import argparse
import datetime as dt
import json
import random
import re
import sys
import time
from pathlib import Path

import requests
from bs4 import BeautifulSoup

BASE = "https://www.transfermarkt.fr"
DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# Les 5 championnats : code Transfermarkt -> (nom dans l'URL, nom affiché, pays)
LEAGUES = {
    "FR1": ("ligue-1", "Ligue 1", "France"),
    "GB1": ("premier-league", "Premier League", "Angleterre"),
    "ES1": ("laliga", "LaLiga", "Espagne"),
    "IT1": ("serie-a", "Serie A", "Italie"),
    "L1": ("bundesliga", "Bundesliga", "Allemagne"),
}

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
}

DELAY_MIN, DELAY_MAX = 2.5, 5.0  # secondes entre deux pages


# ---------------------------------------------------------------------------
# Téléchargement des pages
# ---------------------------------------------------------------------------

class Fetcher:
    """Télécharge les pages en gardant les cookies, avec pauses et nouvelles tentatives."""

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update(HEADERS)
        self.pages = 0
        self.errors = 0

    def get(self, path):
        url = path if path.startswith("http") else BASE + path
        for attempt in range(1, 4):
            time.sleep(random.uniform(DELAY_MIN, DELAY_MAX))
            try:
                r = self.session.get(url, timeout=30)
            except requests.RequestException as e:
                log(f"   ! erreur réseau ({e.__class__.__name__}), tentative {attempt}/3")
                time.sleep(10 * attempt)
                continue
            if r.status_code == 200:
                self.pages += 1
                return BeautifulSoup(r.text, "lxml")
            log(f"   ! code {r.status_code} pour {url} (tentative {attempt}/3)")
            if r.status_code in (403, 429, 500, 502, 503, 504):
                time.sleep(20 * attempt)
            else:
                break
        self.errors += 1
        return None


def log(msg):
    print(msg, flush=True)


# ---------------------------------------------------------------------------
# Petites fonctions de nettoyage
# ---------------------------------------------------------------------------

def clean(text):
    return re.sub(r"\s+", " ", (text or "")).strip()


def parse_money(text):
    """'180,00 M €' -> 180000000 ; '500 k €' -> 500000 ; '1,20 Mrd €' -> 1200000000.
    Renvoie None si ce n'est pas un montant (ex : 'Prêt', '-', '?')."""
    t = clean(text).lower().replace(" ", " ").replace("\xa0", " ")
    m = re.search(r"(-?\+?\d+(?:[.,]\d+)?)\s*(mrd|md|bn|mio|m|k|th)?\.?\s*(?:€|eur)", t)
    if not m:
        m = re.search(r"€\s*(-?\d+(?:[.,]\d+)?)\s*(bn|m|k)?", t)
        if not m:
            return None
    num = float(m.group(1).replace(",", ".").replace("+", ""))
    unit = (m.group(2) or "").rstrip(".")
    mult = {"mrd": 1e9, "md": 1e9, "bn": 1e9, "mio": 1e6, "m": 1e6, "k": 1e3, "th": 1e3}.get(unit, 1)
    return int(round(num * mult))


def parse_int(text):
    m = re.search(r"-?\d+", clean(text).replace(" ", ""))
    return int(m.group(0)) if m else None


def parse_float(text):
    m = re.search(r"\d+(?:[.,]\d+)?", clean(text))
    return float(m.group(0).replace(",", ".")) if m else None


def id_from_href(href, kind):
    """'/paris-saint-germain/startseite/verein/583/saison_id/2026' -> 583 (kind='verein')."""
    m = re.search(rf"/{kind}/(\d+)", href or "")
    return int(m.group(1)) if m else None


def direct_tds(tr):
    return tr.find_all("td", recursive=False)


def club_link(tag):
    """Premier lien vers un club (avec du texte) dans une cellule ou une ligne."""
    for a in tag.select('a[href*="/verein/"]'):
        name = clean(a.get_text()) or clean(a.get("title"))
        if name:
            return id_from_href(a["href"], "verein"), name
    return None, None


def item_rows(soup_or_tag):
    table = soup_or_tag.select_one("table.items")
    if not table:
        return []
    body = table.find("tbody") or table
    return [tr for tr in body.find_all("tr", recursive=False) if direct_tds(tr)]


POSITION_GROUPS = [
    ("Gardien", ["gardien", "goalkeeper"]),
    ("Défenseur", ["défenseur", "defenseur", "latéral", "lateral", "arrière", "back", "defender"]),
    ("Milieu", ["milieu", "midfield"]),
    ("Attaquant", ["ailier", "avant-centre", "attaquant", "deuxième attaquant", "winger", "forward", "striker"]),
]


def position_group(position):
    p = (position or "").lower()
    for group, keys in POSITION_GROUPS:
        if any(k in p for k in keys):
            return group
    return "Autre"


# ---------------------------------------------------------------------------
# Lecture de chaque type de page
# ---------------------------------------------------------------------------

def parse_clubs(soup, league):
    """Page d'accueil du championnat : liste des clubs avec la valeur de leur effectif."""
    clubs = []
    for tr in item_rows(soup):
        cid, name = club_link(tr)
        if not cid:
            continue
        tds = direct_tds(tr)
        centered = [clean(td.get_text()) for td in tds if "zentriert" in (td.get("class") or [])]
        centered = [c for c in centered if c]  # enlève la cellule du logo
        money = [parse_money(td.get_text()) for td in tds if "rechts" in (td.get("class") or [])]
        money = [m for m in money if m is not None]
        href = tr.select_one('a[href*="/verein/"]')["href"]
        clubs.append({
            "id": cid,
            "name": name,
            "slug": href.strip("/").split("/")[0],
            "league": league,
            "squad": parse_int(centered[0]) if len(centered) > 0 else None,
            "avg_age": parse_float(centered[1]) if len(centered) > 1 else None,
            "foreigners": parse_int(centered[2]) if len(centered) > 2 else None,
            "avg_value": money[-2] if len(money) >= 2 else None,
            "total_value": money[-1] if money else None,
        })
    # un même club peut apparaître deux fois (lien logo + lien nom) : on dédoublonne
    seen, out = set(), []
    for c in clubs:
        if c["id"] not in seen:
            seen.add(c["id"])
            out.append(c)
    return out


DATE_RE = re.compile(
    r"\d{2}/\d{2}/\d{4}|\d{2}\.\d{2}\.\d{4}"          # 30/06/2030
    r"|\d{1,2} [a-zéèûôA-Z]{3,9}\.? \d{4}"               # 30 juin 2030, 13 févr. 1999
    r"|[A-Za-zéû]{3,5}\.? \d{1,2}, \d{4}"                # Jun 30, 2030
)


def parse_squad(soup, club, league):
    """Effectif détaillé d'un club : un joueur par ligne."""
    players = []
    for tr in item_rows(soup):
        a = tr.select_one('td.hauptlink a[href*="/spieler/"]')
        if not a:
            continue
        pid = id_from_href(a["href"], "spieler")
        name = clean(a.get_text()) or clean(a.get("title"))
        inline = tr.select_one("table.inline-table")
        position = ""
        if inline:
            rows = inline.find_all("tr")
            if len(rows) > 1:
                position = clean(rows[-1].get_text())
        tds = direct_tds(tr)
        age, birth, contract, joined, height, foot = None, None, None, None, None, None
        nats = []
        for td in tds:
            cls = td.get("class") or []
            if "zentriert" not in cls:
                continue
            txt = clean(td.get_text())
            imgs = td.select("img.flaggenrahmen")
            if imgs and not txt:
                nats = [clean(i.get("title")) for i in imgs if i.get("title")]
                continue
            m_age = re.search(r"\((\d{1,2})\)", txt)
            if m_age and age is None:
                age = int(m_age.group(1))
                d = DATE_RE.search(txt)
                birth = d.group(0) if d else None
                continue
            if re.search(r"\d,\d{2}\s*m", txt):
                height = parse_float(txt)
                continue
            if txt.lower() in ("droit", "gauche", "les deux", "right", "left", "both"):
                foot = txt.lower()
                continue
            if DATE_RE.fullmatch(txt):
                # la 1re date seule = arrivée au club, la dernière = fin de contrat
                if joined is None:
                    joined = txt
                else:
                    contract = txt
        # si une seule date (pas de colonne arrivée), on la considère comme contrat
        if joined and not contract and len([t for t in tds if DATE_RE.fullmatch(clean(t.get_text()))]) == 1:
            contract, joined = joined, None
        value_td = tr.select_one("td.rechts.hauptlink") or (tds[-1] if tds else None)
        value = parse_money(value_td.get_text()) if value_td else None
        players.append({
            "id": pid,
            "name": name,
            "club": club["id"],
            "league": league,
            "position": position,
            "pos_group": position_group(position),
            "age": age,
            "birth": birth,
            "nationality": nats[0] if nats else None,
            "nationalities": nats,
            "height": height,
            "foot": foot,
            "joined": joined,
            "contract": contract,
            "value": value,
        })
    return players


def parse_standings(soup, league):
    out = []
    for tr in item_rows(soup):
        cid, name = club_link(tr)
        if not cid:
            continue
        nums = []
        for td in direct_tds(tr):
            txt = clean(td.get_text())
            if re.fullmatch(r"-?\+?\d+", txt):
                nums.append(int(txt.replace("+", "")))
            elif re.fullmatch(r"\d+:\d+", txt):
                nums.append(txt)
        # attendu : rang, joués, G, N, P, "bp:bc", diff, points
        goals = next((n for n in nums if isinstance(n, str)), None)
        ints = [n for n in nums if isinstance(n, int)]
        if len(ints) < 7:
            continue
        gf, ga = (map(int, goals.split(":")) if goals else (None, None))
        out.append({
            "league": league, "club": cid, "club_name": name,
            "rank": ints[0], "played": ints[1], "won": ints[2], "draw": ints[3], "lost": ints[4],
            "gf": gf, "ga": ga, "diff": ints[-2], "pts": ints[-1],
        })
    return out


def parse_finances(soup, league):
    """Page 'Recettes et dépenses' : bilan mercato par club."""
    out = []
    for tr in item_rows(soup):
        cid, name = club_link(tr)
        if not cid:
            continue
        tds = direct_tds(tr)
        money = [parse_money(td.get_text()) for td in tds if "rechts" in (td.get("class") or [])]
        # les nombres d'arrivées/départs sont après la cellule du nom du club (la 1re est le rang)
        name_idx = next((i for i, td in enumerate(tds) if clean(td.get_text()) == name), 0)
        counts = [parse_int(td.get_text()) for td in tds[name_idx + 1:]
                  if "zentriert" in (td.get("class") or []) and re.fullmatch(r"\d+", clean(td.get_text()))]
        money = [m if m is not None else 0 for m in money]
        if len(money) < 2:
            continue
        spent, received = money[0], money[1]
        balance = money[2] if len(money) > 2 else received - spent
        # sur Transfermarkt les dépenses peuvent être affichées en négatif
        spent, received = abs(spent), abs(received)
        out.append({
            "league": league, "club": cid, "club_name": name,
            "spent": spent, "received": received, "balance": received - spent if balance is None else balance,
            "arrivals": counts[0] if len(counts) > 0 else None,
            "departures": counts[1] if len(counts) > 1 else None,
        })
    return out


def parse_fee(text):
    """Prix d'un transfert. 'Fin du prêt30 juin 20261,35 mio. €' : on enlève la date avant de lire le montant."""
    return parse_money(DATE_RE.sub(" ", clean(text)))


def fee_kind(text):
    t = clean(text).lower()
    if "fin de prêt" in t or "fin du prêt" in t or "end of loan" in t:
        return "fin_pret"
    if "prêt" in t or "loan" in t:
        return "pret"
    if "libre" in t or "gratuit" in t or "free" in t:
        return "libre"
    if parse_money(t) is not None:
        return "transfert"
    return "inconnu"


def parse_transfers(soup, league):
    """Page 'Transferts' du championnat : un bloc par club avec arrivées et départs."""
    out = []
    for box in soup.select("div.box"):
        h2 = box.find("h2")
        if not h2:
            continue
        cid, cname = club_link(h2)
        if not cid:
            continue
        tables = box.select("table")
        tables = [t for t in tables if t.find("thead") and "inline-table" not in (t.get("class") or [])]
        for idx, table in enumerate(tables[:2]):
            head = clean(table.find("thead").get_text()).lower()
            if "arriv" in head or "in" == head[:2]:
                direction = "in"
            elif "départ" in head or "depart" in head:
                direction = "out"
            else:
                direction = "in" if idx == 0 else "out"
            body = table.find("tbody") or table
            for tr in body.find_all("tr", recursive=False):
                pa = tr.select_one('a[href*="/spieler/"]')
                if not pa:
                    continue
                tds = direct_tds(tr)
                if not tds:
                    continue
                fee_text = clean(tds[-1].get_text())
                other = None
                for a in tr.select('a[href*="/verein/"]'):
                    t = clean(a.get_text()) or clean(a.get("title"))
                    if t:
                        other = t
                        break
                age = None
                for td in tds:
                    if "alter" in " ".join(td.get("class") or []) or re.fullmatch(r"\d{2}", clean(td.get_text())):
                        age = parse_int(td.get_text())
                        break
                pos = None
                for td in tds:
                    c = " ".join(td.get("class") or [])
                    if "pos-transfer" in c or "kurzpos" in c:
                        pos = clean(td.get_text())
                        break
                mv = None
                for td in tds[:-1]:
                    c = " ".join(td.get("class") or [])
                    if "mw-transfer" in c or ("rechts" in c and parse_money(td.get_text())):
                        mv = parse_money(td.get_text())
                        break
                out.append({
                    "league": league, "club": cid, "club_name": cname, "direction": direction,
                    "player": clean(pa.get_text()) or clean(pa.get("title")),
                    "player_id": id_from_href(pa["href"], "spieler"),
                    "age": age, "position": pos, "other_club": other,
                    "fee": parse_fee(fee_text), "fee_text": fee_text, "kind": fee_kind(fee_text),
                    "market_value": mv,
                })
    return out


def parse_scorers(soup, league):
    out = []
    for tr in item_rows(soup):
        pa = tr.select_one('td.hauptlink a[href*="/spieler/"]') or tr.select_one('a[href*="/spieler/"]')
        if not pa:
            continue
        cid, cname = None, None
        for a in tr.select('a[href*="/verein/"]'):
            cid = id_from_href(a["href"], "verein")
            cname = clean(a.get("title")) or clean(a.get_text())
            if cid:
                break
        nums = [int(clean(td.get_text())) for td in direct_tds(tr)
                if re.fullmatch(r"\d+", clean(td.get_text()))]
        if len(nums) < 2:
            continue
        out.append({
            "league": league, "player": clean(pa.get_text()) or clean(pa.get("title")),
            "player_id": id_from_href(pa["href"], "spieler"),
            "club": cid, "club_name": cname,
            "matches": nums[-2] if len(nums) >= 3 else nums[0],
            "goals": nums[-1],
        })
    return out[:25]


# ---------------------------------------------------------------------------
# Programme principal
# ---------------------------------------------------------------------------

def current_season(today=None):
    """Transfermarkt numérote les saisons par l'année de début : 2026 = saison 2026/27."""
    today = today or dt.date.today()
    return today.year if today.month >= 7 else today.year - 1


def scrape_season(f, season, leagues, max_clubs=None):
    data = {
        "season": season,
        "label": f"{season}/{str(season + 1)[-2:]}",
        "leagues": [], "clubs": [], "players": [], "standings": [],
        "finances": [], "transfers": [], "scorers": [],
    }
    for code in leagues:
        slug, lname, country = LEAGUES[code]
        log(f"\n== {lname} {data['label']} ==")

        soup = f.get(f"/{slug}/startseite/wettbewerb/{code}/plus/?saison_id={season}")
        clubs = parse_clubs(soup, code) if soup else []
        log(f"   {len(clubs)} clubs")
        if max_clubs:
            clubs_to_scan = clubs[:max_clubs]
        else:
            clubs_to_scan = clubs
        data["leagues"].append({"code": code, "name": lname, "country": country})
        data["clubs"].extend(clubs)

        for i, club in enumerate(clubs_to_scan, 1):
            soup = f.get(f"/{club['slug']}/kader/verein/{club['id']}/saison_id/{season}/plus/1")
            players = parse_squad(soup, club, code) if soup else []
            data["players"].extend(players)
            log(f"   [{i}/{len(clubs_to_scan)}] {club['name']} : {len(players)} joueurs")

        steps = [
            ("standings", f"/{slug}/tabelle/wettbewerb/{code}/saison_id/{season}", parse_standings),
            ("finances", f"/{slug}/einnahmenausgaben/wettbewerb/{code}/plus/0?ids=a&sa=&saison_id={season}"
                         f"&saison_id_bis={season}&nat=&pos=&w_s=", parse_finances),
            ("transfers", f"/{slug}/transfers/wettbewerb/{code}/plus/?saison_id={season}&s_w=&leihe=1&intern=0",
             parse_transfers),
            ("scorers", f"/{slug}/torschuetzenliste/wettbewerb/{code}/saison_id/{season}", parse_scorers),
        ]
        for key, path, parser in steps:
            soup = f.get(path)
            try:
                rows = parser(soup, code) if soup else []
            except Exception as e:  # une page qui change de format ne doit pas tout casser
                log(f"   ! lecture impossible de '{key}' : {e}")
                rows = []
            data[key].extend(rows)
            log(f"   {key} : {len(rows)} lignes")
    return data


def main():
    ap = argparse.ArgumentParser(description="Collecte des données Transfermarkt")
    ap.add_argument("--seasons", nargs="*", type=int, help="ex : 2026 2025 (défaut : saison en cours + précédente)")
    ap.add_argument("--leagues", nargs="*", default=list(LEAGUES), help="codes : FR1 GB1 ES1 IT1 L1")
    ap.add_argument("--max-clubs", type=int, default=None, help="limite de clubs par championnat (pour tester)")
    args = ap.parse_args()

    seasons = args.seasons or [current_season(), current_season() - 1]
    DATA_DIR.mkdir(exist_ok=True)
    f = Fetcher()

    for season in seasons:
        data = scrape_season(f, season, args.leagues, args.max_clubs)
        out = DATA_DIR / f"season_{season}.json"
        if not data["players"] and out.exists():
            log(f"\n!! Aucun joueur récupéré pour {season} : on garde l'ancien fichier {out.name}")
            continue
        out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        log(f"\n-> {out.name} : {len(data['clubs'])} clubs, {len(data['players'])} joueurs, "
            f"{len(data['transfers'])} transferts")

    # meta.json : la liste des saisons disponibles, lue en premier par le site
    available = sorted((int(p.stem.split("_")[1]) for p in DATA_DIR.glob("season_*.json")), reverse=True)
    meta = {
        "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes"),
        "seasons": [{"id": s, "label": f"{s}/{str(s + 1)[-2:]}"} for s in available],
        "leagues": [{"code": c, "name": v[1], "country": v[2]} for c, v in LEAGUES.items()],
        "source": "Transfermarkt (transfermarkt.fr)",
    }
    (DATA_DIR / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    log(f"\nTerminé : {f.pages} pages lues, {f.errors} échecs.")
    # Tables CSV pour Power BI (modèle en étoile), dans powerbi/donnees/
    try:
        import export_powerbi
        export_powerbi.main()
    except Exception as e:
        log(f"Export Power BI impossible : {e}")
    if f.pages == 0:
        log("Aucune page n'a pu être lue : le site bloque peut-être les serveurs. "
            "Lance le script depuis ton ordinateur (voir README).")
        sys.exit(1)


if __name__ == "__main__":
    main()
