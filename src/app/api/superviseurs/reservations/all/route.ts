
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/superviseurs/reservations/all/route.ts

import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
export const dynamic = 'force-dynamic';

const pool = getGdpSharedPool({
  host: process.env.MYSQL_HOST || 'localhost',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'gestion_panneaux_pro',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// ================= GET : toutes les réservations =================
 async function gdpAuditInternal_GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const panneauId = searchParams.get('panneauId');   // optionnel
    const statut = searchParams.get('statut');         // optionnel
    const clientId = searchParams.get('clientId');     // optionnel

    let query = `
      SELECT 
        r.id_reservation,
        r.numero_commande,
        r.date_debut_campagne AS dateDebut,
        r.date_fin_campagne AS dateFin,
        r.statut,
        r.notes,
        r.date_creation AS dateCreation,
        r.date_expiration,
        r.photoCampagneUrl,
        r.videoCampagneUrl,
        r.photo_latitude,
        r.photo_longitude,
        r.date_upload_photo,
        r.validation_chef_commercial,
        r.validation_superviseur,
        r.created_at,
        r.updated_at,
        cl.raison_sociale AS client_nom,
        cl.id_client,
        cl.telephone AS client_telephone,
        cl.email_facturation AS client_email,
        CONCAT(COALESCE(u.nom, ''), ' ', COALESCE(u.prenom, '')) AS commercial_nom,
        u.id_user AS commercial_id,
        u.email AS commercial_email,
        lr.id_ligne,
        lr.id_face,
        lr.date_debut AS ligne_date_debut,
        lr.date_fin AS ligne_date_fin,
        lr.prix_vente_net,
        lr.statut_diffusion,
        f.orientation,
        p.nom AS panneau_nom,
        p.id_panneau,
        p.adresse AS panneau_adresse,
        p.latitude AS panneau_latitude,
        p.longitude AS panneau_longitude
      FROM reservation r
      JOIN ligne_reservation lr ON r.id_reservation = lr.id_reservation
      JOIN face f ON lr.id_face = f.id_face
      JOIN panneau p ON f.id_panneau = p.id_panneau
      JOIN client cl ON r.id_client = cl.id_client
      LEFT JOIN user u ON r.id_commercial = u.id_user
      WHERE 1=1
    `;

    const params: any[] = [];

    if (panneauId) {
      query += ' AND p.id_panneau = ?';
      params.push(parseInt(panneauId));
    }

    if (statut) {
      query += ' AND r.statut = ?';
      params.push(statut);
    }

    if (clientId) {
      query += ' AND r.id_client = ?';
      params.push(parseInt(clientId));
    }

    query += ' ORDER BY r.date_creation DESC, lr.id_ligne ASC';

    const [rows] = await pool.query(query, params);

    // ✅ Calcul des champs "expiré" + "statut_display" pour le frontend
    const now = new Date();
    const processedData = (rows as any[]).map((row) => {
      const expirationDate = row.date_expiration ? new Date(row.date_expiration) : null;
      const dateFinCampagne = row.dateFin ? new Date(row.dateFin) : null;

      // ✅ Expirée si :
      //    - date_expiration dépassée ET statut "En attente"
      //    - date_fin_campagne dépassée
      //    - statut dans (Terminée, Expirée, Annulée)
      const isExpired =
        (expirationDate && now > expirationDate && row.statut === 'En attente') ||
        (dateFinCampagne && dateFinCampagne < now) ||
        ['Terminée', 'Expirée', 'Annulée'].includes(row.statut || '');

      return {
        ...row,
        isExpired,
        statut_display: isExpired && row.statut === 'En attente' ? 'Expirée' : row.statut,
      };
    });

    return NextResponse.json({
      success: true,
      data: processedData,
      total: processedData.length,
    });
  } catch (error) {
    console.error('❌ Erreur GET /api/superviseurs/reservations/all:', error);
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
