
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { gdpPrepareBilling, gdpPendingBilling, gdpBillingActor } from '@/lib/gdpFacturationOperation';
import { gdpReservationFacturePayload } from '@/lib/gdpReservationFacturePayload';
import { notifyReservationEvent } from '@/lib/notifications/reservationEvents';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/commercials/reservations/[id]/modifier/route.ts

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

function getUserFromToken(request: NextRequest): {
  userId: number;
  profil: string;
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
// PUT : Modifier une réservation
// ============================================
 async function gdpAuditInternal_PUT(
  request: NextRequest,
  { params: routeParamsPromise }: { params: Promise<{ id: string }> }
) {
  const params = await routeParamsPromise;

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

    const canEditReservation = [
      'COMMERCIAL',
      'CHEF_COMMERCIAL',
      'ADMIN_SYSTEM', 'ADMIN',
      'DG',
      'PDG',
      'SUPER_ADMIN',
    ].includes(currentUser.profil);
    if (!canEditReservation) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Ce profil ne peut pas modifier les réservations' },
        { status: 403 }
      );
    }

    const id_reservation = /^\d+$/.test(params.id) ? Number(params.id) : NaN;
    if (!Number.isSafeInteger(id_reservation) || id_reservation <= 0) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'ID réservation invalide' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const {
      id_client,
      id_commercial,
      date_debut_campagne,
      date_fin_campagne,
      prix_vente_net,
      devise,
      notes,
    } = body;

    if (
      id_client !== undefined &&
      (!Number.isSafeInteger(Number(id_client)) || Number(id_client) <= 0)
    ) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Identifiant client invalide' },
        { status: 400 }
      );
    }

    if (
      prix_vente_net !== undefined &&
      (!Number.isFinite(Number(prix_vente_net)) || Number(prix_vente_net) < 0)
    ) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Le prix doit être un montant positif ou nul' },
        { status: 400 }
      );
    }

    // ✅ 1. Récupérer la réservation
    const [resaRows] = await connection.query(
      `SELECT 
        r.*,
        lr.id_ligne,
        lr.id_face
      FROM reservation r
      INNER JOIN ligne_reservation lr ON r.id_reservation = lr.id_reservation
      WHERE r.id_reservation = ? FOR UPDATE`,
      [id_reservation]
    );

    if ((resaRows as any[]).length === 0) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Réservation non trouvée' },
        { status: 404 }
      );
    }

    const reservation = (resaRows as any[])[0];

    if ((resaRows as any[]).length !== 1) {
      throw new Error(
        'Cette operation exige une reservation avec une seule face.'
      );
    }

    const prix = Number(prix_vente_net);

    if (
      !Number.isFinite(prix) ||
      prix <= 0 ||
      prix > 99999999.99 ||
      Math.abs(prix * 100 - Math.round(prix * 100)) > 0.00001 ||
      !['USD', 'CDF'].includes(devise)
    ) {
      throw new Error('Montant HT ou devise invalide.');
    }

    if (currentUser.profil === 'COMMERCIAL' && Number(reservation.id_commercial) !== currentUser.userId) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Vous ne pouvez modifier que vos propres réservations' },
        { status: 403 }
      );
    }

    if (currentUser.profil === 'CHEF_COMMERCIAL') {
      const [teamRows] = await connection.query(
        `SELECT u.id_user
         FROM user u
         INNER JOIN profil p ON p.id_profil = u.id_profil
         WHERE p.code = 'COMMERCIAL'`,
        []
      );
      const teamIds = (teamRows as any[]).map((row) => Number(row.id_user));
      if (
        Number(reservation.id_commercial) !== currentUser.userId &&
        !teamIds.includes(Number(reservation.id_commercial))
      ) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Cette réservation ne fait pas partie de votre équipe' },
          { status: 403 }
        );
      }
    }

    // GDP_VALIDATE_EXISTING_CLIENT_V1

    if (id_client !== undefined) {

      const [existingClients] = await connection.query(
        'SELECT id_client FROM client WHERE id_client = ? LIMIT 1',
        [Number(id_client)]
      );

      if ((existingClients as any[]).length === 0) {

        await connection.rollback();
        connection.release();

        return NextResponse.json(
          {
            success: false,
            error: 'Le client selectionne est introuvable'
          },
          { status: 400 }
        );

      }
    }

    const [activeActorRows] = await connection.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );

    const activeActor = (activeActorRows as any[])[0];

    if (
      !activeActor ||
      normalizeRole(activeActor.code) !== currentUser.profil
    ) {

      await connection.rollback();
      connection.release();

      return NextResponse.json(
        { success: false, error: 'Acces refuse' },
        { status: 403 }
      );
    }

    if (id_commercial !== undefined) {

      const agentId = Number(id_commercial);

      const agents = await gdpAllowedAgents(
        connection,
        currentUser
      );

      if (
        !Number.isSafeInteger(agentId) ||
        agentId <= 0 ||
        !agents.some(agent =>
          Number(agent.id_user) === agentId
        )
      ) {

        await connection.rollback();
        connection.release();

        return NextResponse.json(
          {
            success: false,
            error: 'Agent commercial non autorise'
          },
          { status: 403 }
        );
      }
    }

    const hasStartDate = date_debut_campagne !== undefined;
    const hasEndDate = date_fin_campagne !== undefined;
    const newStart = hasStartDate
      ? toDateOnly(date_debut_campagne)
      : toDateOnly(reservation.date_debut_campagne);
    const newEnd = hasEndDate
      ? toDateOnly(date_fin_campagne)
      : toDateOnly(reservation.date_fin_campagne);

    if ((hasStartDate && !newStart) || (hasEndDate && !newEnd)) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Format de date invalide (attendu : AAAA-MM-JJ)' },
        { status: 400 }
      );
    }

    if (!newStart || !newEnd || newStart >= newEnd) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'La date de début doit précéder la date de fin' },
        { status: 400 }
      );
    }

    // ✅ 2. Vérifier que la réservation n'est pas verrouillée
    if (reservation.est_verrouille === 1 && reservation.statut === 'ACTIVE' && !['ADMIN','SUPER_ADMIN'].includes(currentUser.profil)) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Cette réservation est verrouillée et ne peut plus être modifiée' },
        { status: 403 }
      );
    }

    // ✅ 3. Vérifier les chevauchements si les dates changent
    const datesChanged =
      hasStartDate || hasEndDate;
    if (datesChanged) {

      await connection.query(
        `SELECT id_face FROM face
          WHERE id_face IN (
            SELECT id_face FROM ligne_reservation
            WHERE id_reservation = ?
          )
          ORDER BY id_face
          FOR UPDATE`,
        [id_reservation]
      );


      const [overlapCheck] = await connection.query(
        `SELECT id_ligne 
         FROM ligne_reservation 
         WHERE id_reservation != ?
           AND id_face IN (
             SELECT id_face FROM ligne_reservation WHERE id_reservation = ?
           )
           AND (
           statut_diffusion IS NULL OR
           UPPER(statut_diffusion) NOT IN (
             'ANNULEE', 'ANNULÉE', 'ANNULE', 'ANNULÉ',
             'CANCELLED', 'EXPIREE', 'EXPIRÉE', 'EXPIRED',
             'TERMINEE', 'TERMINÉE'
           )
         )
           AND date_debut <= ?
           AND date_fin >= ? FOR UPDATE`,
        [
          id_reservation,
          id_reservation,
          newEnd,
          newStart,
        ]
      );

      if ((overlapCheck as any[]).length > 0) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Les nouvelles dates chevauchent une autre réservation' },
          { status: 409 }
        );
      }
    }

    if (await gdpPendingBilling(
      connection, id_reservation, true
    )) {
      throw new Error(
        'Une facture est en attente. Reprenez d abord cette facturation.'
      );
    }

    const updates: string[] = [];
    const values: any[] = [];

    if (id_client !== undefined) {
      updates.push('id_client = ?');
      values.push(id_client);
    }
    if (hasStartDate) {
      updates.push('date_debut_campagne = ?');
      values.push(newStart);
    }
    if (hasEndDate) {
      updates.push('date_fin_campagne = ?');
      values.push(newEnd);
    }
    if (notes !== undefined) {
      updates.push('notes = ?');
      values.push(notes);
    }

    if (id_commercial !== undefined) {
      updates.push('id_commercial = ?');
      values.push(Number(id_commercial));
    }

    updates.push('updated_at = NOW()');
    values.push(id_reservation);

    // ✅ 5. Mettre à jour la réservation
    await connection.query(
      `UPDATE reservation SET ${updates.join(', ')} WHERE id_reservation = ?`,
      values
    );

    // ✅ 6. Mettre à jour la ligne de réservation
    const ligneUpdates: string[] = [];
    const ligneValues: any[] = [];

    if (hasStartDate) {
      ligneUpdates.push('date_debut = ?');
      ligneValues.push(newStart);
    }
    if (hasEndDate) {
      ligneUpdates.push('date_fin = ?');
      ligneValues.push(newEnd);
    }
    if (prix_vente_net !== undefined) {
      ligneUpdates.push('prix_vente_net = ?');
      ligneValues.push(prix_vente_net);
    }

    if (ligneUpdates.length > 0) {
      ligneUpdates.push('updated_at = NOW()');
      if (hasStartDate || hasEndDate) {
        ligneValues.push(id_reservation);
      } else {
        ligneValues.push(reservation.id_ligne);
      }

      await connection.query(
        `UPDATE ligne_reservation SET ${ligneUpdates.join(', ')} WHERE ${
          hasStartDate || hasEndDate ? 'id_reservation' : 'id_ligne'
        } = ?`,
        ligneValues
      );
    }

    await notifyReservationEvent(
      connection,
      id_reservation,
      currentUser.userId,
      'modified',
      Number(reservation.id_commercial),
      Number(reservation.id_client)
    );

    
    const facturePayload =
      await gdpReservationFacturePayload(
        connection,
        id_reservation,
        {
          debut: newStart,
          fin: newEnd,
          montant: Number(prix_vente_net),
          devise
        }
      );

    await gdpPrepareBilling(
      connection,
      currentUser.userId,
      id_reservation,
      'MODIFICATION',
      facturePayload
    );

    await connection.commit();
    connection.release();

    console.log(`✅ Réservation ${id_reservation} modifiée`);

    return NextResponse.json({
      success: true,
      message: 'Réservation modifiée avec succès',
      data: { id_reservation, facturePayload },
    });
  } catch (error: any) {
    await connection.rollback();
    connection.release();
    console.error('❌ Erreur PUT modifier:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur serveur' },
      { status: 500 }
    );
  }
}

