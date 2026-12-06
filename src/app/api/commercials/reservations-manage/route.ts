
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { notifyReservationEvent } from '@/lib/notifications/reservationEvents';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/commercials/reservations-manage/route.ts

import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import { normalizeRole } from '@/lib/userRoles';
import { getJwtSecret } from '@/lib/jwt-secret';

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

// ============================================
// HELPER : DÉCODER LE TOKEN
// ============================================
function getUserFromToken(request: NextRequest): {
  userId: number;
  profil: string;
  id_profil: number;
} | null {
  try {
    const jwtSecret = getJwtSecret();
    if (!jwtSecret) return null;

    const token =
      request.cookies.get('auth_token')?.value ||
      request.headers.get('Authorization')?.replace('Bearer ', '');
    if (!token) return null;

    const decoded = jwt.verify(
      token,
      jwtSecret
    ) as any;

    return {
      userId: Number(decoded.userId ?? decoded.id_user ?? decoded.id),
      profil: normalizeRole(decoded.profil || decoded.role) || '',
      id_profil: decoded.id_profil,
    };
  } catch {
    return null;
  }
}

function toDateOnly(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/);
  if (!match) return null;
  const date = new Date(`${match[1]}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== match[1]
    ? null
    : match[1];
}

// ============================================
// GET : LISTER LES RÉSERVATIONS
// ============================================
 async function gdpAuditInternal_GET(request: NextRequest) {
  let connection: mysql.PoolConnection | null = null;
  try {
    const currentUser = getUserFromToken(request);

    if (!currentUser) {
      return NextResponse.json(
        { success: false, error: 'Non authentifié' },
        { status: 401 }
      );
    }

    console.log('👤 Utilisateur connecté:', currentUser);

    const allowedRoles = ['COMMERCIAL', 'CHEF_COMMERCIAL', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG', 'SUPER_ADMIN'];
    const [actorRows] = await pool.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );
    if (!allowedRoles.includes(currentUser.profil) || normalizeRole((actorRows as any[])[0]?.code) !== currentUser.profil) {
      return NextResponse.json({ success: false, error: 'Acces refuse' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const statutFilter = searchParams.get('statut');
    const searchTerm = searchParams.get('search');

    connection = await pool.getConnection();

    // ✅ Construction de la requête de base
    let query = `
      SELECT 
        r.id_reservation,
        r.numero_commande,
        r.date_creation,
        r.date_debut_campagne,
        r.date_fin_campagne,
        r.statut,
        r.notes,
        r.date_expiration,
        r.est_verrouille,
        r.date_verrouillage,
        r.photoCampagneUrl,
        r.videoCampagneUrl,
        c.id_client,
        c.raison_sociale AS client_nom,
        c.email_facturation AS client_email,
        c.telephone AS client_telephone,
        c.ville AS client_ville,
        u.id_user AS commercial_id,
        u.nom AS commercial_nom,
        u.prenom AS commercial_prenom,
        u.email AS commercial_email,
        lr.id_ligne,
        lr.id_face,
        lr.date_debut AS ligne_date_debut,
        lr.date_fin AS ligne_date_fin,
        lr.prix_vente_net,
        lr.statut_diffusion,
        f.orientation AS face_orientation,
        f.id_panneau,
        p.nom AS panneau_nom,
        p.adresse AS panneau_adresse,
        p.ville AS panneau_ville,
        p.commune AS panneau_commune,
        p.province AS panneau_province,
        p.etat AS panneau_etat,
        DATEDIFF(lr.date_fin, CURDATE()) AS jours_restants
      FROM reservation r
      INNER JOIN ligne_reservation lr ON r.id_reservation = lr.id_reservation
      INNER JOIN face f ON lr.id_face = f.id_face
      INNER JOIN panneau p ON f.id_panneau = p.id_panneau
      LEFT JOIN client c ON r.id_client = c.id_client
      LEFT JOIN user u ON r.id_commercial = u.id_user
      WHERE 1=1
    `;

    const params: any[] = [];

    // ✅ Filtrage par rôle
    // COMMERCIAL → uniquement SES réservations
    // CHEF_COMMERCIAL → réservations de son équipe
    // SUPER_ADMIN / DG / PDG → toutes les réservations
    if (
      currentUser.profil === 'COMMERCIAL'
    ) {
      query += ` AND r.id_commercial = ?`;
      params.push(currentUser.userId);
    } else if (
      currentUser.profil === 'CHEF_COMMERCIAL'
    ) {
      // ✅ Voir les réservations de son équipe + les siennes
      query += ` AND (
        r.id_commercial = ? 
        OR r.id_commercial IN (
          SELECT id_user FROM user 
          WHERE id_profil IN (SELECT id_profil FROM profil WHERE code = 'COMMERCIAL')
        )
      )`;
      params.push(currentUser.userId);
    }
    // Sinon (SUPER_ADMIN, ADMIN, DG, PDG) → toutes

    // ✅ Filtre par statut
    if (statutFilter && statutFilter !== 'TOUS') {
      query += ` AND r.statut = ?`;
      params.push(statutFilter);
    }

    // ✅ Filtre par recherche
    if (searchTerm && searchTerm.trim() !== '') {
      query += ` AND (
        r.numero_commande LIKE ? 
        OR c.raison_sociale LIKE ?
        OR p.nom LIKE ?
        OR p.adresse LIKE ?
      )`;
      const searchPattern = `%${searchTerm.trim()}%`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern);
    }

    query += ` ORDER BY r.date_creation DESC`;

    const [rows] = await connection.query(query, params);

    const reservations = Array.isArray(rows) ? rows : [];

    console.log(`✅ ${reservations.length} réservation(s) trouvée(s)`);

    return NextResponse.json({
      success: true,
      data: reservations,
      total: reservations.length,
    });
  } catch (error: any) {
    console.error('❌ Erreur GET reservations-manage:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur serveur' },
      { status: 500 }
    );
  } finally {
    if (connection) connection.release();
  }
}

// ============================================
// PUT : METTRE À JOUR UNE RÉSERVATION
// ============================================
 async function gdpAuditInternal_PUT(request: NextRequest) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const currentUser = getUserFromToken(request);

    if (!currentUser) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Non authentifié' },
        { status: 401 }
      );
    }

    const [actorRows] = await connection.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );
    if (!['COMMERCIAL','CHEF_COMMERCIAL','ADMIN','ADMIN_SYSTEM','DG','PDG','SUPER_ADMIN'].includes(currentUser.profil) || normalizeRole((actorRows as any[])[0]?.code) !== currentUser.profil) {
      await connection.rollback(); connection.release();
      return NextResponse.json({ success: false, error: 'Acces refuse' }, { status: 403 });
    }
    const body = await request.json();
    const { id_reservation, action, motif_annulation, nouvelle_date_debut, nouvelle_date_fin } = body;

    const reservationId = Number(id_reservation);
    if (!Number.isSafeInteger(reservationId) || reservationId <= 0 || !action) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'id_reservation et action requis' },
        { status: 400 }
      );
    }

    // ✅ Vérifier que la réservation existe
    const [reservationCheck] = await connection.query(
      `SELECT r.*, lr.id_ligne, lr.id_face 
       FROM reservation r
       INNER JOIN ligne_reservation lr ON r.id_reservation = lr.id_reservation
       WHERE r.id_reservation = ?`,
      [reservationId]
    );

    if ((reservationCheck as any[]).length === 0) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Réservation non trouvée' },
        { status: 404 }
      );
    }

    const reservation = (reservationCheck as any[])[0];

    // ✅ Vérifier les permissions
    const elevatedRoles = ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG'];
    const canManageAll = elevatedRoles.includes(currentUser.profil);
    const isOwner = Number(reservation.id_commercial) === Number(currentUser.userId);
    let isInManagedTeam = false;
    if (currentUser.profil === 'CHEF_COMMERCIAL') {
      const [teamRows] = await connection.query(
        `SELECT u.id_user
         FROM user u
         INNER JOIN profil p ON p.id_profil = u.id_profil
         WHERE p.code = 'COMMERCIAL'`,
        []
      );
      isInManagedTeam = (teamRows as any[]).some(
        (row) => Number(row.id_user) === Number(reservation.id_commercial)
      );
    }

    if (!['annuler', 'modifier_dates', 'valider'].includes(action)) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Action de réservation inconnue' },
        { status: 400 }
      );
    }

    let belongsToAssignedTeam = false;
    if (currentUser.profil === 'CHEF_COMMERCIAL' && !isOwner && action !== 'modifier_dates') {
      const [assigned] = await connection.query(
        `SELECT u.id_user FROM user u JOIN profil p ON p.id_profil = u.id_profil
         WHERE u.id_user = ? AND u.id_manager = ? AND u.actif = 1 AND p.code = 'COMMERCIAL'`,
        [reservation.id_commercial, currentUser.userId]
      );
      belongsToAssignedTeam = (assigned as any[]).length > 0;
    }
    const canApprove = canManageAll || (currentUser.profil === 'CHEF_COMMERCIAL' && (isOwner || belongsToAssignedTeam));
    const allowedForAction = action === 'valider' ? canApprove :
      canManageAll || isOwner || (action === 'modifier_dates' ? isInManagedTeam : belongsToAssignedTeam);

    if (!allowedForAction) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Vous ne disposez pas des droits nécessaires pour cette action' },
        { status: 403 }
      );
    }

    // ✅ Traiter l'action
    if (action === 'annuler') {
      await connection.query(
        `UPDATE reservation SET statut = 'Annulée', notes = CONCAT(IFNULL(notes, ''), '\n[ANNULÉE] ', ?) WHERE id_reservation = ?`,
        [motif_annulation || 'Annulée par l\'utilisateur', reservationId]
      );

      await connection.query(
        `UPDATE ligne_reservation SET statut_diffusion = 'Annulée' WHERE id_reservation = ?`,
        [reservationId]
      );

      console.log(`✅ Réservation ${reservationId} annulée`);
    } else if (action === 'modifier_dates') {
      if (!nouvelle_date_debut || !nouvelle_date_fin) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Nouvelles dates requises' },
          { status: 400 }
        );
      }

      const dateDebut = toDateOnly(nouvelle_date_debut);
      const dateFin = toDateOnly(nouvelle_date_fin);
      if (!dateDebut || !dateFin || dateDebut >= dateFin) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Les dates sont invalides : le début doit précéder la fin' },
          { status: 400 }
        );
      }

      const [overlaps] = await connection.query(
        `SELECT lr.id_ligne
         FROM ligne_reservation lr
         WHERE lr.id_reservation != ?
           AND lr.id_face IN (
             SELECT id_face FROM ligne_reservation WHERE id_reservation = ?
           )
           AND lr.statut_diffusion IN ('En attente', 'Validée', 'ACTIVE', 'Confirmée')
           AND lr.date_debut <= ?
           AND lr.date_fin >= ?
         LIMIT 1`,
        [reservationId, reservationId, dateFin, dateDebut]
      );
      if ((overlaps as any[]).length > 0) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Ces dates chevauchent une autre réservation sur la même face' },
          { status: 409 }
        );
      }

      await connection.query(
        `UPDATE reservation
         SET date_debut_campagne = ?, date_fin_campagne = ?, updated_at = NOW()
         WHERE id_reservation = ?`,
        [dateDebut, dateFin, reservationId]
      );

      await connection.query(
        `UPDATE ligne_reservation
         SET date_debut = ?, date_fin = ?, updated_at = NOW()
         WHERE id_reservation = ?`,
        [dateDebut, dateFin, reservationId]
      );

      console.log(`✅ Dates modifiées pour ${reservationId}`);
    } else if (action === 'valider') {
      await connection.query(
        `UPDATE reservation SET statut = 'ACTIVE', est_verrouille = 1, date_verrouillage = NOW() WHERE id_reservation = ?`,
        [reservationId]
      );

      await connection.query(
        `UPDATE ligne_reservation SET statut_diffusion = 'ACTIVE' WHERE id_reservation = ?`,
        [reservationId]
      );

      console.log(`✅ Réservation ${reservationId} validée`);
    }

    if (action === 'modifier_dates' || action === 'annuler') {

      await notifyReservationEvent(
        connection,
        reservationId,
        currentUser.userId,
        action === 'annuler' ? 'cancelled' : 'modified',
        Number(reservation.id_commercial),
        Number(reservation.id_client)
      );
    }

    await connection.commit();
    connection.release();

    return NextResponse.json({
      success: true,
      message: 'Réservation mise à jour avec succès',
    });
  } catch (error: any) {
    await connection.rollback();
    connection.release();
    console.error('❌ Erreur PUT reservations-manage:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur serveur' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE : SUPPRIMER UNE RÉSERVATION
// ============================================
 async function gdpAuditInternal_DELETE(request: NextRequest) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const currentUser = getUserFromToken(request);

    if (!currentUser) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Non authentifié' },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const id_reservation = searchParams.get('id_reservation');

    if (!id_reservation) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'id_reservation requis' },
        { status: 400 }
      );
    }

    // GDP - Protection suppression reservation.

    const reject = async (
      error: string,
      status: number
    ) => {

      await connection.rollback();
      connection.release();

      return NextResponse.json(
        { success: false, error },
        { status }
      );
    };

    const reservationId = Number(id_reservation);

    if (!Number.isSafeInteger(reservationId) || reservationId <= 0) {
      return reject('Identifiant invalide', 400);
    }

    const [actorRows] = await connection.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );

    const actor = (actorRows as any[])[0];

    if (!actor || actor.code !== currentUser.profil) {
      return reject('Acces refuse', 403);
    }

    const [rows] = await connection.query(
      `SELECT id_reservation, id_commercial, photoCampagneUrl, videoCampagneUrl
        FROM reservation
        WHERE id_reservation = ?
        FOR UPDATE`,
      [reservationId]
    );

    const reservation = (rows as any[])[0];

    if (!reservation) {
      return reject('Reservation introuvable', 404);
    }

    const elevated = [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG'
    ].includes(currentUser.profil);

    const isOwner =
      Number(reservation.id_commercial) ===
      Number(currentUser.userId);

    let managed = false;

    if (currentUser.profil === 'CHEF_COMMERCIAL') {

      const [team] = await connection.query(
        `SELECT u.id_user
          FROM user u
          JOIN profil p ON p.id_profil = u.id_profil
          WHERE u.id_user = ?
          AND u.id_manager = ?
          AND u.actif = 1
          AND p.code = 'COMMERCIAL'`,
        [reservation.id_commercial, currentUser.userId]
      );

      managed = (team as any[]).length > 0;
    }

    const allowed =
      elevated ||
      (
        ['COMMERCIAL', 'CHEF_COMMERCIAL'].includes(
          currentUser.profil
        ) &&
        (isOwner || managed)
      );

    if (!allowed) {
      return reject('Suppression non autorisee', 403);
    }

    if (
      String(reservation.photoCampagneUrl || '').trim() ||
      String(reservation.videoCampagneUrl || '').trim()
    ) {
      return reject(
        'Suppression impossible : cette reservation possede une photo ou une video.',
        409
      );
    }

    const [invoices] = await connection.query(
      'SELECT id_facture FROM facture_ligne WHERE id_reservation = ? LIMIT 1 FOR UPDATE',
      [reservationId]
    );

    if ((invoices as any[]).length) {

      return reject(
        'Suppression impossible : reservation deja facturee.',
        409
      );
    }

    // ✅ Supprimer la ligne puis la réservation
    await notifyReservationEvent(
      connection,
      Number(id_reservation),
      currentUser.userId,
      'deleted'
    );

    await connection.query(
      `DELETE FROM ligne_reservation WHERE id_reservation = ?`,
      [id_reservation]
    );

    await connection.query(
      `DELETE FROM reservation WHERE id_reservation = ?`,
      [id_reservation]
    );

    await connection.commit();
    connection.release();

    console.log(`✅ Réservation ${id_reservation} supprimée`);

    return NextResponse.json({
      success: true,
      message: 'Réservation supprimée avec succès',
    });
  } catch (error: any) {
    await connection.rollback();
    connection.release();
    console.error('❌ Erreur DELETE reservations-manage:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur serveur' },
      { status: 500 }
    );
  }
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
export const PUT = withGdpAudit(gdpAuditInternal_PUT);
export const DELETE = withGdpAudit(gdpAuditInternal_DELETE);
