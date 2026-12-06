
import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import {
  getAuditPool,
  resolveActor
} from '@/lib/gdpAudit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function reply(data: unknown, status = 200) {

  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store'
    }
  });
}

const quote = (name: string) =>
  String.fromCharCode(96) +
  name.replace(/[^a-zA-Z0-9_]/g, '') +
  String.fromCharCode(96);

async function columns(table: string): Promise<string[]> {

  const [rows]: any = await getAuditPool().query(
    'SHOW COLUMNS FROM ' + quote(table)
  );

  return rows.map((row: any) => String(row.Field));
}

function pick(
  available: string[],
  candidates: string[]
) {
  return candidates.find(name => available.includes(name));
}

// ============================================
// SIGNAL DE PRESENCE AUTHENTIFIE
// ============================================

export async function POST(request: NextRequest) {

  try {

    const actor = await resolveActor(request);

    if (!actor.id) {
      return reply({ error: 'Non autorise' }, 401);
    }

    const secret = process.env.JWT_SECRET;

    if (!secret) {
      return reply({
        error: 'Configuration de session absente'
      }, 500);
    }

    const session =
      request.headers.get('authorization') ||
      request.headers.get('cookie');

    if (!session) {
      return reply({ error: 'Session absente' }, 401);
    }

    // Aucun cookie ou jeton brut dans MySQL.

    const sessionId = createHmac('sha256', secret)
      .update(String(actor.id) + ':' + session)
      .digest('hex');

    // GDP_REAL_ACTIVITY_V93

    const interaction =
      request.headers.get('x-gdp-interaction') === '1';

    await getAuditPool().execute(
      'INSERT INTO user_presence ' +
      '(id_user, session_id, connected_at, last_activity, last_interaction) ' +
      'VALUES (?, ?, NOW(3), NOW(3), IF(? = 1, NOW(3), NULL)) ' +
      'ON DUPLICATE KEY UPDATE ' +
      'last_activity = NOW(3), disconnected_at = NULL, ' +
      'last_interaction = IF(? = 1, NOW(3), last_interaction)',
      [actor.id, sessionId, interaction ? 1 : 0, interaction ? 1 : 0]
    );

    return reply({ success: true });

  } catch {

    console.error('[PRESENCE] Signal non enregistre');

    return reply({
      error: 'Presence indisponible'
    }, 500);
  }
}

// ============================================
// LISTE DES AGENTS POUR DG ET PDG
// ============================================

