
import { withGdpAudit } from '@/lib/gdpAudit';
import { query } from '@/lib/db';

import {
    requireOwnNotifications,
    notificationError
} from '@/lib/gdpNotificationSecurity';

export const dynamic = 'force-dynamic';

async function handleGET(request: Request) {

    try {

        const userId = await requireOwnNotifications(request);

        const rows = await query(
            'SELECT COUNT(*) AS count FROM notifications ' +
            'WHERE id_utilisateur = ? ' +
            'AND COALESCE(est_lu, 0) = 0',
            [userId]
        );

        return Response.json(
            { unreadCount: Number(rows[0]?.count || 0) },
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

export const GET = withGdpAudit(handleGET);
