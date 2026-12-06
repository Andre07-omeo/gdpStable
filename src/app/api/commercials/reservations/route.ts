
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/commercials/reservations/route.ts

import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import type { RowDataPacket } from 'mysql2';
import { notifyReservationEvent } from '@/lib/notifications/reservationEvents';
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
  const jwtSecret = getJwtSecret();
  const token =
    request.cookies.get('auth_token')?.value ||
    request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwtSecret || !token) return null;

  try {
    const decoded = jwt.verify(token, jwtSecret) as any;
    const userId = Number(decoded.userId ?? decoded.id_user ?? decoded.id);
    const profil = normalizeRole(decoded.profil || decoded.role);
    if (!Number.isSafeInteger(userId) || userId <= 0 || !profil) return null;
    return { userId, profil };
  } catch {
    return null;
  }
}

// ============================================
// ✅ Calcul expiration 72h ouvrables
// ============================================
function calculateExpirationWorkingHours(startDate: Date): Date {
  const expirationDate = new Date(startDate);
  let heuresAjoutees = 0;
  while (heuresAjoutees < 72) {
    expirationDate.setHours(expirationDate.getHours() + 1);
    const jourSemaine = expirationDate.getDay();
    if (jourSemaine !== 0 && jourSemaine !== 6) heuresAjoutees++;
  }
  return expirationDate;
}

