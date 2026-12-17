// Table fait_comptes_dncg — à coller dans Power Query : Accueil > Éditeur avancé
let
    // 1. Acquérir : le fichier CSV publié sur GitHub (mis à jour par le script Python)
    Source = Csv.Document(
        Web.Contents("https://raw.githubusercontent.com/FootballData77/DataFoot/main/powerbi/donnees/fait_comptes_dncg.csv"),
        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    // 2. Préparer : la première ligne contient les noms de colonnes
    EnTetes = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    // 3. Typer les colonnes (culture en-US : le point est le séparateur décimal)
    Types = Table.TransformColumnTypes(EnTetes, {
        {"club_id", Int64.Type},
        {"club_dncg", type text},
        {"exercice", type text},
        {"recettes_hors_mutations_eur", type number},
        {"masse_salariale_eur", type number},
        {"plus_values_cessions_eur", type number},
        {"resultat_net_eur", type number},
        {"situation_nette_eur", type number}
    }, "en-US")
in
    Types
