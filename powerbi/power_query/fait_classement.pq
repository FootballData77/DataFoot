// Table fait_classement — à coller dans Power Query : Accueil > Éditeur avancé
let
    // 1. Acquérir : le fichier CSV publié sur GitHub (mis à jour par le script Python)
    Source = Csv.Document(
        Web.Contents("https://raw.githubusercontent.com/FootballData77/DataFoot/main/powerbi/donnees/fait_classement.csv"),
        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    // 2. Préparer : la première ligne contient les noms de colonnes
    EnTetes = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    // 3. Typer les colonnes (culture en-US : le point est le séparateur décimal)
    Types = Table.TransformColumnTypes(EnTetes, {
        {"saison_id", Int64.Type},
        {"club_id", Int64.Type},
        {"code_championnat", type text},
        {"rang", Int64.Type},
        {"matchs", Int64.Type},
        {"victoires", Int64.Type},
        {"nuls", Int64.Type},
        {"defaites", Int64.Type},
        {"buts_pour", Int64.Type},
        {"buts_contre", Int64.Type},
        {"difference", Int64.Type},
        {"points", Int64.Type}
    }, "en-US")
in
    Types
