import { withGdpAudit } from "@/lib/gdpAudit";
// src/app/api/health/route.ts
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

 async function gdpAuditInternal_GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}

export const GET = withGdpAudit(gdpAuditInternal_GET);
