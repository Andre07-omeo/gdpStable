
import { withGdpAudit } from '@/lib/gdpAudit';
import { execute } from '@/lib/db';

import {
    requireOwnNotifications,
    notificationError
} from '@/lib/gdpNotificationSecurity';

async function handlePATCH(request: Request) {

    try {

        const userId = await requireOwnNotifications(request);

        await execute(
            'UPDATE notifications ' +
            'SET est_lu = 1, lu_le = NOW() ' +
            'WHERE id_utilisateur = ? ' +
            'AND COALESCE(est_lu, 0) = 0',
            [userId]
        );

        return Response.json({ success: true });

    } catch (error) {

        return notificationError(error);
    }
}

export const PATCH = withGdpAudit(handlePATCH);
