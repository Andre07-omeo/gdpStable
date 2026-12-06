
import { withGdpAudit } from '@/lib/gdpAudit';
import { execute } from '@/lib/db';

import {
    requireNotificationUser,
    notificationId,
    notificationError
} from '@/lib/gdpNotificationSecurity';

type Context = {
    params: Promise<{ id: string }>
};

async function handlePATCH(
    request: Request,
    context: Context
) {

    try {

        const userId = await requireNotificationUser(request);

        const id = notificationId(
            (await context.params).id
        );

        const result = await execute(
            'UPDATE notifications ' +
            'SET est_lu = 1, lu_le = COALESCE(lu_le, NOW()) ' +
            'WHERE id_notification = ? AND id_utilisateur = ?',
            [id, userId]
        );

        if (!result.affectedRows) {

            return Response.json(
                { error: 'Notification introuvable' },
                { status: 404 }
            );
        }

        return Response.json({ success: true });

    } catch (error) {

        return notificationError(error);
    }
}

async function handleDELETE(
    request: Request,
    context: Context
) {

    try {

        const userId = await requireNotificationUser(request);

        const id = notificationId(
            (await context.params).id
        );

        const result = await execute(
            'DELETE FROM notifications ' +
            'WHERE id_notification = ? AND id_utilisateur = ?',
            [id, userId]
        );

        if (!result.affectedRows) {

            return Response.json(
                { error: 'Notification introuvable' },
                { status: 404 }
            );
        }

        return Response.json({ success: true });

    } catch (error) {

        return notificationError(error);
    }
}

export const PATCH = withGdpAudit(handlePATCH);
export const DELETE = withGdpAudit(handleDELETE);
