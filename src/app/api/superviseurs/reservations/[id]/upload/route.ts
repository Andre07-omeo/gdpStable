
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/superviseurs/reservations/[id]/upload/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { requireGdpServerRole, GdpAccessError } from '@/lib/gdpServerSecurity';
import mysql from 'mysql2/promise';
import { writeFile, unlink, mkdir } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
export const dynamic = 'force-dynamic';

const pool = getGdpSharedPool({
  host: process.env.MYSQL_HOST || 'localhost',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'gestion_panneaux_pro',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

 async function gdpAuditInternal_POST(
  request: NextRequest,
  { params: routeParamsPromise }: { params: Promise<{ id: string }> }
) {
  try {
    await requireGdpServerRole(['SUPERVISEUR','ADMIN','SUPER_ADMIN'], request);
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Acces refuse' }, { status: error instanceof GdpAccessError ? error.status : 500 });
  }
  const params = await routeParamsPromise;

  let connection;
  try {
    const reservationId = parseInt(params.id);
    
    if (!reservationId) {
      return NextResponse.json(
        { success: false, error: 'ID de réservation invalide' },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    

    const type = formData.get('type') as string || 'photo';

    // GDP_SUPERVISEUR_MEDIA_V5

    if (type !== 'photo' && type !== 'video') {

        return NextResponse.json(
            {
                success: false,
                error: 'Type de media invalide.'
            },
            { status: 400 }
        );
    }

    if (type === 'video') {

        const video = formData.get('file');

        if (!(video instanceof File)) {

            return NextResponse.json(
                {
                    success: false,
                    error: 'Video manquante.'
                },
                { status: 400 }
            );
        }

        const extensions: Record<string, string> = {
            'video/mp4': 'mp4',
            'video/webm': 'webm',
            'video/quicktime': 'mov'
        };

        const extension = extensions[video.type];

        if (
            !extension ||
            video.size === 0 ||
            video.size > 50 * 1024 * 1024
        ) {

            return NextResponse.json(
                {
                    success: false,
                    error: 'Format invalide ou video superieure a 50 Mo.'
                },
                { status: 400 }
            );
        }

        const buffer = Buffer.from(
            await video.arrayBuffer()
        );

        const validSignature =
            extension === 'webm'
                ? buffer.length > 4 &&
                  buffer.subarray(0,4).equals(
                      Buffer.from([0x1a,0x45,0xdf,0xa3])
                  )
                : buffer.length > 12 &&
                  buffer.toString('ascii',4,8) === 'ftyp';

        if (!validSignature) {

            return NextResponse.json(
                {
                    success: false,
                    error: 'Le contenu du fichier video est invalide.'
                },
                { status: 400 }
            );
        }

        const videoConnection =
            await pool.getConnection();

        let newPath: string | null = null;
        let committed = false;
        let commitAttempted = false;

        try {

            await videoConnection.beginTransaction();

            const [rows] =
                await videoConnection.query(

                    `SELECT
                        id_reservation,
                        statut,
                        videoCampagneUrl,
                        (date_fin_campagne < CURDATE())
                            AS campagne_terminee

                      FROM reservation

                      WHERE id_reservation = ?

                      FOR UPDATE`,

                    [reservationId]
                );

            const current = (rows as any[])[0];

            if (!current) {

                await videoConnection.rollback();

                return NextResponse.json(
                    {
                        success: false,
                        error: 'Reservation introuvable.'
                    },
                    { status: 404 }
                );
            }

            const status = String(
                current.statut || ''
            )
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g,'')
                .trim()
                .toLowerCase();

            if (
                Number(current.campagne_terminee) === 1 ||
                [
                    'annulee',
                    'annule',
                    'expiree',
                    'expire',
                    'terminee',
                    'termine',
                    'cancelled',
                    'canceled',
                    'expired',
                    'completed'
                ].includes(status)
            ) {

                await videoConnection.rollback();

                return NextResponse.json(
                    {
                        success: false,
                        error: 'Campagne inactive ou terminee.'
                    },
                    { status: 409 }
                );
            }

            const directory = path.join(
                process.cwd(),
                'public',
                'uploads',
                'campagnes',
                'videos'
            );

            await mkdir(
                directory,
                { recursive: true }
            );

            const filename =
                'video_' +
                reservationId +
                '_' +
                randomUUID() +
                '.' +
                extension;

            newPath = path.join(
                directory,
                filename
            );

            const url =
                '/uploads/campagnes/videos/' +
                filename;

            await writeFile(
                newPath,
                buffer,
                { flag: 'wx' }
            );

            await videoConnection.query(

                `UPDATE reservation

                  SET videoCampagneUrl = ?,
                      updated_at = NOW()

                  WHERE id_reservation = ?`,

                [
                    url,
                    reservationId
                ]
            );

            commitAttempted = true;

            await videoConnection.commit();

            committed = true;

            // Supprimer uniquement l'ancienne video
            // generee par cette fonctionnalite.

            const oldUrl = String(
                current.videoCampagneUrl || ''
            );

            const prefix =
                '/uploads/campagnes/videos/';

            if (oldUrl.startsWith(prefix)) {

                const oldName =
                    oldUrl.slice(prefix.length);

                if (
                    oldName.startsWith(
                        'video_' + reservationId + '_'
                    ) &&
                    /^[a-zA-Z0-9_.-]+$/.test(oldName) &&
                    !oldName.includes('..')
                ) {

                    await unlink(
                        path.join(directory,oldName)
                    ).catch(() => {});
                }
            }

            return NextResponse.json({
                success: true,
                message: 'Video enregistree.',
                datesModifiees: false,
                data: {
                    id_reservation: reservationId,
                    videoCampagneUrl: url
                }
            });

        } catch (error) {

            if (!committed) {

                await videoConnection
                    .rollback()
                    .catch(() => {});

                if (
                    newPath &&
                    !commitAttempted
                ) {

                    await unlink(newPath)
                        .catch(() => {});
                }
            }

            console.error(
                '[GDP VIDEO]',
                error
            );

            return NextResponse.json(
                {
                    success: false,
                    error: 'Erreur enregistrement video.'
                },
                { status: 500 }
            );

        } finally {

            videoConnection.release();
        }
    }
    
    // Récupérer les métadonnées
    const latitude = formData.get('latitude') as string || null;
    const longitude = formData.get('longitude') as string || null;
    const accuracy = formData.get('accuracy') as string || null;
    const captureDate = formData.get('capture_date') as string || new Date().toISOString();
    const captureTime = formData.get('capture_time') as string || new Date().toLocaleTimeString('fr-FR');

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Aucun fichier fourni' },
        { status: 400 }
      );
    }

    // Vérifier le type de fichier
    const allowedPhotoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
    const allowedTypes = allowedPhotoTypes;

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `Format de fichier non supporté` },
        { status: 400 }
      );
    }

    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        { success: false, error: `Fichier trop volumineux. Max: ${maxSize / (1024 * 1024)}MB` },
        { status: 400 }
      );
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // ✅ 1. Récupérer les informations de la réservation
    const [reservationData] = await connection.query(
      `SELECT id_reservation,
            date_debut_campagne,
            date_fin_campagne,
            photoCampagneUrl,
            statut,
            date_expiration,
            (date_fin_campagne < CURDATE()) AS campagne_terminee,
            (
                date_expiration IS NOT NULL
                AND DATE(date_expiration) < CURDATE()
                AND LOWER(TRIM(statut)) = 'en attente'
            ) AS attente_expiree
       FROM reservation
       WHERE id_reservation = ?
       FOR UPDATE`,
      [reservationId]
    );

    const reservation = (reservationData as any[])[0];
    if (!reservation) {
      await connection.rollback();
      connection.release();
      return NextResponse.json(
        { success: false, error: 'Réservation non trouvée' },
        { status: 404 }
      );
    }

    // ✅ 2. Récupérer toutes les lignes de réservation (faces) pour cette réservation
    const [lignesData] = await connection.query(
      `SELECT lr.id_ligne, lr.id_face, lr.date_debut, lr.date_fin, f.id_panneau
       FROM ligne_reservation lr
       JOIN face f ON lr.id_face = f.id_face
       WHERE lr.id_reservation = ?`,
      [reservationId]
    );

    const lignes = lignesData as any[];

    // GDP_SUPERVISEUR_CLIENTS_V1

    const statusNormalise = String(
        reservation.statut || ''
    )
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const statutsInterdits = [
        'annulee',
        'annule',
        'expiree',
        'expire',
        'terminee',
        'termine',
        'cancelled',
        'canceled',
        'expired',
        'completed'
    ];

    if (
        statutsInterdits.includes(statusNormalise) ||
        Number(reservation.campagne_terminee) === 1 ||
        Number(reservation.attente_expiree) === 1
    ) {

        await connection.rollback();
        connection.release();

        return NextResponse.json(
            {
                success: false,
                error: 'Cette reservation est terminee, expiree ou annulee.'
            },
            { status: 409 }
        );
    }

    // ✅ 3. Calculer le retard (nombre de jours entre la date de début et aujourd'hui)
    let retardJours = 0;
     let datesModifiees = false;

    // Les dates contractuelles restent inchangees.
    // Une photo ne doit pas deplacer les autres reservations.



    // ✅ 7. Supprimer l'ancien fichier
    

    // ✅ 8. Créer le dossier et sauvegarder le fichier
    

    // GDP_SUPERVISEUR_AFFICHAGE_V4

    const requestedDate = formData.get('date_affichage');

    if (
        type === 'photo' &&
        requestedDate !== null
    ) {

        const dateAffichage = String(requestedDate);

        const parsedDate = new Date(
            dateAffichage + 'T00:00:00Z'
        );

        const todayKinshasa =
            new Date().toLocaleDateString('sv-SE', {
                timeZone: 'Africa/Kinshasa'
            });

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(dateAffichage) ||
            Number.isNaN(parsedDate.getTime()) ||
            parsedDate.toISOString().slice(0, 10) !== dateAffichage ||
            dateAffichage > todayKinshasa
        ) {

            await connection.rollback();
            connection.release();

            return NextResponse.json(
                {
                    success: false,
                    error: 'Date affichage invalide.'
                },
                { status: 400 }
            );
        }

        const [periodRows] = await connection.query(
            `SELECT
                DATE_FORMAT(
                    date_debut_campagne,
                    '%Y-%m-%d'
                ) AS debut,

                DATE_FORMAT(
                    date_fin_campagne,
                    '%Y-%m-%d'
                ) AS fin,

                DATEDIFF(
                    ?,
                    date_debut_campagne
                ) AS retard

              FROM reservation
              WHERE id_reservation = ?
              FOR UPDATE`,
            [dateAffichage, reservationId]
        );

        const periode = (periodRows as any[])[0];

        if (
            !periode?.debut ||
            !periode?.fin ||
            periode.fin < periode.debut ||
            periode.retard === null ||
            !Number.isSafeInteger(Number(periode.retard)) ||
            Number(periode.retard) < 0 ||
            lignes.length === 0
        ) {

            await connection.rollback();
            connection.release();

            return NextResponse.json(
                {
                    success: false,
                    error: 'La periode selectionnee est invalide.'
                },
                { status: 400 }
            );
        }

        retardJours = Number(periode.retard);

        const ids = Array.from(
            new Set<number>(
                lignes.map(l => Number(l.id_face))
            )
        ).sort((a, b) => a - b);

        for (const id of ids) {

            await connection.query(
                'SELECT id_face FROM face WHERE id_face = ? FOR UPDATE',
                [id]
            );
        }

        if (retardJours > 0) {

            const [conflicts] = await connection.query(
                `SELECT
                    a.id_face,
                    b.id_ligne,
                    rb.numero_commande

                  FROM ligne_reservation a

                  JOIN ligne_reservation b
                    ON b.id_face = a.id_face
                    AND b.id_reservation != a.id_reservation

                  JOIN reservation rb
                    ON rb.id_reservation = b.id_reservation

                  WHERE a.id_reservation = ?

                    AND b.date_debut <= DATE_ADD(
                        a.date_fin,
                        INTERVAL ? DAY
                    )

                    AND b.date_fin >= DATE_ADD(
                        a.date_debut,
                        INTERVAL ? DAY
                    )

                    AND UPPER(TRIM(COALESCE(rb.statut, '')))
                        NOT IN (
                            'ANNULEE', 'ANNULE',
                            'ANNULÉE', 'ANNULÉ',
                            'EXPIREE', 'EXPIRÉE',
                            'CANCELLED', 'CANCELED', 'EXPIRED'
                        )

                    AND UPPER(TRIM(COALESCE(b.statut_diffusion, '')))
                        NOT IN (
                            'ANNULEE', 'ANNULE',
                            'ANNULÉE', 'ANNULÉ',
                            'EXPIREE', 'EXPIRÉE',
                            'CANCELLED', 'CANCELED', 'EXPIRED'
                        )

                  LIMIT 1
                  FOR UPDATE`,

                [
                    reservationId,
                    retardJours,
                    retardJours
                ]
            );

            const [internalConflicts] =
                await connection.query(
                    `SELECT a.id_ligne

                      FROM ligne_reservation a

                      JOIN ligne_reservation b
                        ON a.id_face = b.id_face
                        AND a.id_ligne < b.id_ligne
                        AND a.id_reservation = b.id_reservation

                      WHERE a.id_reservation = ?
                        AND a.date_debut <= b.date_fin
                        AND a.date_fin >= b.date_debut

                      LIMIT 1
                      FOR UPDATE`,

                    [reservationId]
                );

            if (
                (conflicts as any[]).length > 0 ||
                (internalConflicts as any[]).length > 0
            ) {

                await connection.rollback();
                connection.release();

                return NextResponse.json(
                    {
                        success: false,
                        error:
                            'Report impossible : la face est deja reservee sur la nouvelle periode.'
                    },
                    { status: 409 }
                );
            }

            await connection.query(
                `UPDATE reservation

                  SET date_debut_campagne = DATE_ADD(
                        date_debut_campagne,
                        INTERVAL ? DAY
                      ),

                      date_fin_campagne = DATE_ADD(
                        date_fin_campagne,
                        INTERVAL ? DAY
                      ),

                      updated_at = NOW()

                  WHERE id_reservation = ?`,

                [
                    retardJours,
                    retardJours,
                    reservationId
                ]
            );

            await connection.query(
                `UPDATE ligne_reservation

                  SET date_debut = DATE_ADD(
                        date_debut,
                        INTERVAL ? DAY
                      ),

                      date_fin = DATE_ADD(
                        date_fin,
                        INTERVAL ? DAY
                      ),

                      updated_at = NOW()

                  WHERE id_reservation = ?`,

                [
                    retardJours,
                    retardJours,
                    reservationId
                ]
            );

            datesModifiees = true;
        }
    }

    const uploadDir = path.join(
        process.cwd(),
        'public',
        'uploads',
        'campagnes'
    );
    await mkdir(uploadDir, { recursive: true });

    const timestamp = Date.now();
    const extension = file.name.split('.').pop();
    const dateStr = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `campagne_${reservationId}_${dateStr}.${extension}`;
    const filePath = path.join(uploadDir, fileName);
    const fileUrl = `/uploads/campagnes/${fileName}`;

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);
    console.log('✅ Fichier sauvegardé:', fileName);

    // ✅ 9. Mettre à jour la base de données avec les métadonnées
    await connection.query(
      `UPDATE reservation 
       SET photoCampagneUrl = ?, 
           updated_at = NOW(),
           photo_metadata = ?,
           photo_latitude = ?,
           photo_longitude = ?
       WHERE id_reservation = ?`,
      [
        fileUrl,
        JSON.stringify({
          fileName,
          captureDate,
          captureTime,
          latitude,
          longitude,
          accuracy,
          type,
          size: file.size,
          mimeType: file.type
        }),
        latitude,
        longitude,
        reservationId
      ]
    );

    // Activation uniquement apres sauvegarde effective de la photo.

    if (
        type === 'photo' &&
        statusNormalise === 'en attente'
    ) {

        // Verifier que toutes les faces sont libres
        // de conflits avec les autres reservations.

        const faceIds = Array.from(
            new Set<number>(
                lignes.map(
                    ligne => Number(ligne.id_face)
                )
            )
        ).sort((a, b) => a - b);

        for (const faceId of faceIds) {

            await connection.query(
                'SELECT id_face FROM face WHERE id_face = ? FOR UPDATE',
                [faceId]
            );
        }

        const [conflicts] = await connection.query(
            `SELECT a.id_ligne
              FROM ligne_reservation a
              INNER JOIN ligne_reservation b
                ON a.id_face = b.id_face
                AND a.id_ligne != b.id_ligne
              INNER JOIN reservation rb
                ON rb.id_reservation = b.id_reservation
              WHERE a.id_reservation = ?
                AND (
                    b.id_reservation != a.id_reservation
                    OR a.id_ligne < b.id_ligne
                )
                AND a.date_debut <= b.date_fin
                AND a.date_fin >= b.date_debut
                AND UPPER(TRIM(COALESCE(rb.statut, '')))
                    NOT IN (
                        'ANNULEE',
                        'ANNULÉE',
                        'ANNULE',
                        'ANNULÉ',
                        'EXPIREE',
                        'EXPIRÉE',
                        'CANCELLED',
                        'CANCELED',
                        'EXPIRED'
                    )
                AND UPPER(TRIM(COALESCE(b.statut_diffusion, '')))
                    NOT IN (
                        'ANNULEE',
                        'ANNULÉE',
                        'ANNULE',
                        'ANNULÉ',
                        'EXPIREE',
                        'EXPIRÉE',
                        'CANCELLED',
                        'CANCELED',
                        'EXPIRED'
                    )
              LIMIT 1
              FOR UPDATE`,
            [reservationId]
        );

        if ((conflicts as any[]).length > 0) {

            await connection.rollback();
            connection.release();

            // Supprimer la nouvelle photo non validee.
            await unlink(filePath).catch(() => {});

            return NextResponse.json(
                {
                    success: false,
                    error: 'Activation impossible : chevauchement de reservations sur une meme face.'
                },
                { status: 409 }
            );
        }

        await connection.query(
            `UPDATE reservation
              SET statut = 'ACTIVE',
                  updated_at = NOW()
              WHERE id_reservation = ?
                AND LOWER(TRIM(statut)) = 'en attente'`,
            [reservationId]
        );

        await connection.query(
            `UPDATE ligne_reservation
              SET statut_diffusion = 'ACTIVE',
                  updated_at = NOW()
              WHERE id_reservation = ?
                AND LOWER(TRIM(statut_diffusion)) = 'en attente'`,
            [reservationId]
        );

    }

        // GDP_PHOTO_NOTIFICATION_V82

    const photoNotificationTitle =
      reservation.photoCampagneUrl
        ? 'Photo de campagne remplacee'
        : 'Nouvelle photo de campagne';

    await connection.execute(
      `INSERT INTO notifications (
          id_utilisateur,
          type,
          titre,
          message,
          lien,
          est_lu,
          cree_le
       )
       SELECT DISTINCT
          u.id_user,
          'campaign_photo_uploaded',
          ?,
          CONCAT(
            ?,
            ' | Commande : ',
            COALESCE(r.numero_commande, ''),
            ' | Client : ',
            COALESCE(c.raison_sociale, '')
          ),
          NULL,
          0,
          NOW()
       FROM reservation r
       LEFT JOIN client c
          ON c.id_client = r.id_client
       INNER JOIN user u
          ON u.actif = 1
       INNER JOIN profil p
          ON p.id_profil = u.id_profil
       WHERE r.id_reservation = ?
         AND (
           u.id_user = r.id_commercial
           OR UPPER(TRIM(p.code)) IN (
             'ADMIN',
             'ADMIN_SYSTEM',
             'SUPER_ADMIN'
           )
         )`,
      [
        photoNotificationTitle,
        photoNotificationTitle,
        reservationId
      ]
    );

    await connection.commit();
    connection.release();
    connection = undefined;

    const oldPhotoUrl = reservation.photoCampagneUrl;
    if (oldPhotoUrl) {
      try {
        const fileName = oldPhotoUrl.split('/').pop();
        if (fileName) {
          const filePath = path.join(process.cwd(), 'public', 'uploads', 'campagnes', fileName);
          if (existsSync(filePath)) {
            await unlink(filePath);
            console.log('✅ Ancien fichier supprimé:', fileName);
          }
        }
      } catch (error) {
        console.warn('⚠️ Erreur suppression ancien fichier:', error);
      }
    }

    // ✅ 10. Récupérer les infos mises à jour
    const [updated] = await pool.query(
      `SELECT id_reservation, photoCampagneUrl, date_debut_campagne, date_fin_campagne, numero_commande, statut 
       FROM reservation WHERE id_reservation = ?`,
      [reservationId]
    );

    return NextResponse.json({
      success: true,
      message: `${'Photo'} uploadée avec succès`,
      data: (updated as any[])[0],
      metadata: {
        fileName,
        fileUrl,
        captureDate,
        captureTime,
        latitude,
        longitude,
        timestamp
      },
      datesModifiees: datesModifiees,
      retardJours: retardJours,
      messageDates: datesModifiees 
        ? `Les dates ont été décalées de ${retardJours} jours en raison du retard.` 
        : 'Aucun décalage de dates nécessaire.'
    });

  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    console.error('❌ Erreur upload:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors de l\'upload du fichier: ' + (error as Error).message },
      { status: 500 }
    );
  }
}

export const POST = withGdpAudit(gdpAuditInternal_POST);
