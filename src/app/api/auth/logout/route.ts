import { revokePushSession } from '@/lib/gdpNotificationSecurity';
import { withGdpAudit } from "@/lib/gdpAudit";
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
export const dynamic = 'force-dynamic';

 async function gdpAuditInternal_POST() {
  try {
    // Supprimer le cookie d'authentification
    const cookieStore = await cookies();
const sessionToken = cookieStore.get('auth_token')?.value;
if (sessionToken) {
    try {
        await revokePushSession(sessionToken);
    } catch {
        console.error('[GDP] Echec revocation Push');
    }
}
cookieStore.delete('auth_token');
    
    return NextResponse.json({ 
      success: true, 
      message: 'Déconnexion réussie' 
    });
  } catch (error) {
    console.error('Erreur lors de la déconnexion:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la déconnexion' },
      { status: 500 }
    );
  }
}


export const POST = withGdpAudit(gdpAuditInternal_POST);
