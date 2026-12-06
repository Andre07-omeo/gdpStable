
import { getGdpSharedPool } from '@/lib/gdpSharedPool';

import 'server-only';
import mysql from 'mysql2/promise';

let auditPool: ReturnType<typeof mysql.createPool> | undefined;

export function getAuditPool() {

  if (!auditPool) {

    auditPool = getGdpSharedPool({
      host: process.env.MYSQL_HOST || '127.0.0.1',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE,
      waitForConnections: true,
      connectionLimit: 3
    });

  }

  return auditPool;
}

type AuditActor = {
  id: number | null;
  profil: string | null;
};

type AuditEvent = {
  actor: AuditActor;
  action: string;
  entite: string;
  idEntite?: string | null;
  resultat: string;
  description?: string;
};

export async function writeGdpAudit(event: AuditEvent) {

  await getAuditPool().execute(
    'INSERT INTO audit_log ' +
    '(id_user, profil, action, entite, id_entite, resultat, description) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      event.actor.id,
      event.actor.profil,
      event.action.slice(0, 100),
      event.entite.slice(0, 100),
      event.idEntite?.slice(0, 100) || null,
      event.resultat.slice(0, 30),
      event.description?.slice(0, 2000) || null
    ]
  );
}

function extractActor(data: any): AuditActor {

  const user =
    data?.user ||
    data?.data?.user ||
    data?.data ||
    data;

  const rawId = Number(
    user?.id_user ?? user?.id ?? user?.userId ?? 0
  );

  return {
    id: Number.isSafeInteger(rawId) && rawId > 0
      ? rawId
      : null,

    profil: typeof user?.profil === 'string'
      ? user.profil.slice(0, 80)
      : null
  };
}

export async function resolveActor(request: Request): Promise<AuditActor> {

  const anonymous = {
    id: null,
    profil: null
  };

  try {

    const incoming = new URL(request.url);

    // Utiliser exclusivement le serveur local.
    const origin =
      process.env.GDP_INTERNAL_ORIGIN ||
      'http://127.0.0.1:3000';

    const headers = new Headers();

    for (const key of ['cookie', 'authorization']) {

      const value = request.headers.get(key);

      if (value) headers.set(key, value);
    }

    const response = await fetch(
      new URL('/api/auth/me', origin),
      {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(5000)
      }
    );

    if (!response.ok) return anonymous;

    return extractActor(await response.json());

  } catch {

    return anonymous;
  }
}

function getAction(method: string, pathname: string) {

  if (/\/login\/?$/.test(pathname)) return 'CONNEXION';
  if (/\/logout\/?$/.test(pathname)) return 'DECONNEXION';
  if (/\/valider\/?$/.test(pathname)) return 'VALIDATION';
  if (/\/modifier\/?$/.test(pathname)) return 'MODIFICATION';
  if (/\/prolonger\/?$/.test(pathname)) return 'PROLONGATION';
  if (/\/annuler\/?$/.test(pathname)) return 'ANNULATION';
  if (/\/upload\/?$/.test(pathname)) return 'AJOUT_FICHIER';

  const actions: Record<string, string> = {
    GET: 'CONSULTATION',
    POST: 'OPERATION',
    PUT: 'MODIFICATION',
    PATCH: 'MODIFICATION',
    DELETE: 'SUPPRESSION',
    HEAD: 'CONSULTATION',
    OPTIONS: 'OPTIONS'
  };

  return actions[method] || method;
}

function getEntity(pathname: string): string {

  const parts = pathname.split('/').filter(Boolean);

  const moduleName = parts.find(part =>
    [
      'reservations',
      'panneaux',
      'faces',
      'facture',
      'factures',
      'clients',
      'users',
      'notifications',
      'auth',
      'agents',
      'superviseurs'
    ].includes(part)
  );

  return moduleName || parts[1] || 'SYSTEME';
}

