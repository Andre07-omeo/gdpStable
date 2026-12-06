

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { query } from '@/lib/db';
import { withGdpAudit } from '@/lib/gdpAudit';

export const dynamic = 'force-dynamic';

// GDP_NOTIFICATION_PERSONAL_READ_V1

async function markAllPersonal(request: NextRequest) {

    const token =
        request.cookies.get('auth_token')?.value;

    if (!token) {

        return NextResponse.json(
            {
                success: false,
                error: 'Non authentifie'
            },
            { status: 401 }
        );
    }

    let decoded: any;

    try {

        decoded = jwt.verify(
            token,
            process.env.JWT_SECRET!,
            { algorithms: ['HS256'] }
        );

    } catch {

        return NextResponse.json(
            {
                success: false,
                error: 'Session invalide'
            },
            { status: 401 }
        );
    }

    const userId = Number(
        decoded.id_user ??
        decoded.userId ??
        decoded.id
    );

    if (
        !Number.isSafeInteger(userId) ||
        userId <= 0
    ) {

        return NextResponse.json(
            {
                success: false,
                error: 'Utilisateur invalide'
            },
            { status: 401 }
        );
    }

    try {

        const users = await query(
            'SELECT id_user FROM user WHERE id_user = ? AND actif = 1 LIMIT 1',
            [userId]
        );

        if (!(users as any[]).length) {

            return NextResponse.json(
                {
                    success: false,
                    error: 'Compte inactif'
                },
                { status: 403 }
            );
        }

        await query(
            'UPDATE notifications ' +
            'SET est_lu = 1, lu_le = NOW() ' +
            'WHERE id_utilisateur = ? ' +
            'AND est_lu = 0',
            [userId]
        );

        return NextResponse.json({
            success: true,
            message: 'Vos notifications ont ete marquees comme lues.'
        });

    } catch (error) {

        console.error(
            '[GDP MARK ALL]',
            error
        );

        return NextResponse.json(
            {
                success: false,
                error: 'Erreur serveur'
            },
            { status: 500 }
        );
    }
}

export const PATCH = withGdpAudit(markAllPersonal);