export async function GET(request: NextRequest) {

  try {

    const actor = await resolveActor(request);

    if (!actor.id) {
      return reply({ error: 'Non autorise' }, 401);
    }

    // GDP_PRESENCE_ROLE_SCOPE_V1

    const actorRole = String(actor.profil || '')
      .trim()
      .toUpperCase();

    const allowedRoles = [
      'DG',
      'PDG',
      'SUPER_ADMIN',
      'ADMIN',
      'ADMIN_SYSTEM',
      'CHEF_COMMERCIAL'
    ];

    if (!allowedRoles.includes(actorRole)) {
      return reply({ error: 'Acces refuse' }, 403);
    }

    const commercialOnly =
      actorRole === 'CHEF_COMMERCIAL';

    const userColumns = await columns('user');
    const profileColumns = await columns('profil');

    const userId = pick(userColumns, [
      'id_user',
      'id_utilisateur',
      'id'
    ]);

    const userProfile = pick(userColumns, [
      'id_profil',
      'profil_id'
    ]);

    const profileId = pick(profileColumns, [
      'id_profil',
      'id'
    ]);

    const profileLabel = pick(profileColumns, [
      'code',
      'libelle',
      'nom',
      'nom_profil',
      'profil',
      'designation'
    ]);

    if (
      !userId ||
      !userProfile ||
      !profileId ||
      !profileLabel
    ) {

      console.error(
        '[PRESENCE] Structure user/profil non reconnue'
      );

      return reply({
        error: 'Structure des profils a verifier'
      }, 500);
    }

    const nameFields = [
      'nom',
      'prenom',
      'postnom'
    ].filter(name => userColumns.includes(name));

    if (nameFields.length === 0) {

      const alternative = pick(userColumns, [
        'nom_complet',
        'full_name',
        'name',
        'username',
        'email'
      ]);

      if (alternative) nameFields.push(alternative);
    }

    const nameExpression = nameFields.length
      ? "CONCAT_WS(' ', " +
        nameFields.map(name => 'u.' + quote(name)).join(', ') +
        ')'
      : "CONCAT('Agent #', u." + quote(userId) + ')';

    const uid = 'u.' + quote(userId);

    if (commercialOnly && !profileColumns.includes('code')) {
      return reply({
        error: 'Code du profil introuvable'
      }, 500);
    }

    const scopeParams: string[] = commercialOnly
      ? ['COMMERCIAL']
      : [];

    const sql = [
      'SELECT',
      uid + ' AS id,',
      nameExpression + ' AS nom,',
      'p.' + quote(profileLabel) + ' AS profil,',

      "DATE_FORMAT(u.derniere_connexion, '%d/%m/%Y %H:%i:%s') AS derniere_connexion,",

      "(SELECT DATE_FORMAT(MAX(s.last_activity), '%d/%m/%Y %H:%i:%s')",
      'FROM user_presence s',
      'WHERE s.id_user = ' + uid,
      ') AS derniere_activite,',

      "(SELECT DATE_FORMAT(MAX(s.last_interaction), '%d/%m/%Y %H:%i:%s')",
      'FROM user_presence s',
      'WHERE s.id_user = ' + uid,
      ') AS derniere_interaction,',

      "(SELECT DATE_FORMAT(MAX(s.disconnected_at), '%d/%m/%Y %H:%i:%s')",
      'FROM user_presence s',
      'WHERE s.id_user = ' + uid,
      ') AS derniere_deconnexion,',

      "DATE_FORMAT(GREATEST(",
      "COALESCE(u.derniere_connexion, '1000-01-01'),",
      "COALESCE((SELECT MAX(s.last_interaction) FROM user_presence s WHERE s.id_user = " + uid + "), '1000-01-01'),",
      "COALESCE((SELECT MAX(s.disconnected_at) FROM user_presence s WHERE s.id_user = " + uid + "), '1000-01-01')",
      "), '%d/%m/%Y %H:%i:%s') AS dernier_evenement,",

      "CASE",
      "WHEN EXISTS (SELECT 1 FROM user_presence s WHERE s.id_user = " + uid,
      "AND s.last_interaction IS NOT NULL) THEN 1",
      "ELSE 0 END AS activite_enregistree,",

      'EXISTS (SELECT 1 FROM user_presence s',
      'WHERE s.id_user = ' + uid,
      'AND s.disconnected_at IS NULL',
      'AND s.last_activity >= NOW(3) - INTERVAL 60 SECOND',
      'AND s.last_interaction >= NOW(3) - INTERVAL 60 SECOND',
      ') AS interaction_active,',

      'EXISTS (SELECT 1 FROM user_presence s',
      'WHERE s.id_user = ' + uid,
      'AND s.disconnected_at IS NULL',
      'AND s.last_activity >= NOW(3) - INTERVAL 60 SECOND',
      ') AS en_ligne',

      'FROM ' + quote('user') + ' u',
      'INNER JOIN ' + quote('profil') + ' p',
      'ON u.' + quote(userProfile),
      '= p.' + quote(profileId),

      

      commercialOnly
        ? 'WHERE p.' + quote('code') + ' = ?'
        : '',

      'ORDER BY en_ligne DESC, nom ASC'

    ].join(' ');

    const [rows] = await getAuditPool().execute(
      sql,
      scopeParams
    );

    return reply({
      success: true,
      agents: (rows as any[]).map(row => {

        // GDP_PRESENCE_SOURCE_V94

        const connection = row.derniere_connexion;
        const interaction = row.derniere_interaction;
        const logout = row.derniere_deconnexion;

        function dateKey(value: string | null) {

          if (!value) return '';

          const match = value.match(
            /^([0-9]{2})\/([0-9]{2})\/([0-9]{4}) (.*)$/
          );

          return match
            ? match[3] + match[2] + match[1] + match[4]
            : '';
        }

        const events = [

          {
            date: connection,
            label: 'Derniere connexion connue'
          },

          {
            date: interaction,
            label: 'Derniere activite'
          },

          {
            date: logout,
            label: 'Derniere deconnexion'
          }

        ].filter(event => !!event.date);

        events.sort(
          (a,b) =>
            dateKey(b.date).localeCompare(dateKey(a.date))
        );

        const latest = events[0];

        return {

          ...row,

          dernier_evenement:
            latest?.date || null,

          dernier_evenement_libelle:
            latest?.label || 'Aucune donnee disponible',

          navigateur_present:
            Number(row.en_ligne) === 1,

          interaction_active:
            Number(row.interaction_active) === 1,

          etat_presence:
            Number(row.en_ligne) !== 1
              ? 'HORS_LIGNE'
              : Number(row.interaction_active) === 1
                ? 'EN_LIGNE'
                : 'INACTIF'

        };

      })
    });

  } catch {

    console.error('[PRESENCE] Liste indisponible');

    return reply({
      error: 'Impossible de charger les agents'
    }, 500);
  }
}
