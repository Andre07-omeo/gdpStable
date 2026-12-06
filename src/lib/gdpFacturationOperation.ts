
import 'server-only';

import type { PoolConnection } from 'mysql2/promise';
import type { NextRequest } from 'next/server';

import jwt from 'jsonwebtoken';

import { getJwtSecret } from '@/lib/jwt-secret';

export function gdpBillingActor(
  request: NextRequest
): number | null {

  try {

    const token =
      request.cookies.get('auth_token')?.value ||
      request.headers.get('Authorization')
        ?.replace('Bearer ', '');

    const secret = getJwtSecret();

    if (!token || !secret) return null;

    const decoded = jwt.verify(
      token,
      secret,
      { algorithms: ['HS256'] }
    ) as any;

    const id = Number(
      decoded.userId ||
      decoded.id_user ||
      decoded.id
    );

    return Number.isSafeInteger(id) && id > 0
      ? id
      : null;

  } catch {
    return null;
  }
}

export async function gdpPendingBilling(
  connection: PoolConnection,
  reservationId: number,
  lock = false
) {

  const [rows] = await connection.query(
    'SELECT * FROM gdp_facturation_operation ' +
    'WHERE id_reservation = ? AND id_facture IS NULL' +
    (lock ? ' FOR UPDATE' : ''),
    [reservationId]
  );

  return (rows as any[])[0] || null;
}

export async function gdpPrepareBilling(
  connection: PoolConnection,
  actorId: number,
  reservationId: number,
  kind: 'MODIFICATION' | 'PROLONGATION',
  payload: any,
  mode = 'comptant'
) {

  if (await gdpPendingBilling(
    connection, reservationId, true
  )) {

    throw new Error(
      'Une facturation est deja en attente. Utilisez Reprendre la facturation.'
    );
  }

  if (
    !Number.isFinite(payload.prix_location) ||
    payload.prix_location <= 0 ||
    !['USD', 'CDF'].includes(payload.devise)
  ) {

    throw new Error(
      'Montant ou devise de facturation invalide.'
    );
  }

  if (![
    'comptant', 'tranche', 'virement', 'cheque'
  ].includes(mode)) {
    throw new Error('Mode de paiement invalide.');
  }

  await connection.query(
    `INSERT INTO gdp_facturation_operation
      (
        id_reservation,
        id_acteur,
        operation_type,
        payload_json,
        mode_paiement,
        id_facture,
        created_at
      )
      VALUES (?, ?, ?, ?, ?, NULL, NOW())
      ON DUPLICATE KEY UPDATE
        id_acteur = VALUES(id_acteur),
        operation_type = VALUES(operation_type),
        payload_json = VALUES(payload_json),
        mode_paiement = VALUES(mode_paiement),
        id_facture = NULL,
        created_at = NOW()`,
    [
      reservationId,
      actorId,
      kind,
      JSON.stringify(payload),
      mode
    ]
  );
}
