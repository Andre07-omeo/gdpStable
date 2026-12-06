
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { withGdpAudit } from "@/lib/gdpAudit";
﻿// src/app/api/panneaux/route.ts

import { NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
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

 async function gdpAuditInternal_GET() {
  let connection:
        Awaited<ReturnType<typeof pool.getConnection>>
        | undefined;

    try {
    connection = await pool.getConnection();
    
    // ✅ Récupérer tous les panneaux avec SQL brut
    const [panneaux] = await connection.query(`
      SELECT 
        id_panneau,
        nom,
        adresse,
        latitude,
        longitude,
        etat,
        commune,
        province,
        ville,
        date_probleme,
        raison_probleme,
        dimension,
        created_at,
        updated_at
      FROM panneau
      ORDER BY nom
    `);

    // ✅ Récupérer les faces pour chaque panneau
    const [faces] = await connection.query(`
      SELECT
        f.id_face,
        f.id_panneau,
        f.id_type_face,
        f.orientation,
        f.est_active,
        f.a_probleme,
        f.raison_probleme,
        f.date_probleme,
        f.created_at,
        f.updated_at,
        tf.libelle AS type_face_libelle,
        tf.hauteur_cm,
        tf.largeur_cm,
        tf.est_scroller
      FROM face f
      LEFT JOIN type_face tf
        ON tf.id_type_face = f.id_type_face
    `);

    

    // ✅ Grouper les faces par panneau
    const facesByPanneau = (faces as any[]).reduce((acc, face) => {
      if (!acc[face.id_panneau]) {
        acc[face.id_panneau] = [];
      }
      acc[face.id_panneau].push({
        id_face: face.id_face,
        id_panneau: face.id_panneau,
        id_type_face: face.id_type_face,

        type_face: face.type_face_libelle || null,

        type_face_libelle: face.type_face_libelle || null,

        hauteur_cm: face.hauteur_cm != null
            ? Number(face.hauteur_cm)
            : null,

        largeur_cm: face.largeur_cm != null
            ? Number(face.largeur_cm)
            : null,

        est_scroller: face.est_scroller,
        orientation: face.orientation,
        est_active: face.est_active === 1,
        a_probleme: face.a_probleme === 1,
        raison_probleme: face.raison_probleme,
        date_probleme: face.date_probleme,
        created_at: face.created_at,
        updated_at: face.updated_at
      });
      return acc;
    }, {});

    // ✅ Formater la réponse
    
    // GDP_TRONCON_FIX_V2
    const [gdpLocationRowsV2] = await connection.query(`
        SELECT
            p.id_panneau,
            p.commune_id,
            c.nom AS troncon_nom
        FROM panneau p
        LEFT JOIN commune c
            ON c.id_commune = p.commune_id
    `);

    const gdpLocationMapV2 = new Map<
        number,
        {
            commune_id: number | null;
            troncon_nom: string | null;
        }
    >();

    for (const row of gdpLocationRowsV2 as any[]) {

        gdpLocationMapV2.set(
            Number(row.id_panneau),
            {
                commune_id:
                    row.commune_id == null
                        ? null
                        : Number(row.commune_id),

                troncon_nom:
                    row.troncon_nom || null,
            }
        );
    }

    const formatted = (panneaux as any[]).map((p) => ({
        ...{
            commune_id:
                gdpLocationMapV2.get(
                    Number(p.id_panneau)
                )?.commune_id ?? null,

            troncon_nom:
                gdpLocationMapV2.get(
                    Number(p.id_panneau)
                )?.troncon_nom ?? null,
        },

      id_panneau: p.id_panneau,
      idPan: p.nom || `Panneau #${p.id_panneau}`,
      nom: p.nom || 'Sans nom',
      adresse: p.adresse || 'Adresse non définie',
      latitude: Number(p.latitude) || 0,
      longitude: Number(p.longitude) || 0,
      etat: p.etat || 'Actif',
      commune: p.commune || '',
      province: p.province || '',
      ville: p.ville || '',
      dimension: p.dimension || null,

      nbFaces: facesByPanneau[p.id_panneau]?.length || 0,
      faces: facesByPanneau[p.id_panneau] || [],
      raison_probleme: p.raison_probleme,
      date_probleme: p.date_probleme,
      created_at: p.created_at,
      updated_at: p.updated_at
    }));

    console.log(`✅ ${formatted.length} panneaux chargés`);
    return NextResponse.json(formatted);
  } catch (error) {
    console.error('❌ Erreur GET /api/panneaux:', error);
    return NextResponse.json(
      { error: 'Erreur lors du chargement des panneaux' },
      { status: 500 }
    );
  } finally {

        connection?.release();

    }
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
