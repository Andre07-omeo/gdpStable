
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { gdpPrepareBilling, gdpPendingBilling, gdpBillingActor } from '@/lib/gdpFacturationOperation';
import { gdpReservationFacturePayload } from '@/lib/gdpReservationFacturePayload';
import { notifyReservationEvent } from '@/lib/notifications/reservationEvents';
import { withGdpAudit } from "@/lib/gdpAudit";
﻿// src/app/api/commercials/reservations/[id]/prolonger/route.ts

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
      userId: decoded.userId || decoded.id_user || decoded.id,
      profil: normalizeRole(decoded.profil) || '',
    };
  } catch {
    return null;
  }
}

function toDateOnly(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})$/);
  if (!match) return null;
  const parsed = new Date(`${match[1]}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== match[1]
    ? null
    : match[1];
}

// ============================================
// POST : Prolonger une réservation
// ============================================
 async function gdpAuditInternal_POST(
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

    const canProlong = [
      'COMMERCIAL', 'CHEF_COMMERCIAL', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG', 'SUPER_ADMIN',
    ].includes(currentUser.profil);
    if (!canProlong) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Ce profil ne peut pas prolonger les réservations' },
        { status: 403 }
      );
    }

    const [actorRows] = await connection.query('SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1', [currentUser.userId]);
    if (normalizeRole((actorRows as any[])[0]?.code) !== currentUser.profil) {
      await connection.rollback(); connection.release();
      return NextResponse.json({ success: false, error: 'Acces refuse' }, { status: 403 });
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
    const { nouvelle_date_fin, montant_prolongation, mode_paiement, devise } = body;

    if (!nouvelle_date_fin) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Nouvelle date de fin requise' },
        { status: 400 }
      );
    }

    // ✅ 1. Récupérer la réservation avec sa ligne
    const [resaRows] = await connection.query(
      `SELECT 
        r.*,
        lr.id_ligne,
        lr.id_face,
        lr.date_debut AS ligne_date_debut,
        lr.date_fin AS ligne_date_fin,
        lr.prix_vente_net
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

    if ((resaRows as any[]).length !== 1) {
      await connection.rollback();
      connection.release();

      return NextResponse.json(
        {
          success: false,
          error: 'Prolongation multiple non prise en charge.'
        },
        { status: 409 }
      );
    }

    const reservation = (resaRows as any[])[0];

    if (currentUser.profil === 'COMMERCIAL' && Number(reservation.id_commercial) !== currentUser.userId) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Vous ne pouvez prolonger que vos propres réservations' },
        { status: 403 }
      );
    }

    if (currentUser.profil === 'CHEF_COMMERCIAL') {
      const [teamRows] = await connection.query(
        `SELECT u.id_user
         FROM user u
         INNER JOIN profil p ON p.id_profil = u.id_profil
         WHERE u.id_manager = ? AND p.code = 'COMMERCIAL' AND u.actif = 1`,
        [currentUser.userId]
      );
      const inTeam = (teamRows as any[]).some(
        (row) => Number(row.id_user) === Number(reservation.id_commercial)
      );
      if (Number(reservation.id_commercial) !== currentUser.userId && !inTeam) {
        await connection.rollback();
        connection.release();
        return NextResponse.json(
          { success: false, error: 'Cette réservation ne fait pas partie de votre équipe' },
          { status: 403 }
        );
      }
    }

    const montantProlongation = Number(montant_prolongation ?? 0);
    if (
      !Number.isFinite(montantProlongation) ||
      montantProlongation <= 0 ||
      montantProlongation > 99999999.99 ||
      Math.abs(
        montantProlongation * 100 -
        Math.round(montantProlongation * 100)
      ) > 0.00001
    ) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Le montant de prolongation est invalide' },
        { status: 400 }
      );
    }

    // ✅ 2. Calculer les jours restants
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateFin = new Date(reservation.date_fin_campagne);
    dateFin.setHours(0, 0, 0, 0);

    const diffMs = dateFin.getTime() - today.getTime();
    const joursRestants = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    console.log(`📅 Jours restants: ${joursRestants}`);

    if (joursRestants <= 14) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        {
          success: false,
          error: `Impossible de prolonger : il reste seulement ${joursRestants} jour(s). Il faut au moins 15 jours restants.`,
          joursRestants,
        },
        { status: 400 }
      );
    }

    // ✅ 3. Vérifier la nouvelle date
    const nouvelleDateOnly = toDateOnly(nouvelle_date_fin);
    if (!nouvelleDateOnly) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'La nouvelle date de fin est invalide' },
        { status: 400 }
      );
    }
    const nouvelleFin = new Date(`${nouvelleDateOnly}T00:00:00.000Z`);
    nouvelleFin.setHours(0, 0, 0, 0);

    if (nouvelleFin <= dateFin) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        {
          success: false,
          error: 'La nouvelle date de fin doit être après la date de fin actuelle',
        },
        { status: 400 }
      );
    }

    // ✅ 4. Calculer le nombre de jours de prolongation
    const diffProlongationMs = nouvelleFin.getTime() - dateFin.getTime();
    const joursProlongation = Math.ceil(diffProlongationMs / (1000 * 60 * 60 * 24));

    console.log(`📅 Jours de prolongation: ${joursProlongation}`);

    // ✅ 5. Récupérer les réservations futures sur la MÊME face
    // GDP_PROLONGATION_NO_OVERLAP_V2

    await connection.query(
      'SELECT id_face FROM face WHERE id_face = ? FOR UPDATE',
      [reservation.id_face]
    );

    const [conflicts] = await connection.query(
      `SELECT id_ligne
        FROM ligne_reservation
        WHERE id_face = ?
          AND id_reservation != ?
          AND date_debut <= ?
          AND date_fin >= ?
          AND (
            statut_diffusion IS NULL OR
            UPPER(statut_diffusion) NOT IN (
              'ANNULEE', 'ANNULE',
              'ANNULÉE', 'ANNULÉ',
              'CANCELLED', 'EXPIREE',
              'EXPIRÉE', 'EXPIRED',
              'TERMINEE', 'TERMINÉE'
            )
          )
        FOR UPDATE`,
      [
        reservation.id_face,
        id_reservation,
        nouvelleDateOnly,
        reservation.date_fin_campagne
      ]
    );

    if ((conflicts as any[]).length > 0) {

      await connection.rollback();
      connection.release();

      return NextResponse.json(
        {
          success: false,
          error: 'Prolongation impossible : une autre reservation occupe cette periode.'
        },
        { status: 409 }
      );
    }

    const futuresReservations: any[] = [];

    if (!['USD', 'CDF'].includes(devise)) {
      throw new Error('Devise invalide.');
    }

    if (await gdpPendingBilling(
      connection, id_reservation, true
    )) {
      throw new Error(
        'Une facture est deja en attente. Reprenez la facturation.'
      );
    }

    // ✅ 6. Mettre à jour la réservation actuelle
    await connection.query(
      `UPDATE reservation 
       SET date_fin_campagne = ?, 
           updated_at = NOW()
       WHERE id_reservation = ?`,
      [nouvelleDateOnly, id_reservation]
    );

    // ✅ 7. Mettre à jour la ligne de réservation actuelle
    await connection.query(
      `UPDATE ligne_reservation 
       SET date_fin = ?,
           updated_at = NOW()
       WHERE id_ligne = ?`,
      [nouvelleDateOnly, reservation.id_ligne]
    );

    // ✅ 10. Ajouter à l'historique
    await connection.query(
      `INSERT INTO historique_reservation (
        id_reservation,
        ancien_statut,
        nouveau_statut,
        date_deplacement,
        motif_deplacement,
        created_at
      ) VALUES (?, ?, ?, NOW(), ?, NOW())`,
      [
        id_reservation,
        reservation.statut,
        reservation.statut,
          `Prolongation de ${joursProlongation} jours - Nouvelle date fin: ${nouvelleDateOnly}`,
      ]
    );

    await notifyReservationEvent(
      connection,
      id_reservation,
      currentUser.userId,
      'extended',
      Number(reservation.id_commercial),
      Number(reservation.id_client)
    );

    
    
    
    const ancienneFin =
      new Date(reservation.date_fin_campagne);

    const debutSupplementaire = new Date(
      Date.UTC(
        ancienneFin.getFullYear(),
        ancienneFin.getMonth(),
        ancienneFin.getDate() + 1
      )
    ).toISOString().slice(0, 10);

    const facturePayload =
      await gdpReservationFacturePayload(
        connection,
        id_reservation,
        {
          debut: debutSupplementaire,
          fin: nouvelleDateOnly,
          montant: montantProlongation,
          devise
        }
      );

    await gdpPrepareBilling(
      connection,
      currentUser.userId,
      id_reservation,
      'PROLONGATION',
      facturePayload,
      mode_paiement || 'comptant'
    );

    await connection.commit();
    connection.release();

    return NextResponse.json({
      success: true,
      message: `Réservation prolongée de ${joursProlongation} jours`,
      data: {
        id_reservation,
        ancienne_date_fin: reservation.date_fin_campagne,
        nouvelleDateOnly,
        jours_prolongation: joursProlongation,
        futures_reservations_decalees: futuresReservations.length,
        facturePayload,
      },
    });
  } catch (error: any) {
    await connection.rollback();
    connection.release();
    console.error('❌ Erreur POST prolonger:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur serveur' },
      { status: 500 }
    );
  }
}

export const POST = withGdpAudit(gdpAuditInternal_POST);
