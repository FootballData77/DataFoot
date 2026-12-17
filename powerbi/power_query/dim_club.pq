// Table dim_club — à coller dans Power Query : Accueil > Éditeur avancé
let
    // 1. Acquérir : le fichier CSV publié sur GitHub (mis à jour par le script Python)
    Source = Csv.Document(
        Web.Contents("https://raw.githubusercontent.com/FootballData77/DataFoot/main/powerbi/donnees/dim_club.csv"),
        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    // 2. Préparer : la première ligne contient les noms de colonnes
    EnTetes = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    // 3. Typer les colonnes (culture en-US : le point est le séparateur décimal)
    Types = Table.TransformColumnTypes(EnTetes, {
        {"club_id", Int64.Type},
        {"club", type text},
        {"code_championnat", type text},
        {"championnat", type text},
        {"comptes_dncg_disponibles", type text},
        {"en_ligue1_saison_courante", type text}
    }, "en-US")
in
    Types
