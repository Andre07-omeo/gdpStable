import { getReservationMediaStorage } from './mediaStorage';

import { query } from '@/lib/db';

type Row = Record<string, any>;

async function rows(sql: string, params: any[] = []) {

    return await query(sql, params) as Row[];
}

async function first(sql: string, params: any[] = []) {

    const result = await rows(sql, params);

    return result[0];
}

export async function getDetailedAdminStats(
    from: string,
    to: string
) {

    const warnings: string[] = [];

    const schema = await rows(
        "SELECT TABLE_NAME AS t, COLUMN_NAME AS c " +
        "FROM INFORMATION_SCHEMA.COLUMNS " +
        "WHERE TABLE_SCHEMA = DATABASE()"
    );

    const has = (table: string, column: string) =>
        schema.some(row =>
            String(row.t).toLowerCase() === table.toLowerCase() &&
            String(row.c).toLowerCase() === column.toLowerCase()
        );

    const period =
        "date_creation >= ? AND date_creation < DATE_ADD(?, INTERVAL 1 DAY)";

    const params = [from, to];

    // ======================================
    // INDICATEURS GENERAUX
    // ======================================

    const totals = await first(
        "SELECT " +
        "(SELECT COUNT(*) FROM panneau) AS panneaux, " +
        "(SELECT COUNT(*) FROM face) AS faces, " +
        "(SELECT COUNT(*) FROM reservation) AS reservations, " +
        "(SELECT COUNT(*) FROM user) AS utilisateurs, " +
        "(SELECT COUNT(*) FROM client) AS clients, " +
        "(SELECT COUNT(*) FROM commune) AS communes, " +
        "(SELECT COUNT(*) FROM user WHERE actif=1) AS actifs, " +
        "(SELECT COUNT(*) FROM user WHERE actif=0) AS desactives, " +
        "(SELECT COUNT(*) FROM reservation WHERE " + period + ") AS reservationsPeriode, " +
        "(SELECT COUNT(*) FROM client WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)) AS nouveauxClients",
        [...params, ...params]
    );

    // ======================================
    // EXPLOITATION
    // ======================================

    const panneauStates = await rows(
        "SELECT COALESCE(NULLIF(TRIM(etat),''),'Non renseigne') AS label, " +
        "COUNT(*) AS value FROM panneau GROUP BY etat ORDER BY value DESC"
    );

    const faceStates = await first(
        "SELECT COUNT(*) AS total, " +
        "COALESCE(SUM(est_active=1 AND COALESCE(a_probleme,0)=0),0) AS operationnelles, " +
        "COALESCE(SUM(est_active=0),0) AS inactives, " +
        "COALESCE(SUM(COALESCE(a_probleme,0)=1),0) AS problemes " +
        "FROM face"
    );

    const reservationStates = await rows(
        "SELECT COALESCE(statut,'Non renseigne') AS label, COUNT(*) AS value " +
        "FROM reservation WHERE " + period +
        " GROUP BY statut ORDER BY value DESC",
        params
    );

    const diffusionStates = await rows(
        "SELECT COALESCE(statut_diffusion,'Non renseigne') AS label, " +
        "COUNT(*) AS value FROM ligne_reservation " +
        "GROUP BY statut_diffusion ORDER BY value DESC"
    );

    // ======================================
    // AFFICHAGES ET MEDIAS
    // ======================================

    const photoColumn =
        has('reservation','photoCampagneUrl');

    const videoColumn =
        has('reservation','videoCampagneUrl');

    const media = await first(
        "SELECT COUNT(*) AS total, " +

        (photoColumn
            ? "COALESCE(SUM(NULLIF(TRIM(photoCampagneUrl),'') IS NOT NULL),0)"
            : "NULL") + " AS avecPhoto, " +

        (photoColumn
            ? "COALESCE(SUM(NULLIF(TRIM(photoCampagneUrl),'') IS NULL),0)"
            : "NULL") + " AS sansPhoto, " +

        (videoColumn
            ? "COALESCE(SUM(NULLIF(TRIM(videoCampagneUrl),'') IS NOT NULL),0)"
            : "NULL") + " AS avecVideo " +

        "FROM reservation WHERE " + period,
        params
    );

    // ======================================
    // GEOGRAPHIE
    // ======================================

    const communes = await rows(
        "SELECT COALESCE(NULLIF(TRIM(commune),''),'Non renseignee') AS label, " +
        "COUNT(*) AS value FROM panneau GROUP BY label ORDER BY value DESC"
    );

    // GDP_ADMIN_STATS_SIMPLIFIED_V4

    const findColumn = (
        table: string,
        names: string[]
    ): string | undefined => {

        for (const name of names) {

            const found = schema.find(row =>

                String(row.t).toLowerCase()
                    === table.toLowerCase() &&

                String(row.c).toLowerCase()
                    === name.toLowerCase()
            );

            if (found) return String(found.c);
        }

        return undefined;
    };

    const qi = (name: string) => {

        const tick = String.fromCharCode(96);

        return tick +
            name.split(tick).join(tick+tick) +
            tick;
    };

    const tronconColumn = findColumn(
        'panneau',
        [
            'troncon',
            'tronçon',
            'nom_troncon',
            'libelle_troncon',
            'troncon_adresse'
        ]
    );

    const addressColumn = findColumn(
        'panneau',
        [
            'adresse',
            'adresse_panneau',
            'adresse_complete'
        ]
    );

    const foreignColumn = findColumn(
        'panneau',
        [
            'id_troncon',
            'troncon_id'
        ]
    );

    const tronconId = findColumn(
        'troncon',
        [
            'id_troncon',
            'id'
        ]
    );

    const tronconName = findColumn(
        'troncon',
        [
            'nom',
            'libelle',
            'nom_troncon',
            'designation',
            'adresse'
        ]
    );

    let tronconSource = 'indisponible';

    let troncons: Row[] = [];

    if (tronconColumn) {

        const field =
            'p.' + qi(tronconColumn);

        troncons = await rows(

            "SELECT COALESCE(NULLIF(TRIM(" +

            field +

            "),''),'Non renseigné') AS label, " +

            "COUNT(*) AS value " +

            "FROM panneau p " +

            "GROUP BY label " +

            "ORDER BY value DESC, label ASC"
        );

        tronconSource = 'troncon';

    } else if (
        foreignColumn &&
        tronconId &&
        tronconName
    ) {

        troncons = await rows(

            "SELECT COALESCE(NULLIF(TRIM(t." +

            qi(tronconName) +

            "),''),'Non renseigné') AS label, " +

            "COUNT(*) AS value FROM panneau p " +

            "LEFT JOIN troncon t ON p." +

            qi(foreignColumn) +

            "=t." +

            qi(tronconId) +

            " GROUP BY label " +

            "ORDER BY value DESC, label ASC"
        );

        tronconSource = 'troncon';

    } else if (addressColumn) {

        const field =
            'p.' + qi(addressColumn);

        troncons = await rows(

            "SELECT COALESCE(NULLIF(TRIM(" +

            field +

            "),''),'Non renseigné') AS label, " +

            "COUNT(*) AS value " +

            "FROM panneau p " +

            "GROUP BY label " +

            "ORDER BY value DESC, label ASC"
        );

        tronconSource = 'adresse';

    } else {

        warnings.push(
            'Aucun champ troncon ou adresse reconnu.'
        );
    }



    const villes = await rows(
        "SELECT COALESCE(NULLIF(TRIM(ville),''),'Non renseignee') AS label, " +
        "COUNT(*) AS value FROM panneau GROUP BY label ORDER BY value DESC"
    );

    // ======================================
    // UTILISATEURS
    // ======================================

    const profils = await rows(
        "SELECT COALESCE(p.libelle,p.code,'Sans profil') AS label, " +
        "COUNT(*) AS value FROM user u " +
        "LEFT JOIN profil p ON p.id_profil=u.id_profil " +
        "GROUP BY p.id_profil,p.libelle,p.code ORDER BY value DESC"
    );

    const connexions = await first(
        "SELECT " +
        "COALESCE(SUM(derniere_connexion >= DATE_SUB(NOW(), INTERVAL 24 HOUR)),0) AS recentes24h, " +
        "COALESCE(SUM(derniere_connexion >= DATE_SUB(NOW(), INTERVAL 7 DAY)),0) AS recentes7j, " +
        "COALESCE(SUM(derniere_connexion IS NULL),0) AS jamais " +
        "FROM user"
    );

    // ======================================
    // COMMERCIAUX ET CLIENTS
    // ======================================

    

    // GDP_ADMIN_COMMERCIAL_PERFORMANCE_V6

    const commercialColumn = (
        table:string,
        names:string[]
    ):string|undefined => {

        for (const name of names) {

            const column = schema.find(row =>

                String(row.t).toLowerCase()
                    === table.toLowerCase() &&

                String(row.c).toLowerCase()
                    === name.toLowerCase()
            );

            if (column) {

                return String(column.c);
            }
        }

        return undefined;
    };

    const commercialIdentifier = (name:string) => {

        const tick = String.fromCharCode(96);

        return tick +
            name.split(tick).join(tick+tick) +
            tick;
    };

    // Identifier le responsable du portefeuille client.

    const clientOwnerColumn = commercialColumn(

        'client',

        [
            'id_commercial',
            'commercial_id',
            'id_user_commercial',
            'id_commercial_responsable',
            'commercial_responsable_id'
        ]
    );

    // Identifier le champ de validation commerciale.

    const validationColumn = commercialColumn(

        'reservation',

        [
            'validation_chef_commercial'
        ]
    );

    const statusColumn = commercialColumn(

        'reservation',

        ['statut']
    );

    const validationCondition = validationColumn

        ? "UPPER(TRIM(CAST(r." +
            commercialIdentifier(validationColumn) +
            " AS CHAR))) IN " +
            "('1','TRUE','VALIDE','VALIDEE','VALIDÉ','VALIDÉE','APPROUVE','APPROUVÉ','APPROUVEE','APPROUVÉE')"

        : statusColumn

            ? "UPPER(TRIM(r." +
                commercialIdentifier(statusColumn) +
                ")) IN ('ACTIVE','VALIDE','VALIDEE','VALIDÉE','VALIDÉ')"

            : null;

    

    const reservationJoin = validationCondition

        ? " LEFT JOIN (" +

            "SELECT r.id_commercial, " +

            "COUNT(DISTINCT r.id_reservation) AS validated " +

            "FROM reservation r WHERE " +

            validationCondition +

            " GROUP BY r.id_commercial" +

            ") rv ON rv.id_commercial=u.id_user "

        : "";

    const clientJoin = clientOwnerColumn

        ? " LEFT JOIN (" +

            "SELECT " +

            commercialIdentifier(clientOwnerColumn) +

            " AS owner_id, " +

            "COUNT(DISTINCT id_client) AS clients " +

            "FROM client GROUP BY " +

            commercialIdentifier(clientOwnerColumn) +

            ") cl ON cl.owner_id=u.id_user "

        : "";

    const reservationCount = validationCondition

        ? "COALESCE(rv.validated,0)"

        : "NULL";

    const clientCount = clientOwnerColumn

        ? "COALESCE(cl.clients,0)"

        : "NULL";

    

    // GDP_COMMERCIAL_REAL_MEDIA_V8

    const commercialHasPhoto =
        has('reservation','photoCampagneUrl');

    const commercialHasVideo =
        has('reservation','videoCampagneUrl');

    const commercialPhotoCondition =
        commercialHasPhoto

            ? "NULLIF(TRIM(r.photoCampagneUrl),'') IS NOT NULL"

            : "0=1";

    const commercialVideoCondition =
        commercialHasVideo

            ? "NULLIF(TRIM(r.videoCampagneUrl),'') IS NOT NULL"

            : "0=1";

    const commerciaux = await rows(

        "SELECT " +

        "u.id_user AS id, " +

        "TRIM(CONCAT_WS(' ',u.prenom,u.nom)) AS label, " +

        "u.actif AS actif, " +

        "COUNT(DISTINCT r.id_reservation) AS reservations, " +

        (
            commercialHasPhoto

                ? "COUNT(DISTINCT CASE WHEN " +

                  commercialPhotoCondition +

                  " THEN r.id_reservation END)"

                : "NULL"
        ) +

        " AS photos, " +

        (
            commercialHasVideo

                ? "COUNT(DISTINCT CASE WHEN " +

                  commercialVideoCondition +

                  " THEN r.id_reservation END)"

                : "NULL"
        ) +

        " AS videos, " +

        (
            commercialHasPhoto &&
            commercialHasVideo

                ? "COUNT(DISTINCT CASE WHEN (" +

                  commercialPhotoCondition +

                  " OR " +

                  commercialVideoCondition +

                  ") THEN r.id_reservation END)"

                : "NULL"
        ) +

        " AS value, " +

        "COUNT(DISTINCT r.id_client) AS clients, " +

        "COUNT(DISTINCT CASE WHEN (" +

        commercialPhotoCondition +

        " OR " +

        commercialVideoCondition +

        ") THEN r.id_client END) AS clientsAvecMedia " +

        "FROM user u " +

        "INNER JOIN profil p " +

        "ON p.id_profil=u.id_profil " +

        "LEFT JOIN reservation r " +

        "ON r.id_commercial=u.id_user " +

        "WHERE (" +

        "UPPER(TRIM(p.code))='COMMERCIAL' " +

        "OR UPPER(TRIM(p.libelle))='COMMERCIAL'" +

        ") " +

        "GROUP BY u.id_user,u.prenom,u.nom,u.actif " +

        "ORDER BY value DESC, clients DESC, label ASC"
    );



    



    const clients = await rows(
        "SELECT c.raison_sociale AS label, COUNT(*) AS value " +
        "FROM reservation r INNER JOIN client c " +
        "ON c.id_client=r.id_client " +
        "WHERE r.date_creation >= ? " +
        "AND r.date_creation < DATE_ADD(?, INTERVAL 1 DAY) " +
        "GROUP BY c.id_client,c.raison_sociale " +
        "ORDER BY value DESC LIMIT 15",
        params
    );

    const evolution = await rows(
        "SELECT DATE_FORMAT(date_creation,'%Y-%m') AS label, " +
        "COUNT(*) AS value FROM reservation WHERE " + period +
        " GROUP BY label ORDER BY label",
        params
    );

    // ======================================
    // PERIODE PRECEDENTE
    // ======================================

    const comparison = await first(
        "SELECT COUNT(*) AS reservations " +
        "FROM reservation WHERE date_creation >= " +
        "DATE_SUB(?,INTERVAL (DATEDIFF(?,?)+1) DAY) " +
        "AND date_creation < ?",
        [from,to,from,from]
    );

    // ======================================
    // ALERTES OPERATIONNELLES
    // ======================================

    const alerts = await first(
        "SELECT " +

        "(SELECT COUNT(*) FROM panneau WHERE " +
        "latitude IS NULL OR longitude IS NULL OR " +
        "(latitude=0 AND longitude=0) OR " +
        "ABS(latitude)>90 OR ABS(longitude)>180) AS sansGps, " +

        "(SELECT COUNT(*) FROM panneau WHERE " +
        "NULLIF(TRIM(raison_probleme),'') IS NOT NULL) AS panneauxProblemes, " +

        "(SELECT COUNT(*) FROM face WHERE a_probleme=1) AS facesProblemes, " +

        "(SELECT COUNT(*) FROM reservation WHERE " +
        "date_fin_campagne >= CURDATE() AND " +
        "date_fin_campagne < DATE_ADD(CURDATE(),INTERVAL 8 DAY)) AS finsCampagnes7j"
    );

    // ======================================
    // FINANCES PAR DEVISE
    // ======================================

    let finances: Row[] = [];
    let paiements: Row[] = [];
    let soldes: Row[] = [];
    let facturesNonSoldees: number | null = null;

    try {

        if (
            has('facture','total_ttc_usd') &&
            has('facture','total_ttc_cdf') &&
            has('facture','type_document')
        ) {

            finances = await rows(
                "SELECT 'USD' AS devise, " +
                "COUNT(CASE WHEN total_ttc_usd>0 THEN 1 END) AS factures, " +
                "COALESCE(SUM(total_ttc_usd),0) AS facture " +
                "FROM facture WHERE UPPER(type_document)='FACTURE' " +
                "AND LOWER(statut) NOT IN ('annule','annulee','brouillon') " +
                "AND date_creation >= ? AND date_creation < DATE_ADD(?, INTERVAL 1 DAY) " +

                "UNION ALL " +

                "SELECT 'CDF', " +
                "COUNT(CASE WHEN total_ttc_cdf>0 THEN 1 END), " +
                "COALESCE(SUM(total_ttc_cdf),0) " +
                "FROM facture WHERE UPPER(type_document)='FACTURE' " +
                "AND LOWER(statut) NOT IN ('annule','annulee','brouillon') " +
                "AND date_creation >= ? AND date_creation < DATE_ADD(?, INTERVAL 1 DAY)",
                [...params,...params]
            );

        } else {

            warnings.push(
                'Totaux financiers par devise non disponibles dans le schema actuel.'
            );
        }

        if (
            has('facture_tranche','devise') &&
            has('facture_tranche','date_paiement') &&
            has('facture_tranche','montant')
        ) {

            paiements = await rows(
                "SELECT UPPER(t.devise) AS devise, " +
                "COALESCE(SUM(t.montant),0) AS encaisse " +
                "FROM facture_tranche t " +
                "INNER JOIN facture f ON f.id_facture=t.id_facture " +
                "WHERE LOWER(t.statut)='paye' " +
                "AND UPPER(f.type_document)='FACTURE' " +
                "AND LOWER(f.statut) NOT IN ('annule','annulee','brouillon') " +
                "AND t.date_paiement >= ? " +
                "AND t.date_paiement < DATE_ADD(?,INTERVAL 1 DAY) " +
                "GROUP BY UPPER(t.devise)",
                params
            );

            if (finances.length) {

                const ledger = await rows(
                    "SELECT f.id_facture, f.total_ttc_usd, f.total_ttc_cdf, " +
                    "COALESCE(SUM(CASE WHEN UPPER(t.devise)='USD' THEN t.montant ELSE 0 END),0) AS paid_usd, " +
                    "COALESCE(SUM(CASE WHEN UPPER(t.devise)='CDF' THEN t.montant ELSE 0 END),0) AS paid_cdf " +
                    "FROM facture f LEFT JOIN facture_tranche t " +
                    "ON t.id_facture=f.id_facture AND LOWER(t.statut)='paye' " +
                    "WHERE UPPER(f.type_document)='FACTURE' " +
                    "AND LOWER(f.statut) NOT IN ('annule','annulee','brouillon') " +
                    "GROUP BY f.id_facture,f.total_ttc_usd,f.total_ttc_cdf"
                );

                const usd = ledger.reduce(
                    (s,r) => s + Math.max(
                        0,Number(r.total_ttc_usd)-Number(r.paid_usd)
                    ),0
                );

                const cdf = ledger.reduce(
                    (s,r) => s + Math.max(
                        0,Number(r.total_ttc_cdf)-Number(r.paid_cdf)
                    ),0
                );

                soldes = [
                    { devise:'USD', restant:usd },
                    { devise:'CDF', restant:cdf }
                ];

                facturesNonSoldees = ledger.filter(r =>
                    Number(r.total_ttc_usd)>Number(r.paid_usd) ||
                    Number(r.total_ttc_cdf)>Number(r.paid_cdf)
                ).length;
            }

        } else {

            void 0;
        }

    } catch(error) {

        console.error('[GDP STATS FINANCES]',error);

        warnings.push(
            'Certaines statistiques financieres sont indisponibles.'
        );
    }

    // ======================================
    // ACTIVITES RECENTES
    // ======================================

    

    

    // GDP_ADMIN_RESERVATIONS_SCROLL_V85

    const gdpFindReservationDate = (
        candidates:string[]
    ):string|undefined => {

        for (const candidate of candidates) {

            const found = schema.find(row =>

                String(row.t).toLowerCase()
                    === 'reservation' &&

                String(row.c).toLowerCase()
                    === candidate.toLowerCase()
            );

            if (found) return String(found.c);
        }

        return undefined;
    };

    const gdpStartColumn =
        gdpFindReservationDate([

            'date_debut_campagne',
            'dateDebut',
            'date_debut',
            'date_debut_reservation',
            'dateDebutCampagne',
            'start_date'
        ]);

    const gdpEndColumn =
        gdpFindReservationDate([

            'date_fin_campagne',
            'dateFin',
            'date_fin',
            'date_fin_reservation',
            'dateFinCampagne',
            'end_date'
        ]);

    const gdpDateExpression = (
        column:string|undefined
    ) => {

        if (!column) return "NULL";

        const tick = String.fromCharCode(96);

        return "DATE_FORMAT(r." +

            tick +

            column.split(tick).join(tick+tick) +

            tick +

            ",'%Y-%m-%d')";
    };

    if (!gdpStartColumn || !gdpEndColumn) {

        warnings.push(
            'Certaines dates de campagne sont indisponibles.'
        );
    }

    const activities = await rows(

        "SELECT " +

        "r.id_reservation AS id, " +

        "COALESCE(NULLIF(TRIM(c.raison_sociale),'')," +

        "'Client non renseigné') AS client, " +

        "COALESCE(NULLIF(TRIM(CONCAT_WS(' ',u.prenom,u.nom)),'')," +

        "'Non renseigné') AS utilisateur, " +

        "DATE_FORMAT(r.date_creation,'%Y-%m-%d') AS date, " +

        gdpDateExpression(gdpStartColumn) +

        " AS dateDebut, " +

        gdpDateExpression(gdpEndColumn) +

        " AS dateFin " +

        "FROM reservation r " +

        "LEFT JOIN user u " +

        "ON u.id_user=r.id_commercial " +

        "LEFT JOIN client c " +

        "ON c.id_client=r.id_client " +

        "ORDER BY r.date_creation DESC, " +

        "r.id_reservation DESC"
    );





    

    // GDP_ADMIN_MEDIA_STORAGE_V5

    let mediaStorage = null;

    try {

        mediaStorage =
            await getReservationMediaStorage();

    } catch(error) {

        console.error(
            '[GDP MEDIA STORAGE]',
            error
        );

        warnings.push(
            'Stockage des medias indisponible.'
        );
    }

    return {
 mediaStorage,

 troncons,
 tronconSource,


        generatedAt: new Date().toISOString(),

        from,
        to,
        totals,
        panneauStates,
        faceStates,
        reservationStates,
        diffusionStates,
        media,
        communes,
        villes,
        profils,
        connexions,
        commerciaux,
        clients,
        evolution,
        comparison,
        alerts,
        finances,
        paiements,
        soldes,
        facturesNonSoldees,
        activities,
        warnings

    };
}
