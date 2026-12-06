import { getDetailedAdminStats } from './detailedStats';
import { withGdpAudit } from "@/lib/gdpAudit";
﻿// src/app/api/admin/stats/route.ts
import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

const ALLOWED_PROFILES = ['SUPER_ADMIN', 'ADMIN'];

 async function gdpAuditInternal_GET(request: NextRequest) {
  try {
    const token = request.cookies.get('auth_token')?.value;
    if (!token) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
      return NextResponse.json({ error: 'Config serveur' }, { status: 500 });
    }

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return NextResponse.json({ error: 'Token invalide' }, { status: 401 });
    }

    const profil = String(decoded.profil || '').toUpperCase();
    if (!ALLOWED_PROFILES.includes(profil)) {
      return NextResponse.json({ error: 'Accès refusé' }, { status: 403 });
    }

    // GDP_ADMIN_DETAILED_STATS_V2

    if (request.nextUrl.searchParams.get('mode') === 'detailed') {

        const now = new Date();

        const defaultEnd =
            now.toISOString().slice(0,10);

        const defaultStart =
            defaultEnd.slice(0,4) + '-01-01';

        const from =
            request.nextUrl.searchParams.get('from') || defaultStart;

        const to =
            request.nextUrl.searchParams.get('to') || defaultEnd;

        const validDate = (value: string): boolean => {

    // GDP_ADMIN_DATE_VALIDATION_FIXED

    if (
        typeof value !== 'string' ||
        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)
    ) {

        return false;
    }

    const date = new Date(value + 'T00:00:00Z');

    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0,10) === value
    );
};

        if (
            !validDate(from) ||
            !validDate(to) ||
            from > to ||
            new Date(to).getTime() -
            new Date(from).getTime() > 366 * 5 * 86400000
        ) {

            return NextResponse.json(
                { error: 'Periode invalide' },
                { status: 400 }
            );
        }

        const detailed = await getDetailedAdminStats(
            from,
            to
        );

        return NextResponse.json(
            detailed,
            {
                headers: {
                    'Cache-Control': 'private, no-store'
                }
            }
        );
    }



    // ✅ Stats
    

    // GDP_ADMIN_STATISTICS_V1

    const [totals] = (await query(
        `
        SELECT
            (SELECT COUNT(*) FROM panneau)
                AS totalPanneaux,

            (SELECT COUNT(*) FROM face)
                AS totalFaces,

            (SELECT COUNT(*) FROM reservation)
                AS totalReservations,

            (SELECT COUNT(*) FROM user)
                AS totalUsersAll,

            (SELECT COUNT(*) FROM user WHERE actif = 1)
                AS totalUsers,

            (SELECT COUNT(*) FROM client)
                AS totalClients
        `
    )) as any[];

    if (!totals) {

        throw new Error(
            'Statistiques MySQL indisponibles.'
        );
    }



    

    

    

    return NextResponse.json({

      totalFaces: Number(totals.totalFaces),

      totalUsersAll: Number(totals.totalUsersAll),

      totalUsersActifs: Number(totals.totalUsers),

      totalUsers: Number(totals.totalUsers),
      totalPanneaux: Number(totals.totalPanneaux),
      totalReservations: Number(totals.totalReservations),
      totalClients: Number(totals.totalClients),
    });
  } catch (error) {
    console.error('❌ Erreur /api/admin/stats:', error);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
