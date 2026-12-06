
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/commercials/reservations-by-face/route.ts

import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';

export const dynamic = 'force-dynamic';

const pool = getGdpSharedPool({
  host: process.env.MYSQL_HOST || 'localhost',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'gestion_panneaux_pro',
  waitForConnections: true,
  connectionLimit: 20,
  queueLimit: 0,
});

 async function gdpAuditInternal_GET(request: NextRequest) {
  let connection: mysql.PoolConnection | null = null;

  try {
    const searchParams = request.nextUrl.searchParams;
    const includeExpired = searchParams.get('include_expired') === 'true';
    const onlyActive = searchParams.get('only_active') === 'true';

    let whereClause = '';
    const params: any[] = [];

    if (onlyActive) {
      whereClause = `WHERE r.statut IN ('ACTIVE', 'Confirmée', 'En cours')`;
    } else if (includeExpired) {
      whereClause = `WHERE r.statut NOT IN ('Terminée', 'Expirée')`;
    } else {
      whereClause = `
        WHERE (
          r.statut IN ('ACTIVE', 'Confirmée', 'En cours')
          OR (
            r.statut = 'En attente'
            AND (r.date_expiration IS NULL OR r.date_expiration >= NOW())
          )
        )
      `;
    }

    connection = await pool.getConnection();

    // ✅ Jointure avec la table client (via id_client)
    // On suppose que la table reservation a une colonne id_client
    const [rows] = await connection.query<RowDataPacket[]>(
      `SELECT 
         r.id_reservation,
         r.date_debut_campagne AS date_debut,
         r.date_fin_campagne AS date_fin,
         r.statut,
         r.photoCampagneUrl,
         r.photo_latitude,
         r.photo_longitude,
         r.validation_chef_commercial,
         r.validation_superviseur,
         lr.id_face,
         lr.statut_diffusion,
         c.raison_sociale AS client_nom, -- ✅ Nom du client
         c.email_facturation AS client_email -- (Optionnel)
       FROM reservation r
       INNER JOIN ligne_reservation lr ON lr.id_reservation = r.id_reservation
       LEFT JOIN client c ON c.id_client = r.id_client -- ✅ Jointure client
       ${whereClause}
       ORDER BY r.date_debut_campagne ASC`,
      params
    );

    const reservations = rows.map((r) => ({
      id_reservation: Number(r.id_reservation),
      id_face: Number(r.id_face),
      date_debut: r.date_debut,
      date_fin: r.date_fin,
      statut: r.statut,
      statut_diffusion: r.statut_diffusion,
      photoCampagneUrl: r.photoCampagneUrl || null,
      photo_latitude: r.photo_latitude || null,
      photo_longitude: r.photo_longitude || null,
      validation_chef_commercial: r.validation_chef_commercial === 1,
      validation_superviseur: r.validation_superviseur === 1,
      // ✅ Champs client ajoutés
      client_nom: r.client_nom || null,
      client_email: r.client_email || null,
    }));

    return NextResponse.json({
      success: true,
      reservations,
      total: reservations.length,
    });
  } catch (error) {
    console.error('❌ Erreur API reservations-by-face:', error);
    return NextResponse.json(
      {
        success: false,
        reservations: [],
        error: 'Erreur serveur',
        details: error instanceof Error ? error.message : 'Erreur inconnue',
      },
      { status: 500 }
    );
  } finally {
    if (connection) connection.release();
  }
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