async function safeAudit(event: AuditEvent) {

  try {

    await writeGdpAudit(event);

  } catch {

    // Ne jamais journaliser les secrets ou le corps des requetes.
    console.error('[GDP AUDIT] Echec de journalisation.');
  }
}



async function notifySupervisorActionV4(
    actorId: number,
    action: string,
    entity: string
) {

    try {

        await getAuditPool().execute(
            `INSERT INTO notifications (
                id_utilisateur,
                type,
                titre,
                message,
                lien,
                est_lu,
                cree_le
              )

              SELECT
                u.id_user,
                'supervisor_action',
                ?,
                ?,
                '/dashboard',
                0,
                NOW()

              FROM user u

              WHERE u.actif = 1

                AND EXISTS (
                    SELECT 1

                    FROM user a

                    JOIN profil p
                      ON p.id_profil = a.id_profil

                    WHERE a.id_user = ?
                      AND a.actif = 1
                      AND UPPER(p.code) = 'SUPERVISEUR'
                )`,

            [
                'GDP - Action du superviseur',
                ('Operation : ' + action +
                 ' | Module : ' + entity).slice(0, 500),
                actorId
            ]
        );

    } catch (error) {

        console.error(
            '[GDP NOTIFICATIONS] Diffusion superviseur echouee.',
            error
        );
    }
}

export function withGdpAudit<
  F extends (...args: any[]) => any
>(handler: F): F {

  const wrapped = async (...args: any[]) => {

    const request = args[0] as Request;

    if (!request?.url || !request?.headers) {
      return await handler(...args);
    }

    const pathname = new URL(request.url).pathname;
    const method = request.method.toUpperCase();

    // Ne pas provoquer de recursion lors de la
    // resolution de l'utilisateur authentifie.
    if (
      pathname === '/api/auth/me' ||
      pathname === '/api/audit/events'
    ) {
      return await handler(...args);
    }

    const startedAt = Date.now();

    let actor = await resolveActor(request);

    const action = getAction(method, pathname);
    const entite = getEntity(pathname);

    const idEntite =
      pathname.split('/').find(value => /^\d+$/.test(value))
      || null;

    try {

      const response = await handler(...args);

      const status =
        response instanceof Response
          ? response.status
          : 200;

      // Lors d'une connexion, le cookie precedent
      // n'identifie pas encore le nouvel utilisateur.
      if (
        action === 'CONNEXION' &&
        response instanceof Response &&
        response.ok
      ) {
        try {

          const data = await response.clone().json();

          const loginActor = extractActor(data);

          if (loginActor.id) actor = loginActor;

        } catch {}
      }

      const resultat =
        status === 401 || status === 403
          ? 'REFUSE'
          : status >= 400
            ? 'ECHEC'
            : 'SUCCESS';

      await safeAudit({
        actor,
        action,
        entite,
        idEntite,
        resultat,
        description: JSON.stringify({
          methode: method,
          route: pathname,
          statut_http: status,
          duree_ms: Date.now() - startedAt
        })
      });



      if (
          actor.id &&
          status >= 200 &&
          status < 300 &&
          ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
          !/^\/api\/(auth|push|audit)(\/|$)/i.test(pathname) &&
          !/\/notifications?(\/|$)/i.test(pathname)
      ) {

          let operationReussie = true;

          if (
              response instanceof Response &&
              response.headers.get('content-type')
                  ?.includes('application/json')
          ) {

              try {

                  const result =
                      await response.clone().json();

                  operationReussie =
                      result?.success !== false &&
                      result?.ok !== false &&
                      !result?.error;

              } catch {
                  operationReussie = false;
              }
          }

          if (operationReussie) {

              await notifySupervisorActionV4(
                  actor.id,
                  action,
                  entite
              );
          }
      }

      return response;

    } catch (error) {

      await safeAudit({
        actor,
        action,
        entite,
        idEntite,
        resultat: 'ERREUR',
        description: JSON.stringify({
          methode: method,
          route: pathname,
          duree_ms: Date.now() - startedAt
        })
      });

      throw error;
    }
  };

  return wrapped as F;
}
