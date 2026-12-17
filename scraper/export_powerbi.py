"""
Data Foot - préparation des données pour Power BI
=================================================

Transforme les fichiers JSON produits par scrape.py (data/season_XXXX.json)
en tables CSV propres, organisées en modèle en étoile :

  Tables de faits                       Tables de dimensions
  ---------------                       --------------------
  fait_effectifs.csv   (1 ligne = 1 joueur dans 1 club pour 1 saison)
  fait_transferts.csv  (1 ligne = 1 arrivée ou 1 départ)      dim_club.csv
  fait_bilan_mercato.csv (1 ligne = 1 club, 1 saison)         dim_championnat.csv
  fait_classement.csv  (1 ligne = 1 club, 1 saison)           dim_saison.csv
  fait_comptes_dncg.csv (1 ligne = 1 club, 1 exercice)        dim_poste.csv

Les montants sont en euros, les décimales avec un point, les dates au format AAAA-MM-JJ.
La table des comptes DNCG vient du fichier powerbi/donnees_sources/comptes_dncg_2024_2025.csv
(saisie depuis les comptes individuels publiés par la DNCG / LFP).

Utilisation :  python scraper/export_powerbi.py
"""

import csv
import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "powerbi" / "donnees"
SOURCES = ROOT / "powerbi" / "donnees_sources"

MOIS = {"janv": 1, "févr": 2, "fevr": 2, "mars": 3, "avr": 4, "mai": 5, "juin": 6, "juil": 7,
        "août": 8, "aout": 8, "sept": 9, "oct": 10, "nov": 11, "déc": 12, "dec": 12}
TYPES = {"transfert": "Transfert payant", "pret": "Prêt", "libre": "Libre", "fin_pret": "Fin de prêt",
         "inconnu": "Montant non communiqué"}
POSTES = [("Gardien", 1), ("Défenseur", 2), ("Milieu", 3), ("Attaquant", 4), ("Autre", 5)]


def to_date(text):
    """'30 juin 2030' ou '30/06/2030' -> date (ou None)."""
    if not text:
        return None
    t = text.strip().lower()
    m = re.match(r"(\d{1,2}) ([a-zéûô]+)\.? (\d{4})", t)
    if m and m.group(2)[:5].rstrip(".") in MOIS or (m and m.group(2)[:4] in MOIS):
        mois = MOIS.get(m.group(2)[:5].rstrip("."), MOIS.get(m.group(2)[:4]))
        return dt.date(int(m.group(3)), mois, int(m.group(1)))
    m = re.match(r"(\d{2})[/.](\d{2})[/.](\d{4})", t)
    if m:
        return dt.date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    return None


def iso(d):
    return d.isoformat() if d else ""


def write(name, rows, cols):
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: ("" if r.get(k) is None else r.get(k)) for k in cols})
    print(f"{name:28s} {len(rows):6d} lignes")


