
import { getGdpSharedPool } from '@/lib/gdpSharedPool';

import { NextRequest, NextResponse } from 'next/server';

import mysql from 'mysql2/promise';

import {
  gdpBillingActor,
  gdpPendingBilling
} from '@/lib/gdpFacturationOperation';

export const dynamic = 'force-dynamic';

const pool = getGdpSharedPool({
  host: process.env.MYSQL_HOST || 'localhost',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  connectionLimit: 5
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {

  const actor = gdpBillingActor(request);
  const id = Number((await params).id);

  if (!actor || !Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json(
      { success: false, error: 'Acces refuse' },
      { status: 403 }
    );
  }

  const connection = await pool.getConnection();

  try {

    const [users] = await connection.query(
      'SELECT id_user FROM user WHERE id_user = ? AND actif = 1',
      [actor]
    );

    const pending = await gdpPendingBilling(
      connection, id
    );

    if (
      !(users as any[]).length ||
      !pending ||
      Number(pending.id_acteur) !== actor
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Aucune facturation en attente accessible.'
        },
        { status: 404 }
      );
    }

    const data =
      typeof pending.payload_json === 'string'
        ? JSON.parse(pending.payload_json)
        : pending.payload_json;

    return NextResponse.json({
      success: true,
      data
    });

  } finally {
    connection.release();
  }
}
