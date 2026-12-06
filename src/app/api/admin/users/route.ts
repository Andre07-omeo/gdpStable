import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/admin/users/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { checkGdpUsersAccess } from '@/lib/gdpServerSecurity';
import { query } from '@/lib/db';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

const FOUNDER_EMAIL = 'omeongaandre2@gmail.com';

// ============================================
// GET : liste des users
// ============================================
 async function gdpAuditInternal_GET(request: NextRequest) {
  const auth = await checkGdpUsersAccess(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  

  // GDP_ADMIN_PRESENCE_V96

  if (new URL(request.url).searchParams.get('mode') === 'presence') {

    const role = String(auth.profil || '')
      .trim()
      .toUpperCase();

    if (!['ADMIN','SUPER_ADMIN'].includes(role)) {

      return NextResponse.json(
        {
          success: false,
          error: 'Acces presence refuse'
        },
        { status: 403 }
      );
    }

    try {

      const presenceRows = await query(`

        SELECT

          u.id_user AS id,

          u.actif,

          DATE_FORMAT(
            u.derniere_connexion,
            '%d/%m/%Y %H:%i:%s'
          ) AS derniere_connexion,

          DATE_FORMAT(
            s.last_signal,
            '%d/%m/%Y %H:%i:%s'
          ) AS derniere_activite,

          DATE_FORMAT(
            s.last_interaction,
            '%d/%m/%Y %H:%i:%s'
          ) AS derniere_interaction,

          DATE_FORMAT(
            s.last_logout,
            '%d/%m/%Y %H:%i:%s'
          ) AS derniere_deconnexion,

          CASE
            WHEN u.actif = 1
            THEN COALESCE(s.online,0)
            ELSE 0
          END AS en_ligne,

          CASE
            WHEN u.actif = 1
            THEN COALESCE(s.active_now,0)
            ELSE 0
          END AS interaction_active

        FROM user u

        LEFT JOIN (

          SELECT

            id_user,

            MAX(last_activity) AS last_signal,

            MAX(last_interaction) AS last_interaction,

            MAX(disconnected_at) AS last_logout,

            MAX(
              CASE
                WHEN disconnected_at IS NULL
                AND last_activity >=
                    NOW(3) - INTERVAL 60 SECOND
                THEN 1
                ELSE 0
              END
            ) AS online,

            MAX(
              CASE
                WHEN disconnected_at IS NULL
                AND last_activity >=
                    NOW(3) - INTERVAL 60 SECOND
                AND last_interaction >=
                    NOW(3) - INTERVAL 60 SECOND
                THEN 1
                ELSE 0
              END
            ) AS active_now

          FROM user_presence

          GROUP BY id_user

        ) s ON s.id_user = u.id_user

        ORDER BY u.nom ASC

      `) as any[];

      function dateKey(value: string | null) {

        if (!value) return '';

        const parts = value.split(' ');
        const date = parts[0].split('/');

        if (date.length !== 3) return '';

        return date[2] +
               date[1] +
               date[0] +
               (parts[1] || '');
      }

      const agents = presenceRows.map(row => {

        const events = [

          {
            date: row.derniere_deconnexion,
            label: 'Dernière déconnexion'
          },

          {
            date: row.derniere_interaction,
            label: 'Dernière activité'
          },

          {
            date: row.derniere_connexion,
            label: 'Dernière connexion connue'
          }

        ].filter(event => !!event.date);

        events.sort((a,b) =>

          dateKey(b.date).localeCompare(
            dateKey(a.date)
          )
        );

        const latest = events[0];

        const enabled =
          Number(row.actif) === 1;

        const online =
          enabled &&
          Number(row.en_ligne) === 1;

        const active =
          online &&
          Number(row.interaction_active) === 1;

        return {

          ...row,

          id: Number(row.id),

          en_ligne: online,

          interaction_active: active,

          dernier_evenement:
            latest?.date || null,

          dernier_evenement_libelle:
            latest?.label ||
            'Aucune donnée enregistrée',

          etat_presence:
            !enabled
              ? 'DESACTIVE'
              : !online
                ? 'HORS_LIGNE'
                : active
                  ? 'EN_LIGNE'
                  : 'INACTIF'
        };

      });

      return NextResponse.json(
        {
          success: true,
          total: agents.length,
          agents
        },
        {
          headers: {
            'Cache-Control': 'no-store'
          }
        }
      );

    } catch(error) {

      console.error(
        '[ADMIN PRESENCE V96]',
        error
      );

      return NextResponse.json(
        {
          success: false,
          error: 'Erreur de recuperation de presence'
        },
        { status: 500 }
      );
    }
  }


  const users = await query(
    `SELECT
        u.id_user,
        u.id_profil,
        u.id_manager,
        u.nom,
        u.prenom,
        u.email,
        u.telephone,
        u.fonction,
        u.adresse,
        u.code_postal,
        u.ville_nom,
        u.departement,
        u.sexe,
        u.zone_travail,
        u.zone_niveau,
        u.province_id,
        u.ville_id,
        u.commune_id,
        u.actif,
        u.derniere_connexion,
        u.created_at,
        u.updated_at, p.code as profil_code, p.libelle as profil_libelle
     FROM user u
     LEFT JOIN profil p ON u.id_profil = p.id_profil
     ORDER BY u.nom ASC`
  );

  return NextResponse.json(users);
}

// ============================================
// POST : créer un user
// ============================================
 async function gdpAuditInternal_POST(request: NextRequest) {
  const auth = await checkGdpUsersAccess(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();

  // ✅ auth.email et auth.profil (pas auth.decoded.xxx)
  const isFounder = String(auth.email || '').toLowerCase() === FOUNDER_EMAIL;
  const isSuperAdmin = String(auth.profil || '').toUpperCase() === 'SUPER_ADMIN';

  const roleRows = (await query(
    `SELECT code FROM profil WHERE id_profil = ? LIMIT 1`,
    [body.id_profil]
  )) as any[];

  const roleCode = roleRows[0]?.code;

  // Règles :
  // - Seul le fondateur peut attribuer SUPER_ADMIN
  // - Un ADMIN ne peut pas attribuer SUPER_ADMIN ni ADMIN
  if (roleCode === 'SUPER_ADMIN' && !isFounder) {
    return NextResponse.json(
      { error: 'Seul le fondateur peut attribuer le rôle SUPER_ADMIN.' },
      { status: 403 }
    );
  }
  if (roleCode === 'ADMIN' && !isSuperAdmin && !isFounder) {
    return NextResponse.json(
      { error: 'Seul un SUPER_ADMIN peut attribuer le rôle ADMIN.' },
      { status: 403 }
    );
  }

  const hashedPassword = await bcrypt.hash(body.password, 10);

  await query(
    `INSERT INTO user (nom, prenom, email, telephone, fonction, adresse, code_postal,
      ville_nom, departement, sexe, id_profil, mot_de_passe_hash,
      zone_travail, zone_niveau, actif, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [
      body.nom, body.prenom, body.email, body.telephone || '',
      body.fonction || 'Agent', body.adresse || '', body.code_postal || '',
      body.ville || '', body.departement || '', body.sexe || 'Non spécifié',
      body.id_profil, hashedPassword,
      body.zone_travail || null, body.zone_niveau || 'National',
      body.actif !== false ? 1 : 0,
    ]
  );

  return NextResponse.json({ success: true });
}

// ============================================
// PUT : modifier
// ============================================
 async function gdpAuditInternal_PUT(request: NextRequest) {
  const auth = await checkGdpUsersAccess(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const { id, ...updates } = body;

  const targetRows = (await query(
    `SELECT u.email, p.code as profil_code
     FROM user u LEFT JOIN profil p ON u.id_profil = p.id_profil
     WHERE u.id_user = ? LIMIT 1`,
    [id]
  )) as any[];

  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
  }

  // ✅ auth.email (pas auth.decoded.email)
  const isFounder = String(auth.email || '').toLowerCase() === FOUNDER_EMAIL;
  const targetIsFounder = String(target.email || '').toLowerCase() === FOUNDER_EMAIL;
  const targetIsSuperAdmin = target.profil_code === 'SUPER_ADMIN';

  if (targetIsFounder && !isFounder) {
    return NextResponse.json(
      { error: 'Ce compte fondateur est protégé.' },
      { status: 403 }
    );
  }
  if (targetIsSuperAdmin && !isFounder) {
    return NextResponse.json(
      { error: 'Seul le fondateur peut modifier un SUPER_ADMIN.' },
      { status: 403 }
    );
  }

  // ... ta logique de mise à jour
  return NextResponse.json({ success: true });
}

// ============================================
// DELETE
// ============================================
 async function gdpAuditInternal_DELETE(request: NextRequest) {
  const auth = await checkGdpUsersAccess(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'ID requis' }, { status: 400 });
  }

  const targetRows = (await query(
    `SELECT u.email, p.code as profil_code
     FROM user u LEFT JOIN profil p ON u.id_profil = p.id_profil
     WHERE u.id_user = ? LIMIT 1`,
    [id]
  )) as any[];

  const target = targetRows[0];
  if (!target) {
    return NextResponse.json({ error: 'Utilisateur introuvable' }, { status: 404 });
  }

  // ✅ auth.email (pas auth.decoded.email)
  const isFounder = String(auth.email || '').toLowerCase() === FOUNDER_EMAIL;
  const targetIsFounder = String(target.email || '').toLowerCase() === FOUNDER_EMAIL;
  const targetIsSuperAdmin = target.profil_code === 'SUPER_ADMIN';

  if (targetIsFounder && !isFounder) {
    return NextResponse.json({ error: 'Fondateur protégé.' }, { status: 403 });
  }
  if (targetIsSuperAdmin && !isFounder) {
    return NextResponse.json({ error: 'SUPER_ADMIN protégé.' }, { status: 403 });
  }

  await query(`DELETE FROM user WHERE id_user = ?`, [id]);
  return NextResponse.json({ success: true });
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
export const POST = withGdpAudit(gdpAuditInternal_POST);
export const PUT = withGdpAudit(gdpAuditInternal_PUT);
export const DELETE = withGdpAudit(gdpAuditInternal_DELETE);
