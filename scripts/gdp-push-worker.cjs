require('dotenv').config({ quiet: true });

const mysql = require('mysql2/promise');
const webpush = require('web-push');

if (
    !process.env.VAPID_PUBLIC_KEY ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.VAPID_SUBJECT
) {
    throw new Error('Configuration VAPID manquante.');
}

webpush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
);

const pool = mysql.createPool({
    host: process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'gestion_panneaux_pro',
    connectionLimit: 3
});

let busy = false;

async function processNotifications() {

    if (busy) return;

    busy = true;

    let connection;

    try {

        connection = await pool.getConnection();

        const [lock] = await connection.query(
            "SELECT GET_LOCK('gdp_push_worker', 0) AS acquired"
        );

        if (Number(lock[0].acquired) !== 1) return;

        // Rattrapage des notifications non lues.
        // Une livraison unique par notification et appareil.

        await connection.execute(`
            INSERT IGNORE INTO push_deliveries
            (
                id_notification,
                id_subscription,
                statut
            )
            SELECT
                n.id_notification,
                s.id_subscription,
                'PENDING'
            FROM notifications n
            JOIN push_subscriptions s
                ON s.id_user = n.id_utilisateur
            JOIN user u
                ON u.id_user = s.id_user
            WHERE s.actif = 1
              AND u.actif = 1
              AND COALESCE(n.est_lu, 0) = 0
              AND n.type IN (
                  'reservation_created',
                  'reservation_modified',
                  'reservation_deleted',
                  'reservation_cancelled',
                  'reservation_extended',
                  'supervisor_action'
              )
        `);

        const [rows] = await connection.query(`
            SELECT
                d.id_delivery,
                d.id_notification,
                d.tentatives,
                s.id_subscription,
                s.endpoint,
                s.p256dh,
                s.auth,
                n.type
            FROM push_deliveries d
            JOIN push_subscriptions s
                ON s.id_subscription = d.id_subscription
            JOIN notifications n
                ON n.id_notification = d.id_notification
               AND n.id_utilisateur = s.id_user
            JOIN user u
                ON u.id_user = s.id_user
            WHERE d.statut IN ('PENDING', 'RETRY')
              AND d.tentatives < 8
              AND s.actif = 1
              AND u.actif = 1
              AND COALESCE(n.est_lu, 0) = 0
              AND (
                  d.prochaine_tentative IS NULL
                  OR d.prochaine_tentative <= NOW()
              )
            ORDER BY d.id_delivery ASC
            LIMIT 100
        `);

        const titles = {
            reservation_created: 'GDP - Nouvelle reservation',
            reservation_modified: 'GDP - Reservation modifiee',
            reservation_deleted: 'GDP - Reservation supprimee',
            reservation_cancelled: 'GDP - Reservation annulee',
            reservation_extended: 'GDP - Reservation prolongee',
            supervisor_action: 'GDP - Action du superviseur'
        };

        for (const row of rows) {

            const attempt = Number(row.tentatives) + 1;

            try {

                const url = new URL(row.endpoint);

                const allowed =
                    url.protocol === 'https:' &&
                    !url.username &&
                    !url.password &&
                    !url.port &&
                    (
                        url.hostname === 'fcm.googleapis.com' ||
                        url.hostname === 'updates.push.services.mozilla.com' ||
                        url.hostname === 'push.services.mozilla.com' ||
                        url.hostname === 'web.push.apple.com' ||
                        url.hostname.endsWith('.push.apple.com') ||
                        url.hostname.endsWith('.notify.windows.com')
                    );

                if (!allowed) {
                    await connection.execute(
                        "UPDATE push_deliveries SET statut = 'FAILED', erreur = 'Endpoint non autorise' WHERE id_delivery = ?",
                        [row.id_delivery]
                    );
                    continue;
                }

                const [current] = await connection.query(
                    `SELECT s.id_subscription
                     FROM push_subscriptions s
                     JOIN notifications n
                       ON n.id_utilisateur = s.id_user
                     JOIN user u
                       ON u.id_user = s.id_user
                     WHERE s.id_subscription = ?
                       AND n.id_notification = ?
                       AND s.actif = 1
                       AND u.actif = 1
                       AND s.endpoint = ?
                       AND s.p256dh = ?
                       AND s.auth = ?`,
                    [
                        row.id_subscription,
                        row.id_notification,
                        row.endpoint,
                        row.p256dh,
                        row.auth
                    ]
                );

                if (!current.length) continue;

                await webpush.sendNotification(
                    {
                        endpoint: row.endpoint,
                        keys: {
                            p256dh: row.p256dh,
                            auth: row.auth
                        }
                    },
                    JSON.stringify({
                        id: row.id_notification,
                        title: titles[row.type] || 'GDP - Notification',
                        body: 'Ouvrez GDP pour consulter les details.'
                    }),
                    {
                        TTL: 86400,
                        urgency: 'high',
                        timeout: 10000
                    }
                );

                await connection.execute(
                    `UPDATE push_deliveries
                     SET statut = 'SENT',
                         tentatives = ?,
                         date_envoi = NOW(),
                         derniere_tentative = NOW(),
                         erreur = NULL
                     WHERE id_delivery = ?`,
                    [attempt, row.id_delivery]
                );

                console.log(
                    '[ENVOYE] Notification ' + row.id_notification
                );

            } catch (error) {

                const status = Number(error.statusCode || 0);

                if (status === 404 || status === 410) {

                    await connection.execute(
                        'UPDATE push_subscriptions SET actif = 0 WHERE id_subscription = ? AND endpoint = ? AND p256dh = ? AND auth = ?',
                        [
                            row.id_subscription,
                            row.endpoint,
                            row.p256dh,
                            row.auth
                        ]
                    );

                    await connection.execute(
                        "UPDATE push_deliveries SET statut = 'EXPIRED', tentatives = ? WHERE id_delivery = ?",
                        [attempt, row.id_delivery]
                    );

                    continue;
                }

                const delay = Math.min(
                    3600,
                    15 * Math.pow(2, attempt)
                );

                await connection.execute(
                    `UPDATE push_deliveries
                     SET statut = ?,
                         tentatives = ?,
                         derniere_tentative = NOW(),
                         prochaine_tentative =
                             DATE_ADD(NOW(), INTERVAL ? SECOND),
                         erreur = ?
                     WHERE id_delivery = ?`,
                    [
                        attempt >= 8 ? 'FAILED' : 'RETRY',
                        attempt,
                        delay,
                        'Push HTTP ' + status,
                        row.id_delivery
                    ]
                );

                console.error(
                    '[PUSH ECHEC] HTTP ' + status
                );
            }
        }

    } catch (error) {

        console.error(
            '[WORKER] ' + (error.code || error.name)
        );

    } finally {

        if (connection) {

            try {
                await connection.query(
                    "SELECT RELEASE_LOCK('gdp_push_worker')"
                );
            } catch {}

            connection.release();
        }

        busy = false;
    }
}

console.log('====================================');
console.log('GDP - MOTEUR DE NOTIFICATIONS PUSH');
console.log('====================================');
console.log('Verification toutes les 3 secondes.');

processNotifications();

setInterval(processNotifications, 3000);