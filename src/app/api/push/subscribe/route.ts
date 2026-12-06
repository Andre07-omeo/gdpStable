
import { getGdpSharedPool } from '@/lib/gdpSharedPool';
import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import mysql from 'mysql2/promise';
import { createHash } from 'crypto';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const pool = getGdpSharedPool({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'gestion_panneaux_pro',
  connectionLimit: 3
});

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

async function getActor(request: NextRequest) {

  const token = request.cookies.get('auth_token')?.value;

  if (!token || !process.env.JWT_SECRET) return null;

  try {

    const decoded: any = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const id = Number(
      decoded.id_user ?? decoded.userId ?? decoded.id
    );

    if (!Number.isSafeInteger(id) || id <= 0) return null;

    const [rows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT id_user FROM user WHERE id_user = ? AND actif = 1',
      [id]
    );

    return rows.length
      ? { id, sessionHash: hash(token) }
      : null;

  } catch {
    return null;
  }
}

function validEndpoint(value: string) {

  try {

    const url = new URL(value);

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port
    ) return false;

    const host = url.hostname.toLowerCase();

    return (
      host === 'fcm.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' ||
      host === 'push.services.mozilla.com' ||
      host === 'web.push.apple.com' ||
      host.endsWith('.push.apple.com') ||
      host.endsWith('.notify.windows.com')
    );

  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {

  const actor = await getActor(request);

  if (!actor) {
    return NextResponse.json(
      { error: 'Non authentifie' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    publicKey: process.env.VAPID_PUBLIC_KEY || null
  });
}

// GDP_PUSH_STABLE_V3

async function saveSubscriptionWithRetry(
    operation: () => Promise<void>
) {

    for (let attempt = 0; attempt < 4; attempt++) {

        try {

            await operation();
            return;

        } catch (error: any) {

            const retryable = [
                'ER_LOCK_DEADLOCK',
                'ER_LOCK_WAIT_TIMEOUT',
                'ER_DUP_ENTRY'
            ].includes(error?.code);

            if (!retryable || attempt === 3) {
                throw error;
            }

            await new Promise(resolve =>
                setTimeout(
                    resolve,
                    150 * Math.pow(2, attempt) +
                    Math.floor(Math.random() * 100)
                )
            );
        }
    }
}

export async function POST(request: NextRequest) {

  const actor = await getActor(request);

  if (!actor) {
    return NextResponse.json(
      { error: 'Non authentifie' },
      { status: 401 }
    );
  }

  const origin = request.headers.get('origin');

  if (origin && origin !== request.nextUrl.origin) {

    const forwardedHost = request.headers.get('x-forwarded-host');

    if (!forwardedHost || new URL(origin).host !== forwardedHost) {
      return NextResponse.json(
        { error: 'Origine invalide' },
        { status: 403 }
      );
    }
  }

  try {

    const body = await request.json();

    const endpoint = String(body.endpoint || '');
    const p256dh = String(body.keys?.p256dh || '');
    const auth = String(body.keys?.auth || '');

    if (
      !validEndpoint(endpoint) ||
      endpoint.length > 4096 ||
      !/^[A-Za-z0-9_-]{87}$/.test(p256dh) ||
      !/^[A-Za-z0-9_-]{22}$/.test(auth)
    ) {
      return NextResponse.json(
        { error: 'Abonnement invalide' },
        { status: 400 }
      );
    }

    await saveSubscriptionWithRetry(async () => {

    const connection = await pool.getConnection();

    try {

      await connection.beginTransaction();

      const [existing] =
        await connection.query<mysql.RowDataPacket[]>(
          'SELECT id_subscription, id_user FROM push_subscriptions WHERE endpoint_hash = ? FOR UPDATE',
          [hash(endpoint)]
        );

      if (
        existing.length &&
        Number(existing[0].id_user) !== actor.id
      ) {

        await connection.execute(
          'DELETE FROM push_deliveries WHERE id_subscription = ?',
          [existing[0].id_subscription]
        );
      }

      await connection.execute(
        `INSERT INTO push_subscriptions
         (
           id_user, endpoint, endpoint_hash,
           p256dh, auth, session_hash,
           appareil, actif
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE
           id_user = VALUES(id_user),
           endpoint = VALUES(endpoint),
           p256dh = VALUES(p256dh),
           auth = VALUES(auth),
           session_hash = VALUES(session_hash),
           appareil = VALUES(appareil),
           actif = 1`,
        [
          actor.id,
          endpoint,
          hash(endpoint),
          p256dh,
          auth,
          actor.sessionHash,
          (request.headers.get('user-agent') || '').slice(0, 255)
        ]
      );

      await connection.commit();

    } catch (error) {

      await connection.rollback();
      throw error;

    } finally {

      connection.release();
    }

    });

    return NextResponse.json(
        { success: true },
        {
            headers: {
                'Cache-Control': 'private, no-store'
            }
        }
    );

  } catch (error: any) {

    const code = String(
        error?.code || error?.name || 'UNKNOWN'
    );

    console.error(
        '[GDP PUSH] Enregistrement impossible :',
        code
    );

    return NextResponse.json(
      { error: 'Impossible d enregistrer cet appareil' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {

  const actor = await getActor(request);

  if (!actor) {
    return NextResponse.json(
      { error: 'Non authentifie' },
      { status: 401 }
    );
  }

  await pool.execute(
    `UPDATE push_subscriptions
     SET actif = 0
     WHERE id_user = ? AND session_hash = ?`,
    [actor.id, actor.sessionHash]
  );

  return NextResponse.json({ success: true });
}