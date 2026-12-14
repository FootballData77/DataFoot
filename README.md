# ⚽ Data Foot — tableau de bord des 5 grands championnats

Projet de SI / sciences du numérique : un script Python récupère les données de
[Transfermarkt](https://www.transfermarkt.fr) (valeurs marchandes, effectifs, mercato, classements)
et un site web les affiche sous forme de tableau de bord interactif, hébergé gratuitement sur GitHub Pages.

## Comment ça marche

```
Transfermarkt ──(script Python)──> data/*.json ──(index.html + JavaScript)──> tableau de bord
                     ▲
        GitHub Actions le relance chaque lundi
```

| Fichier | Rôle |
|---|---|
| `scraper/scrape.py` | Le script Python : lit les pages de Transfermarkt et crée les fichiers JSON |
| `data/` | Les données (un fichier par saison + `meta.json`) |
| `index.html` | La page du site |
| `assets/style.css` | Le design (thème sombre) |
| `assets/charts.js` | Les graphiques (barres, colonnes, nuages de points) |
| `assets/app.js` | La logique : filtres, onglets, calculs |
| `.github/workflows/update.yml` | L'automatisation : relance le script et publie le site |

## Les 7 onglets

1. **Accueil** : chiffres clés, top 10 des joueurs, valeur par championnat, par poste, par âge
2. **Championnats** : comparaison des 5 championnats, classement des clubs par valeur
3. **Clubs** : fiche de chaque club (effectif, valeur par poste, contrats qui finissent, mercato)
4. **Joueurs** : tableau triable avec recherche, nuage âge/valeur, nationalités
5. **Mercato** : dépenses, ventes, solde par club, plus gros transferts
6. **Performance** : valeur de l'effectif comparée au classement, meilleurs buteurs
7. **À propos** : sources et méthode

Tous les filtres (saison, championnat, club, poste) sont reliés : un clic sur un graphique filtre tout le site.

## Mise en ligne sur GitHub (une seule fois)

1. Crée un dépôt public sur GitHub (bouton **New**), par exemple `datafoot`.
2. Envoie tous les fichiers (voir le guide dans la conversation).
3. **Settings → Pages → Source : GitHub Actions**.
4. **Actions → Mise à jour des données → Run workflow** pour lancer la première collecte (≈ 30 à 45 min).
5. Le site est en ligne sur `https://TON-PSEUDO.github.io/datafoot/`.

## Lancer le script sur ton ordinateur (si GitHub est bloqué)

```bash
pip install -r requirements.txt
python scraper/scrape.py                 # saison en cours + précédente, 5 championnats
python scraper/scrape.py --leagues FR1   # seulement la Ligue 1 (plus rapide)
python scraper/scrape.py --max-clubs 2   # test rapide
```

Puis envoie le dossier `data/` sur GitHub. Pour voir le site en local :
`python -m http.server` puis ouvre http://localhost:8000

## Limites

- Les valeurs marchandes sont des estimations de Transfermarkt, pas des prix officiels.
- Si Transfermarkt change la structure de ses pages, il faut adapter `scraper/scrape.py`.
- Le script attend quelques secondes entre chaque page pour ne pas surcharger le site.

Données : © Transfermarkt — utilisées dans un cadre scolaire, non commercial.