def main():
    seasons = sorted(int(p.stem.split("_")[1]) for p in DATA.glob("season_*.json"))
    last = seasons[-1]
    leagues, clubs = {}, {}
    eff, trans, bilan, classement = [], [], [], []

    for s in seasons:
        d = json.loads((DATA / f"season_{s}.json").read_text(encoding="utf-8"))
        debut_saison = dt.date(s, 7, 1)
        for l in d["leagues"]:
            leagues[l["code"]] = l
        for c in d["clubs"]:
            clubs[c["id"]] = {"club_id": c["id"], "club": c["name"], "code_championnat": c["league"]}
        pays = {l["code"]: l["country"] for l in d["leagues"]}
        for p in d["players"]:
            fin = to_date(p.get("contract"))
            arrivee = to_date(p.get("joined"))
            # Pour une saison passée, Transfermarkt n'affiche que la date d'arrivée :
            # une "fin de contrat" antérieure à la fin de saison est en fait une arrivée.
            if fin and not arrivee and fin < dt.date(s + 1, 6, 1):
                arrivee, fin = fin, None
            eff.append({
                "saison_id": s, "joueur_id": p["id"], "joueur": p["name"], "club_id": p["club"],
                "code_championnat": p["league"], "poste": p.get("position") or "", "groupe_poste": p["pos_group"],
                "age": p.get("age"), "nationalite": p.get("nationality") or "",
                "est_etranger": 0 if p.get("nationality") == pays.get(p["league"]) else 1,
                "taille_m": p.get("height"), "pied": p.get("foot") or "",
                "date_arrivee": iso(arrivee), "fin_contrat": iso(fin), "annee_fin_contrat": fin.year if fin else None,
                "valeur_marchande_eur": p.get("value"),
            })
        for t in d["transfers"]:
            trans.append({
                "saison_id": s, "club_id": t["club"], "code_championnat": t["league"],
                "sens": "Arrivée" if t["direction"] == "in" else "Départ",
                "joueur_id": t.get("player_id"), "joueur": t["player"], "age": t.get("age"), "poste": t.get("position") or "",
                "autre_club": t.get("other_club") or "", "type_operation": TYPES.get(t["kind"], t["kind"]),
                "montant_eur": t.get("fee"), "valeur_marchande_eur": t.get("market_value"), "montant_texte": t.get("fee_text") or "",
            })
        for f in d["finances"]:
            bilan.append({"saison_id": s, "club_id": f["club"], "code_championnat": f["league"],
                          "depenses_eur": f["spent"], "recettes_eur": f["received"], "solde_eur": f["balance"],
                          "nb_arrivees": f.get("arrivals"), "nb_departs": f.get("departures")})
        for r in d["standings"]:
            classement.append({"saison_id": s, "club_id": r["club"], "code_championnat": r["league"],
                               "rang": r["rank"], "matchs": r["played"], "victoires": r["won"], "nuls": r["draw"],
                               "defaites": r["lost"], "buts_pour": r["gf"], "buts_contre": r["ga"],
                               "difference": r["diff"], "points": r["pts"]})

    # Valeur du même joueur la saison précédente (dans n'importe quel club du périmètre),
    # pour mesurer l'évolution de valeur à effectif constant
    prev = {}
    for r in eff:
        if r["valeur_marchande_eur"] is not None:
            prev[(r["saison_id"], r["joueur_id"])] = max(prev.get((r["saison_id"], r["joueur_id"]), 0), r["valeur_marchande_eur"])
    for r in eff:
        r["valeur_saison_precedente_eur"] = prev.get((r["saison_id"] - 1, r["joueur_id"]))

    # Comptes DNCG (source financière n°2)
    dncg = []
    src = SOURCES / "comptes_dncg_2024_2025.csv"
    for r in csv.DictReader(open(src, encoding="utf-8")):
        cid = int(r["club_id"])
        if cid not in clubs:  # club relégué depuis : on l'ajoute à la dimension pour garder le lien
            clubs[cid] = {"club_id": cid, "club": r["club_dncg"], "code_championnat": "FR1"}
        m = lambda k: round(float(r[k]) * 1e6)
        dncg.append({"club_id": cid, "club_dncg": r["club_dncg"], "exercice": r["exercice"],
                     "recettes_hors_mutations_eur": m("recettes_meur"), "masse_salariale_eur": m("masse_salariale_meur"),
                     "plus_values_cessions_eur": m("plus_values_meur"), "resultat_net_eur": m("resultat_net_meur"),
                     "situation_nette_eur": m("situation_nette_meur")})
    dncg_ids = {r["club_id"] for r in dncg}
    l1_last = {c["club_id"] for c in eff if c["saison_id"] == last and c["code_championnat"] == "FR1"}
    for c in clubs.values():
        c["championnat"] = leagues.get(c["code_championnat"], {}).get("name", c["code_championnat"])
        c["comptes_dncg_disponibles"] = "Oui" if c["club_id"] in dncg_ids else "Non"
        c["en_ligue1_saison_courante"] = "Oui" if c["club_id"] in l1_last else "Non"

    write("fait_effectifs.csv", eff, list(eff[0]))
    write("fait_transferts.csv", trans, list(trans[0]))
    write("fait_bilan_mercato.csv", bilan, list(bilan[0]))
    write("fait_classement.csv", classement, list(classement[0]))
    write("fait_comptes_dncg.csv", dncg, list(dncg[0]))
    write("dim_club.csv", sorted(clubs.values(), key=lambda c: c["club"]),
          ["club_id", "club", "code_championnat", "championnat", "comptes_dncg_disponibles", "en_ligue1_saison_courante"])
    write("dim_championnat.csv", [{"code_championnat": k, "championnat": v["name"], "pays": v["country"]}
                                  for k, v in leagues.items()], ["code_championnat", "championnat", "pays"])
    write("dim_saison.csv", [{"saison_id": s, "saison": f"{s}/{str(s + 1)[-2:]}", "date_debut": f"{s}-07-01",
                              "saison_precedente_id": s - 1, "est_saison_courante": "Oui" if s == last else "Non"}
                             for s in seasons],
          ["saison_id", "saison", "date_debut", "saison_precedente_id", "est_saison_courante"])
    # Copie des comptes DNCG pour le site web
    (DATA / "comptes_dncg.json").write_text(json.dumps({
        "exercice": "2024/25", "source": "DNCG, comptes individuels des clubs (LFP, avril 2026)",
        "clubs": dncg}, ensure_ascii=False, indent=1), encoding="utf-8")
    write("dim_poste.csv", [{"groupe_poste": g, "ordre": o} for g, o in POSTES], ["groupe_poste", "ordre"])


if __name__ == "__main__":
    main()
