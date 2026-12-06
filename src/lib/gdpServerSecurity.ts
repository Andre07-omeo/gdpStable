
import 'server-only';

import jwt from 'jsonwebtoken';

import { cookies, headers } from 'next/headers';

import { parse } from 'cookie';

import { query } from '@/lib/db';

export type GdpServerActor = {

    id: number;

    email: string;

    profil: string;

    id_profil: number;
};

export class GdpAccessError extends Error {

    constructor(public status: number) {

        super(
            status === 401
                ? 'Non authentifie'
                : 'Acces interdit'
        );
    }
}

export async function getGdpServerActor(
    request?: Request
): Promise<GdpServerActor> {

    let token: string | undefined;

    if (request) {

        const values = parse(
            request.headers.get('cookie') || ''
        );

        token = values.auth_token ||

            request.headers.get('authorization')
                ?.match(/^Bearer\s+(.+)$/i)?.[1];

    } else {

        const cookieStore = await cookies();

        const headerStore = await headers();

        token = cookieStore
            .get('auth_token')?.value ||

            headerStore.get('authorization')
                ?.match(/^Bearer\s+(.+)$/i)?.[1];
    }

    const secret = process.env.JWT_SECRET;

    if (!token || !secret) {

        throw new GdpAccessError(401);
    }

    let payload: any;

    try {

        payload = jwt.verify(token, secret, {

            algorithms: ['HS256']
        });

    } catch {

        throw new GdpAccessError(401);
    }

    const id = Number(

        payload.id_user ??

        payload.userId ??

        payload.id
    );

    if (
        !Number.isSafeInteger(id) ||
        id <= 0
    ) {

        throw new GdpAccessError(401);
    }

    const rows = await query(
        `
        SELECT

            u.id_user,

            u.email,

            u.id_profil,

            u.actif,

            p.code AS profil

        FROM user u

        INNER JOIN profil p

            ON p.id_profil = u.id_profil

        WHERE u.id_user = ?

        LIMIT 1
        `,
        [id]
    ) as any[];

    const user = rows[0];

    if (
        !user ||
        Number(user.actif) !== 1
    ) {

        throw new GdpAccessError(403);
    }

    const profil = String(
        user.profil || ''
    ).trim().toUpperCase();

    if (!profil) {

        throw new GdpAccessError(403);
    }

    return {

        id,

        email: String(user.email || ''),

        profil,

        id_profil: Number(user.id_profil)
    };
}

export async function requireGdpServerRole(

    roles: readonly string[],

    request?: Request

): Promise<GdpServerActor> {

    const actor =
        await getGdpServerActor(request);

    if (!roles.includes(actor.profil)) {

        throw new GdpAccessError(403);
    }

    return actor;
}

export async function requireGdpUserAdministrator() {

    return requireGdpServerRole([
        'SUPER_ADMIN',
        'ADMIN_SYSTEM',
        'ADMIN'
    ]);
}

export async function checkGdpAdminAccess(
    request: Request
) {

    try {

        const actor = await requireGdpServerRole(

            [
                'SUPER_ADMIN',
                'ADMIN_SYSTEM'
            ],

            request
        );

        return {

            ok: true as const,

            status: 200,

            error: '',

            id: actor.id,

            email: actor.email,

            profil: actor.profil
        };

    } catch (error) {

        return {

            ok: false as const,

            status: error instanceof GdpAccessError
                ? error.status
                : 500,

            error:
                error instanceof GdpAccessError
                    ? error.message
                    : 'Erreur serveur',

            id: 0,

            email: '',

            profil: ''
        };
    }
}

export async function checkGdpUsersAccess(
    request: Request
) {

    try {

        const actor = await requireGdpServerRole(

            [
                'SUPER_ADMIN',
                'ADMIN_SYSTEM',
                'ADMIN'
            ],

            request
        );

        return {

            ok: true as const,

            status: 200,

            error: '',

            id: actor.id,

            email: actor.email,

            profil: actor.profil
        };

    } catch (error) {

        return {

            ok: false as const,

            status: error instanceof GdpAccessError
                ? error.status
                : 500,

            error:
                error instanceof GdpAccessError
                    ? error.message
                    : 'Erreur serveur',

            id: 0,

            email: '',

            profil: ''
        };
    }
}
