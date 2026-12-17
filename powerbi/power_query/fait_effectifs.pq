// Table fait_effectifs — à coller dans Power Query : Accueil > Éditeur avancé
let
    // 1. Acquérir : le fichier CSV publié sur GitHub (mis à jour par le script Python)
    Source = Csv.Document(
        Web.Contents("https://raw.githubusercontent.com/FootballData77/DataFoot/main/powerbi/donnees/fait_effectifs.csv"),
        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    // 2. Préparer : la première ligne contient les noms de colonnes
    EnTetes = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    // 3. Typer les colonnes (culture en-US : le point est le séparateur décimal)
    Types = Table.TransformColumnTypes(EnTetes, {
        {"saison_id", Int64.Type},
        {"joueur_id", Int64.Type},
        {"joueur", type text},
        {"club_id", Int64.Type},
        {"code_championnat", type text},
        {"poste", type text},
        {"groupe_poste", type text},
        {"age", Int64.Type},
        {"nationalite", type text},
        {"est_etranger", Int64.Type},
        {"taille_m", type number},
        {"pied", type text},
        {"date_arrivee", type date},
        {"fin_contrat", type date},
        {"annee_fin_contrat", Int64.Type},
        {"valeur_marchande_eur", type number},
        {"valeur_saison_precedente_eur", type number}
    }, "en-US")
in
    Types