export const PUT = withGdpAudit(gdpAuditInternal_PUT);


async function gdpAllowedAgents(
  connection: mysql.PoolConnection,
  currentUser: { userId: number; profil: string }
) {

  const privileged = [
    'SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG'
  ].includes(currentUser.profil);

  let sql = `
    SELECT u.id_user, u.nom, u.prenom, u.actif,
           p.code AS profil_code
    FROM user u
    INNER JOIN profil p ON p.id_profil = u.id_profil
    WHERE u.actif = 1
    AND (
      p.code IN ('COMMERCIAL', 'CHEF_COMMERCIAL')
      OR u.id_user = ?
    )
  `;

  const values: any[] = [currentUser.userId];

  if (!privileged) {

    if (currentUser.profil === 'CHEF_COMMERCIAL') {

      sql += ' AND (u.id_user = ? OR p.code = ?)';

      values.push(currentUser.userId, 'COMMERCIAL');

    } else {

      sql += ' AND u.id_user = ?';

      values.push(currentUser.userId);
    }
  }

  sql += ' ORDER BY u.nom, u.prenom';

  const [rows] = await connection.query(sql, values);

  return rows as any[];
}

async function gdpReservationAgentsGET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {

  const currentUser = getUserFromToken(request);

  if (!currentUser) {
    return NextResponse.json(
      { success: false, error: 'Non authentifie' },
      { status: 401 }
    );
  }

  const connection = await pool.getConnection();

  try {

    const id = Number((await params).id);

    const [actorRows] = await connection.query(
      'SELECT u.id_user, p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );

    const actor = (actorRows as any[])[0];

    if (!actor || normalizeRole(actor.code) !== currentUser.profil) {
      return NextResponse.json(
        { success: false, error: 'Acces refuse' },
        { status: 403 }
      );
    }

    const [rows] = await connection.query(
      'SELECT id_commercial FROM reservation WHERE id_reservation = ?',
      [id]
    );

    const reservation = (rows as any[])[0];

    if (!reservation) {
      return NextResponse.json(
        { success: false, error: 'Reservation introuvable' },
        { status: 404 }
      );
    }

    const agents = await gdpAllowedAgents(
      connection,
      currentUser
    );

    const privileged = [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG'
    ].includes(currentUser.profil);

    const [ownerRows] = await connection.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ?',
      [reservation.id_commercial]
    );
    const ownerRole = normalizeRole((ownerRows as any[])[0]?.code);
    const ownReservation = Number(reservation.id_commercial) === Number(currentUser.userId);
    if (
      !privileged && !ownReservation &&
      !(currentUser.profil === 'CHEF_COMMERCIAL' && ownerRole === 'COMMERCIAL')
    ) {
      return NextResponse.json(
        { success: false, error: 'Reservation hors de votre perimetre' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      data: agents
    });

  } finally {
    connection.release();
  }
}

export const GET = withGdpAudit(gdpReservationAgentsGET);
