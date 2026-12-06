
import 'server-only';
import jwt from 'jsonwebtoken';
import { parse } from 'cookie';
import { createHash } from 'crypto';
import { query, execute } from '@/lib/db';

export class NotificationAccessError extends Error {

    constructor(public status: number) {

        super(
            status === 401
                ? 'Non authentifie'
                : status === 403
                    ? 'Acces interdit'
                    : 'Requete invalide'
        );
    }
}

export function getSessionToken(request: Request) {

    const cookies = parse(
        request.headers.get('cookie') || ''
    );

    return cookies.auth_token ||
        request.headers.get('authorization')
            ?.match(/^Bearer\s+(.+)$/i)?.[1] ||
        null;
}

export async function requireNotificationUser(
    request: Request
): Promise<number> {

    const token = getSessionToken(request);
    const secret = process.env.JWT_SECRET;

    if (!token || !secret) {

        throw new NotificationAccessError(401);
    }

    let decoded: any;

    try {

        decoded = jwt.verify(token, secret, {
            algorithms: ['HS256']
        });

    } catch {

        throw new NotificationAccessError(401);
    }

    const id = Number(
        decoded.id_user ??
        decoded.userId ??
        decoded.id
    );

    if (!Number.isSafeInteger(id) || id <= 0) {

        throw new NotificationAccessError(401);
    }

    const rows = await query(
        'SELECT id_user FROM user WHERE id_user = ? AND actif = 1',
        [id]
    );

    if (!rows.length) {

        throw new NotificationAccessError(401);
    }

    return id;
}

export async function requireOwnNotifications(
    request: Request
): Promise<number> {

    const id = await requireNotificationUser(request);

    const requestedId =
        new URL(request.url).searchParams.get('userId');

    if (
        requestedId !== null &&
        Number(requestedId) !== id
    ) {

        throw new NotificationAccessError(403);
    }

    return id;
}

export function notificationId(value: unknown): number {

    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {

        throw new NotificationAccessError(400);
    }

    return id;
}

export function notificationError(error: unknown) {

    if (error instanceof NotificationAccessError) {

        return Response.json(
            { error: error.message },
            { status: error.status }
        );
    }

    console.error('[GDP] Operation notification impossible');

    return Response.json(
        { error: 'Erreur serveur' },
        { status: 500 }
    );
}

export async function revokePushSession(token: string) {

    const sessionHash = createHash('sha256')
        .update(token)
        .digest('hex');

    await execute(
        'UPDATE push_subscriptions SET actif = 0 WHERE session_hash = ?',
        [sessionHash]
    );
}

export function formatNotification(n: any) {

    let legacy: any = {};
    let metadata: any = {};

    try {

        const parsed = JSON.parse(n.message || '');

        if (parsed && typeof parsed === 'object') {
            legacy = parsed;
        }

    } catch {}

    try {

        metadata = typeof n.metadata === 'string'
            ? JSON.parse(n.metadata)
            : n.metadata || {};

    } catch {}

    return {
        id: String(n.id_notification),
        type: n.type,
        title: n.titre || legacy.title || 'Notification',
        message: legacy.message || n.message,
        lien: typeof n.lien === 'string' &&
              n.lien.startsWith('/') &&
              !n.lien.startsWith('//') &&
              !n.lien.includes(String.fromCharCode(92))
            ? n.lien
            : null,
        isRead: Number(n.est_lu) === 1,
        createdAt: n.cree_le,
        metadata: Object.keys(metadata || {}).length
            ? metadata
            : legacy.metadata || {}
    };
}
