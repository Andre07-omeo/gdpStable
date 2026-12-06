
import { withGdpAudit } from '@/lib/gdpAudit';
import { query } from '@/lib/db';

import {
    requireOwnNotifications,
    requireNotificationUser,
    notificationError,
    formatNotification
} from '@/lib/gdpNotificationSecurity';

export const dynamic = 'force-dynamic';

async function handleGET(request: Request) {

    try {

        const userId = await requireOwnNotifications(request);

        const params = new URL(request.url).searchParams;

        const requestedLimit = Number(
            params.get('limit') || 50
        );

        const limit = Number.isSafeInteger(requestedLimit)
            ? Math.max(1, Math.min(requestedLimit, 100))
            : 50;

        const onlyUnread = params.get('unread') === 'true';

        const rows = await query(
            'SELECT id_notification, type, titre, message, ' +
            'lien, est_lu, metadata, cree_le ' +
            'FROM notifications ' +
            'WHERE id_utilisateur = ? ' +
            (onlyUnread ? 'AND COALESCE(est_lu, 0) = 0 ' : '') +
            'ORDER BY cree_le DESC, id_notification DESC LIMIT ?',
            [userId, limit]
        );

        return Response.json(
            rows.map(formatNotification),
            {
                headers: {
                    'Cache-Control': 'private, no-store'
                }
            }
        );

    } catch (error) {

        return notificationError(error);
    }
}

async function handlePOST(request: Request) {

    try {

        await requireNotificationUser(request);

        // Les notifications sont produites par
        // les modules metier du serveur.

        return Response.json(
            { error: 'Creation reservee au serveur' },
            { status: 403 }
        );

    } catch (error) {

        return notificationError(error);
    }
}

export const GET = withGdpAudit(handleGET);
export const POST = withGdpAudit(handlePOST);
