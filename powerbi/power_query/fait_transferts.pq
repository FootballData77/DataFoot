// Table fait_transferts — à coller dans Power Query : Accueil > Éditeur avancé
let
    // 1. Acquérir : le fichier CSV publié sur GitHub (mis à jour par le script Python)
    Source = Csv.Document(
        Web.Contents("https://raw.githubusercontent.com/FootballData77/DataFoot/main/powerbi/donnees/fait_transferts.csv"),
        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]
    ),
    // 2. Préparer : la première ligne contient les noms de colonnes
    EnTetes = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    // 3. Typer les colonnes (culture en-US : le point est le séparateur décimal)
    Types = Table.TransformColumnTypes(EnTetes, {
        {"saison_id", Int64.Type},
        {"club_id", Int64.Type},
        {"code_championnat", type text},
        {"sens", type text},
        {"joueur_id", Int64.Type},
        {"joueur", type text},
        {"age", Int64.Type},
        {"poste", type text},
        {"autre_club", type text},
        {"type_operation", type text},
        {"montant_eur", type number},
        {"valeur_marchande_eur", type number},
        {"montant_texte", type text}
    }, "en-US")
in
    Types