// ============================================
// POST : Créer une réservation + notifier
// ============================================
 async function gdpAuditInternal_POST(request: NextRequest) {
  let connection: mysql.PoolConnection | null = null;

  try {
    const currentUser = getUserFromToken(request);
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    if (
      ![
        'COMMERCIAL', 'CHEF_COMMERCIAL', 'ADMIN_SYSTEM', 'ADMIN',
        'DG', 'PDG', 'SUPER_ADMIN',
      ].includes(currentUser.profil)
    ) {
      return NextResponse.json(
        { error: 'Ce profil ne peut pas créer de réservation' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const administrative = body.activation_administrative === true;
    if (administrative && !['ADMIN', 'SUPER_ADMIN'].includes(currentUser.profil)) {
      return NextResponse.json({ error: 'Activation administrative interdite' }, { status: 403 });
    }
    if (administrative && !body.id_commercial) {
      return NextResponse.json({ error: 'Commercial requis' }, { status: 400 });
    }
    const {
      id_face,
      id_client,
      id_commercial,
      date_debut,
      date_fin,
      prix_vente_net,
      notes,
    } = body;

    const faceId = Number(id_face);
    const clientId = Number(id_client);
    if (
      !Number.isSafeInteger(faceId) ||
      faceId <= 0 ||
      !Number.isSafeInteger(clientId) ||
      clientId <= 0 ||
      !date_debut ||
      !date_fin
    ) {
      return NextResponse.json(
        { error: 'Tous les champs obligatoires doivent être remplis' },
        { status: 400 }
      );
    }

    
    const gdpValidDate = (value: unknown): boolean => {

        if (
            typeof value !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
        ) {
            return false;
        }

        const parsed = new Date(
            value + 'T00:00:00.000Z'
        );

        return (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === value
        );
    };

    if (
        !gdpValidDate(date_debut) ||
        !gdpValidDate(date_fin)
    ) {

        return NextResponse.json(
            {
                success: false,
                error: 'Dates de reservation invalides'
            },
            { status: 400 }
        );
    }

    const debut = new Date(date_debut);

    const fin = new Date(date_fin);
    if (
      Number.isNaN(debut.getTime()) ||
      Number.isNaN(fin.getTime()) ||
      debut >= fin
    ) {
      return NextResponse.json(
        { error: 'La date de début doit être antérieure à la date de fin' },
        { status: 400 }
      );
    }

    const prix = Number(prix_vente_net ?? 0);
    if (!Number.isFinite(prix) || prix < 0) {
      return NextResponse.json(
        { error: 'Le prix doit être un montant positif ou nul' },
        { status: 400 }
      );
    }

    const commercialId =
      id_commercial === undefined || id_commercial === null || id_commercial === ''
        ? currentUser.userId
        : Number(id_commercial);
    if (!Number.isSafeInteger(commercialId) || commercialId <= 0) {
      return NextResponse.json(
        { error: 'Identifiant commercial invalide' },
        { status: 400 }
      );
    }
    if (currentUser.profil === 'COMMERCIAL' && commercialId !== currentUser.userId) {
      return NextResponse.json(
        { error: 'Un commercial ne peut créer une réservation qu’en son nom' },
        { status: 403 }
      );
    }

    const now = new Date();
    const expirationDate = calculateExpirationWorkingHours(now);
    const expirationMySQL = expirationDate
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');

    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [actorRows] = await connection.query<RowDataPacket[]>(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1', [currentUser.userId]);
    const [agentRows] = await connection.query<RowDataPacket[]>(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1', [commercialId]);
    const [clientRows] = await connection.query<RowDataPacket[]>(
      'SELECT id_client FROM client WHERE id_client = ?', [clientId]);
    if (!actorRows.length || normalizeRole(actorRows[0].code) !== currentUser.profil ||
        !agentRows.length || (administrative ? agentRows[0].code !== 'COMMERCIAL' :
          (commercialId !== currentUser.userId && !['COMMERCIAL','CHEF_COMMERCIAL'].includes(agentRows[0].code)))) {
      await connection.rollback(); connection.release(); connection = null;
      return NextResponse.json({ error: 'Acteur ou commercial non autorise' }, { status: 403 });
    }
    if (!clientRows.length) {
      await connection.rollback(); connection.release(); connection = null;
      return NextResponse.json({ error: 'Client introuvable' }, { status: 400 });
    }

    if (
      currentUser.profil === 'CHEF_COMMERCIAL' &&
      commercialId !== currentUser.userId
    ) {
      const [teamRows] = await connection.query<RowDataPacket[]>(
        `SELECT u.id_user
         FROM user u
         INNER JOIN profil p ON p.id_profil = u.id_profil
         WHERE p.code = 'COMMERCIAL' AND u.actif = 1`,
        []
      );
      const belongsToTeam = teamRows.some(
        (row) => Number(row.id_user) === commercialId
      );
      if (!belongsToTeam) {
        await connection.rollback();
        connection.release();
        connection = null;
        return NextResponse.json(
          { error: 'Vous ne pouvez créer que pour un commercial de votre équipe' },
          { status: 403 }
        );
      }
    }

    // 1. Vérifier la face
    const [faceCheck] = await connection.query<RowDataPacket[]>(
      `SELECT id_face, id_panneau, est_active FROM face WHERE id_face = ? FOR UPDATE`,
      [faceId]
    );
    if (faceCheck.length === 0) {
      await connection.rollback();
      connection.release();
      connection = null;
      return NextResponse.json({ error: "Cette face n'existe pas" }, { status: 404 });
    }
    const face = faceCheck[0];
    if (face.est_active === 0) {
      await connection.rollback();
      connection.release();
      connection = null;
      return NextResponse.json({ error: "Cette face n'est pas active" }, { status: 400 });
    }

    // Controle strict de toute la periode.
    
// GDP_STRICT_RESERVATION_OVERLAP_V1

const [overlapCheck] =
    await connection.query<RowDataPacket[]>(
        `SELECT
            lr.id_ligne,
            lr.date_debut,
            lr.date_fin,
            r.statut,
            r.numero_commande
          FROM ligne_reservation lr
          INNER JOIN reservation r
            ON r.id_reservation = lr.id_reservation
          WHERE lr.id_face = ?

            AND UPPER(TRIM(COALESCE(r.statut, '')))
                NOT IN (
                    'ANNULEE',
                    'ANNULE',
                    'ANNULÉE',
                    'ANNULÉ',
                    'CANCELLED',
                    'CANCELED',
                    'EXPIREE',
                    'EXPIRÉE',
                    'EXPIRED'
                )

            AND UPPER(TRIM(COALESCE(lr.statut_diffusion, '')))
                NOT IN (
                    'ANNULEE',
                    'ANNULE',
                    'ANNULÉE',
                    'ANNULÉ',
                    'CANCELLED',
                    'CANCELED',
                    'EXPIREE',
                    'EXPIRÉE',
                    'EXPIRED'
                )

            AND lr.date_debut <= ?
            AND lr.date_fin >= ?

          ORDER BY lr.date_debut ASC
          FOR UPDATE`,

        [
            faceId,
            date_fin,
            date_debut
        ]
    );


    if (overlapCheck.length > 0) {
      await connection.rollback();
      connection.release();
      connection = null;
      const conflit = overlapCheck[0];
      return NextResponse.json(
        {
          error: `Cette face est déjà occupée sur la période du ${new Date(
            conflit.date_debut
          ).toLocaleDateString('fr-FR')} au ${new Date(
            conflit.date_fin
          ).toLocaleDateString('fr-FR')} (${conflit.numero_commande})`,
          overlapping: overlapCheck,
        },
        { status: 409 }
      );
    }

    // 3. ✅ CORRECTION : Génération du numéro de commande basée sur le MAX existant
    const [maxResult] = await connection.query<RowDataPacket[]>(
      `SELECT MAX(CAST(SUBSTRING(numero_commande, 5) AS UNSIGNED)) as max_num 
       FROM reservation 
       WHERE numero_commande LIKE 'CMD-%'`
    );
    const lastNumber = maxResult[0]?.max_num || 0;
    const numero_commande = `CMD-${String(lastNumber + 1).padStart(4, '0')}`;

    // 4. Créer la réservation
    const [reservationResult] = await connection.query<mysql.ResultSetHeader>(
      `INSERT INTO reservation 
       (id_client, id_commercial, numero_commande, date_creation, date_debut_campagne, date_fin_campagne, statut, notes, date_expiration) 
       VALUES (?, ?, ?, NOW(), ?, ?, 'En attente', ?, ?)`,
      [
        clientId,
        commercialId,
        numero_commande,
        date_debut,
        date_fin,
        notes || null,
        expirationMySQL,
      ]
    );
    const id_reservation = reservationResult.insertId;

    // 5. Créer la ligne
    const [ligneResult] = await connection.query<mysql.ResultSetHeader>(
      `INSERT INTO ligne_reservation 
       (id_reservation, id_face, date_debut, date_fin, prix_vente_net, statut_diffusion) 
       VALUES (?, ?, ?, ?, ?, 'En attente')`,
      [id_reservation, faceId, date_debut, date_fin, prix]
    );
    const id_ligne = ligneResult.insertId;
    if (administrative) {
      await connection.query(
        `UPDATE reservation SET statut = 'ACTIVE', est_verrouille = 1, date_verrouillage = NOW(), date_expiration = NULL,
         notes = CONCAT(COALESCE(notes, ''), ?) WHERE id_reservation = ?`,
        ['\n[Activation administrative par id_user=' + currentUser.userId + ' le ' + new Date().toISOString() + ']', id_reservation]);
      await connection.query("UPDATE ligne_reservation SET statut_diffusion = 'ACTIVE' WHERE id_ligne = ?", [id_ligne]);
    }

    // 6. ✅ CORRIGÉ : utiliser "user" (singulier) au lieu de "users"
    const [infosResult] = await connection.query<RowDataPacket[]>(
      `SELECT 
         p.nom AS panneauNom,
         f.orientation AS faceOrientation,
         cl.raison_sociale AS clientNom,
         CONCAT(u.nom, ' ', u.prenom) AS commercialNom
       FROM face f
       JOIN panneau p ON f.id_panneau = p.id_panneau
       JOIN client cl ON cl.id_client = ?
       LEFT JOIN user u ON u.id_user = ?
       WHERE f.id_face = ?`,
      [clientId, commercialId, faceId]
    );
    const infos = infosResult[0] || {};

    await notifyReservationEvent(
      connection,
      id_reservation,
      currentUser.userId,
      'created'
    );

    await connection.commit();
    connection.release();
    connection = null;

    return NextResponse.json({
      success: true,
      id_reservation,
      id_ligne,
      numero_commande,
      date_expiration: expirationMySQL,
      message: 'Réservation créée avec succès',
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {}
      connection.release();
    }
    console.error('❌ Erreur création réservation:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la création: ' + (error as Error).message },
      { status: 500 }
    );
  }
}

// ============================================
// GET : Récupérer les réservations
// ============================================
 async function gdpAuditInternal_GET(request: NextRequest) {
  let connection: mysql.PoolConnection | null = null;

  try {
    const currentUser = getUserFromToken(request);
    if (!currentUser) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }

    const allowedRoles = ['COMMERCIAL', 'CHEF_COMMERCIAL', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG', 'SUPER_ADMIN'];
    const [actorRows] = await pool.query(
      'SELECT p.code FROM user u JOIN profil p ON p.id_profil = u.id_profil WHERE u.id_user = ? AND u.actif = 1',
      [currentUser.userId]
    );
    if (!allowedRoles.includes(currentUser.profil) || normalizeRole((actorRows as any[])[0]?.code) !== currentUser.profil) {
      return NextResponse.json({ success: false, error: 'Acces refuse' }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const id_face = searchParams.get('id_face');

    let query = `
      SELECT 
        r.id_reservation,
        r.numero_commande,
        r.date_debut_campagne as dateDebut,
        r.date_fin_campagne as dateFin,
        r.statut,
        r.notes,
        r.date_creation as dateCreation,
        r.date_expiration,
        r.photoCampagneUrl,
        r.validation_chef_commercial,
        r.validation_superviseur,
        cl.raison_sociale as client_nom,
        cl.id_client,
        cl.telephone as client_telephone,
        CONCAT(u.nom, ' ', u.prenom) as commercial_nom,
        u.id_user as commercial_id,
        u.email as commercial_email,
        lr.id_ligne,
        lr.id_face,
        lr.prix_vente_net,
        lr.statut_diffusion,
        f.orientation,
        p.nom as panneau_nom,
        p.id_panneau,
        p.adresse as panneau_adresse
      FROM reservation r
      JOIN ligne_reservation lr ON r.id_reservation = lr.id_reservation
      JOIN face f ON lr.id_face = f.id_face
      JOIN panneau p ON f.id_panneau = p.id_panneau
      JOIN client cl ON r.id_client = cl.id_client
      LEFT JOIN user u ON r.id_commercial = u.id_user
      WHERE 1=1
    `;

    const params: any[] = [];
    if (id_face) {
      query += ` AND lr.id_face = ?`;
      params.push(id_face);
    }

    if (currentUser.profil === 'COMMERCIAL') {
      query += ` AND r.id_commercial = ?`;
      params.push(currentUser.userId);
    } else if (currentUser.profil === 'CHEF_COMMERCIAL') {
      query += ` AND (
        r.id_commercial = ?
        OR r.id_commercial IN (
          SELECT u.id_user
          FROM user u
          INNER JOIN profil p ON p.id_profil = u.id_profil
          WHERE p.code = 'COMMERCIAL'
        )
      )`;
      params.push(currentUser.userId);
    }
    query += ` ORDER BY r.date_creation DESC`;

    connection = await pool.getConnection();
    const [rows] = await connection.query<RowDataPacket[]>(query, params);

    const options: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    };

    const processedData = rows.map((row) => {
      const now = new Date();
      const expirationDate = row.date_expiration
        ? new Date(row.date_expiration)
        : null;
      const isExpired =
        expirationDate && now > expirationDate && row.statut === 'En attente';

      return {
        ...row,
        dateCreationFormatted: row.dateCreation
          ? new Date(row.dateCreation).toLocaleString('fr-FR', options)
          : null,
        dateExpirationFormatted: row.date_expiration
          ? new Date(row.date_expiration).toLocaleString('fr-FR', options)
          : null,
        isExpired,
        statut_display: isExpired ? 'Expirée' : row.statut,
      };
    });

    return NextResponse.json({
      success: true,
      data: processedData,
      total: processedData.length,
    });
  } catch (error) {
    console.error('❌ Erreur récupération réservations:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des réservations' },
      { status: 500 }
    );
  } finally {
    if (connection) connection.release();
  }
}

export const POST = withGdpAudit(gdpAuditInternal_POST);
export const GET = withGdpAudit(gdpAuditInternal_GET);
