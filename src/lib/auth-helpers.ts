
// GDP_SUPER_ADMIN_SECURITY_V2

import 'server-only';

import type { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';
import { createHash } from 'crypto';
import { db } from '@/lib/db';
import { getJwtSecret } from '@/lib/jwt-secret';
import type { RowDataPacket } from 'mysql2';

const SUPER_ADMIN_EMAIL =
  'omeongaandre2@gmail.com';

export interface AuthCheckResult {
  ok: boolean;
  error?: string;
  email?: string;
  userId?: number;
  profil?: string;
}

interface AdminRow extends RowDataPacket {
  id_user: number;
  email: string;
  actif: number;
  profil: string;
  revoked: number;
}

export async function requireSuperAdmin(
  req: NextRequest
): Promise<AuthCheckResult> {

  const denied = (): AuthCheckResult => ({
    ok: false,
    error: 'Acces non autorise'
  });

  try {

    const cookieToken =
      req.cookies.get('auth_token')?.value;

    const bearerToken =
      req.headers
        .get('authorization')
        ?.match(/^Bearer\s+([^\s]+)$/i)?.[1];

    if (
      cookieToken &&
      bearerToken &&
      cookieToken !== bearerToken
    ) {
      return denied();
    }

    const token = cookieToken || bearerToken;

    if (!token || token.length > 8192) {
      return denied();
    }

    const secret = getJwtSecret();

    if (!secret) {
      return denied();
    }

    const decoded = jwt.verify(
      token,
      secret,
      {
        algorithms: ['HS256']
      }
    );

    if (
      typeof decoded === 'string' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return denied();
    }

    const userId = Number(
      decoded.id_user ??
      decoded.userId ??
      decoded.id
    );

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      return denied();
    }

    if (
      typeof decoded.email !== 'string' ||
      decoded.email.toLowerCase() !==
        SUPER_ADMIN_EMAIL.toLowerCase()
    ) {
      return denied();
    }

    if (decoded.profil !== 'SUPER_ADMIN') {
      return denied();
    }

    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    const [rows] = await db.execute<AdminRow[]>(
      `SELECT
          u.id_user,
          u.email,
          u.actif,
          p.code AS profil,
          EXISTS(
            SELECT 1
            FROM gdp_revoked_sessions r
            WHERE r.token_hash = ?
          ) AS revoked
        FROM user u
        INNER JOIN profil p
          ON p.id_profil = u.id_profil
        WHERE u.id_user = ?
        LIMIT 1`,
      [tokenHash, userId]
    );

    const user = rows[0];

    if (
      !user ||
      Number(user.actif) !== 1 ||
      Number(user.revoked) !== 0 ||
      user.profil !== 'SUPER_ADMIN' ||
      user.email.toLowerCase() !==
        SUPER_ADMIN_EMAIL.toLowerCase()
    ) {
      return denied();
    }

    return {
      ok: true,
      email: user.email,
      userId: Number(user.id_user),
      profil: user.profil
    };

  } catch {

    // Fail closed : aucune autorisation si
    // JWT invalide ou base indisponible.

    return denied();
  }
}
