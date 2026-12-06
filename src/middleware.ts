// src/middleware.ts

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { normalizeRole, getDashboardPathForRole } from '@/lib/userRoles';
import { hasPermission } from '@/lib/permissions';

// ✅ Routes publiques (accessibles sans authentification)
const publicRoutes = [
  '/login',
  '/register',
  '/reset-password',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/reset-password',
  '/api/auth/verify-reset-token',
  '/api/user/request-password-reset',
  '/api/locations',
  '/api/reservations/clean',
  '/api/health',          // ✅ AJOUTÉ — healthcheck public (obligatoire pour Docker/Coolify)
];

// ✅ Rôles autorisés par route (ordre : spécifique d'abord)
const routeRoles: Record<string, string[]> = {
  '/dashboard/admin-system': ['SUPER_ADMIN', 'ADMIN_SYSTEM'],
  '/dashboard/admin': ['SUPER_ADMIN', 'ADMIN'],
  '/dashboard/dg': ['SUPER_ADMIN', 'DG'],
  '/dashboard/pdg': ['SUPER_ADMIN', 'PDG'],
  '/dashboard/commercial/proformat': [
    'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
    'CHEF_COMMERCIAL', 'COMMERCIAL',
  ],
  '/dashboard/commercial/facture': [
    'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
    'CHEF_COMMERCIAL', 'COMMERCIAL', 'COMPTABLE',
  ],
  '/dashboard/commercial': [
    'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
    'CHEF_COMMERCIAL', 'COMMERCIAL',
  ],
  '/dashboard/superviseur': ['SUPER_ADMIN', 'SUPERVISEUR'],
  '/dashboard/caissier': ['SUPER_ADMIN', 'CAISSIER'],
  '/dashboard/comptable/factures': ['SUPER_ADMIN', 'COMPTABLE'],
  '/dashboard/comptable/paiements': ['SUPER_ADMIN', 'COMPTABLE'],
  '/dashboard/comptable/stats': ['SUPER_ADMIN', 'COMPTABLE'],
  '/dashboard/comptable': ['SUPER_ADMIN', 'COMPTABLE'],
};

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function getUserRole(token: string): Promise<string | null> {
  try {
    const parts = token.split('.');
    const secret = process.env.JWT_SECRET;
    if (parts.length !== 3 || !secret) return null;

    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    if (header.alg !== 'HS256') return null;

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signatureIsValid = await crypto.subtle.verify(
      'HMAC',
      key,
      new Uint8Array(decodeBase64Url(parts[2])),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!signatureIsValid) return null;

    const data = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
    const now = Math.floor(Date.now() / 1000);
    if (typeof data.exp === 'number' && data.exp <= now) return null;
    if (typeof data.nbf === 'number' && data.nbf > now) return null;

    return normalizeRole(data.profil || data.role);
  } catch {
    return null;
  }
}

function getApiAllowedRoles(pathname: string, method: string): string[] | null {

    // GDP_SHARED_NOTIFICATION_ACCESS_V1
    // Autorisation par profil uniquement.
    // Authentification et controles personnels conserves.

    const notificationPath = pathname.endsWith('/')
        ? pathname.slice(0, -1)
        : pathname;

    if (
        notificationPath === '/api/commercials/notifications' &&
        method.toUpperCase() === 'GET'
    ) {
        return null;
    }

    if (method.toUpperCase() === 'PATCH') {

        if (
            notificationPath ===
                '/api/commercials/notifications/mark-all' ||

            /^[/]api[/]commercials[/]notifications[/][0-9]+[/]read$/.test(
                notificationPath
            )
        ) {
            return null;
        }
    }


    // GDP_SUPERVISEUR_AFFICHAGE_V4
    // Tous les utilisateurs authentifies peuvent lire
    // leurs propres notifications, uniquement en GET.

    if (
        pathname ===
            '/api/commercials/notifications' &&
        method.toUpperCase() === 'GET'
    ) {
        return null;
    }

  if (pathname.startsWith('/api/admin-system')) {
    return ['SUPER_ADMIN', 'ADMIN_SYSTEM'];
  }
  if (pathname.startsWith('/api/admin')) {
    return ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN'];
  }
  if (
    pathname.startsWith('/api/comptable') ||
    pathname.startsWith('/api/stats/comptable')
  ) {
    return ['SUPER_ADMIN', 'COMPTABLE'];
  }
  if (pathname.startsWith('/api/cron/clean-reservations')) {
    return ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG'];
  }
  if (pathname.startsWith('/api/reservations/import')) {
    return [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG',
      'CHEF_COMMERCIAL', 'COMMERCIAL',
    ];
  }
  if (pathname.startsWith('/api/reservations/status')) {
    return [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG',
      'CHEF_COMMERCIAL', 'COMPTABLE',
    ];
  }
  if (pathname.startsWith('/api/superviseurs')) {
    return ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'DG', 'PDG', 'SUPERVISEUR'];
  }
  if (
    pathname === '/api/commercials/reservations/validate' ||
    pathname === '/api/commercials/reservations/validate/'
  ) {
    return ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG', 'CHEF_COMMERCIAL'];
  }
  if (
    (pathname === '/api/commercials/reservations' && ['GET','POST'].includes(method.toUpperCase())) ||
    (pathname === '/api/commercials/reservations-manage' && ['GET','PUT'].includes(method.toUpperCase())) ||
    /^\/api\/commercials\/reservations\/\d+\/(modifier|prolonger)\/?$/.test(pathname)
  ) {
    return ['SUPER_ADMIN','ADMIN_SYSTEM','ADMIN','DG','PDG','CHEF_COMMERCIAL','COMMERCIAL'];
  }
  if (pathname.startsWith('/api/commercials')) {
    if (pathname.includes('/facture')) {
      return [
        'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
        'CHEF_COMMERCIAL', 'COMMERCIAL', 'COMPTABLE',
      ];
    }
    return [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
      'CHEF_COMMERCIAL', 'COMMERCIAL',
    ];
  }
  if (pathname.startsWith('/api/facture')) {
    return [
      'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
      'CHEF_COMMERCIAL', 'COMMERCIAL', 'COMPTABLE',
    ];
  }
  if (pathname.startsWith('/api/panneaux')) {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) {
      return ['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN', 'SUPERVISEUR'];
    }
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;


  // GDP_PRIVATE_FILES_V1

  let securityPath = pathname;

  try {

    for (let i = 0; i < 3; i++) {

      const decoded = decodeURIComponent(securityPath);

      if (decoded === securityPath) break;

      securityPath = decoded;
    }

  } catch {

    return new NextResponse(null, { status: 400 });
  }

  securityPath = securityPath
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .toLowerCase();

  const privateDirectories = [
    '/.git',
    '/.next',
    '/src',
    '/node_modules',
    '/prisma',
    '/scripts',
    '/backups',
    '/secrets'
  ];

  const privateFiles = [
    '/package.json',
    '/package-lock.json',
    '/pnpm-lock.yaml',
    '/yarn.lock',
    '/tsconfig.json',
    '/dockerfile',
    '/docker-compose.yml',
    '/docker-compose.yaml',
    '/compose.yml',
    '/compose.yaml',
    '/.dockerignore',
    '/.gitignore',
    '/.npmrc',
    '/next.config.js',
    '/next.config.mjs',
    '/next.config.ts'
  ];

  const privatePath =
    securityPath.split('/').some(segment =>
      segment === '.git' ||
      segment === '.env' ||
      segment.startsWith('.env.')
    ) ||
    privateDirectories.some(directory =>
      securityPath === directory ||
      securityPath.startsWith(directory + '/')
    ) ||
    privateFiles.includes(
      securityPath.replace(/\/+$/, '')
    ) ||
    /\.(sql|sql\.gz|bak|pem|key|pfx|p12)$/i.test(
      securityPath
    );

  if (privatePath) {

    return new NextResponse(null, {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }

  // END_GDP_PRIVATE_FILES_V1


  // GDP_CSRF_PROTECTION_V1

  const gdpMutationMethods = [
    'POST',
    'PUT',
    'PATCH',
    'DELETE'
  ];

  if (
    pathname.startsWith('/api/') &&
    gdpMutationMethods.includes(
      request.method.toUpperCase()
    )
  ) {

    const allowedOrigins = new Set<string>([
      'https://gestiondigitalepanneaux.com'
    ]);

    // Environnement local uniquement.

    if (process.env.NODE_ENV === 'development') {

      allowedOrigins.add('http://localhost:3000');
      allowedOrigins.add('http://127.0.0.1:3000');
    }

    // Domaines supplementaires explicitement configures.

    const configuredOrigins =
      process.env.GDP_ALLOWED_ORIGINS || '';

    for (const value of configuredOrigins.split(',')) {

      const candidate = value.trim();

      if (!candidate) continue;

      try {

        const parsed = new URL(candidate);

        if (
          ['http:', 'https:'].includes(parsed.protocol) &&
          parsed.origin === candidate
        ) {

          allowedOrigins.add(parsed.origin);
        }

      } catch {
        // Une origine invalide n'est jamais autorisee.
      }
    }

    const origin = request.headers.get('origin');

    const fetchSite = request.headers.get('sec-fetch-site');

    const hasSessionCookie =
      Boolean(request.cookies.get('auth_token')?.value);

    const rejectCsrf = () => {

      return NextResponse.json(
        {
          error: 'Requete interdite',
          code: 'CSRF_BLOCKED'
        },
        {
          status: 403,
          headers: {
            'Cache-Control': 'no-store'
          }
        }
      );
    };

    // Bloquer les requetes provenant de sites externes.

    if (fetchSite === 'cross-site') {

      return rejectCsrf();
    }

    // Ne jamais faire confiance a une origine arbitraire.

    if (origin !== null) {

      if (!allowedOrigins.has(origin)) {

        return rejectCsrf();
      }
    }

    // Les modifications utilisant une session cookie
    // doivent avoir une provenance verifiable.

    if (
      hasSessionCookie &&
      !origin &&
      fetchSite !== 'same-origin'
    ) {

      return rejectCsrf();
    }
  }

  // END_GDP_CSRF_PROTECTION_V1


  const gdpPublicScripts: string[] = ["/sw.js"];
  if (gdpPublicScripts.includes(pathname)) {
    return NextResponse.next();
  }




  // ============================================
  // 0. EXCLUSIONS SW & assets
  // ============================================
  if (
    pathname === '/sw.js' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/_next/')
  ) {
    return NextResponse.next();
  }

  const bearerToken = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = request.cookies.get('auth_token')?.value || bearerToken;
  const role = token ? await getUserRole(token) : null;

  // ============================================
  // 1. RACINE
  // ============================================
  if (pathname === '/') {
    if (token && role) {
      return NextResponse.redirect(new URL(getDashboardPathForRole(role), request.url));
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // ============================================
  // 2. ROUTES PUBLIQUES
  // ============================================
  const isPublicRoute = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  if (isPublicRoute) return NextResponse.next();

  // ============================================
  // 3. PAS DE TOKEN
  // ============================================
  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // ============================================
  // 4. TOKEN INVALIDE
  // ============================================
  if (!role) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Token invalide' }, { status: 401 });
    }
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.delete('auth_token');
    return response;
  }

  // ============================================
  // 5. AUTORISATIONS DASHBOARD
  // ============================================
  if (pathname.startsWith('/dashboard/')) {
    // Règle spéciale comptable
    if (
      pathname === '/dashboard/comptable' ||
      pathname.startsWith('/dashboard/comptable/')
    ) {
      if (role !== 'COMPTABLE' && role !== 'SUPER_ADMIN') {
        return NextResponse.redirect(new URL(getDashboardPathForRole(role), request.url));
      }
      if (role === 'COMPTABLE' && pathname === '/dashboard/comptable') {
        return NextResponse.redirect(new URL('/dashboard/comptable/factures', request.url));
      }
      return NextResponse.next();
    }

    // Route la plus spécifique
    let matchedRoute = '';
    for (const route of Object.keys(routeRoles)) {
      if (pathname.startsWith(route) && route.length > matchedRoute.length) {
        matchedRoute = route;
      }
    }

    if (matchedRoute && !routeRoles[matchedRoute].includes(role)) {
        return NextResponse.redirect(new URL(getDashboardPathForRole(role), request.url));
    }
  }

  // ============================================
  // 6. REDIRECTION /dashboard
  // ============================================
  if (pathname === '/dashboard') {
      return NextResponse.redirect(new URL(getDashboardPathForRole(role), request.url));
  }

  // ============================================
  // 7. PROTECTION API
  // ============================================
  if (pathname.startsWith('/api/')) {
    const allowedRoles = getApiAllowedRoles(pathname, request.method);
    if (allowedRoles && !allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: 'Accès non autorisé pour ce profil' },
        { status: 403 }
      );
    }

    if (pathname.startsWith('/api/panneaux') && !hasPermission(role, 'panel:read')) {
      const isMutation =
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase());
      if (!isMutation) {
        return NextResponse.json(
          { error: 'Accès non autorisé pour ce profil' },
          { status: 403 }
        );
      }
    }

    if (pathname.startsWith('/api/facture/check-duplicate')) {
      const allowedRoles = [
        'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
        'COMMERCIAL', 'CHEF_COMMERCIAL', 'COMPTABLE',
      ];
      if (!allowedRoles.includes(role)) {
        return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
      }
    }

    if (pathname.startsWith('/api/facture/validate')) {
      const allowedRoles = ['SUPER_ADMIN', 'COMPTABLE'];
      if (!allowedRoles.includes(role)) {
        return NextResponse.json(
          { error: 'Accès non autorisé - Réservé aux comptables' },
          { status: 403 }
        );
      }
    }

    if (
      pathname.startsWith('/api/facture') &&
      !pathname.startsWith('/api/facture/validate') &&
      !pathname.startsWith('/api/facture/check-duplicate')
    ) {
      const allowedRoles = [
        'SUPER_ADMIN', 'ADMIN_SYSTEM', 'DG', 'PDG',
        'COMMERCIAL', 'CHEF_COMMERCIAL', 'COMPTABLE',
      ];
      if (!allowedRoles.includes(role)) {
        return NextResponse.json({ error: 'Accès non autorisé' }, { status: 403 });
      }
    }

    if (pathname.startsWith('/api/facture/') && pathname.includes('/delete')) {
      const allowedRoles = ['SUPER_ADMIN', 'COMPTABLE'];
      if (!allowedRoles.includes(role)) {
        return NextResponse.json(
          { error: 'Accès non autorisé - Réservé aux comptables' },
          { status: 403 }
        );
      }
    }
  }

  // ✅ Tout est bon
  const response = NextResponse.next();
  response.headers.set('X-Middleware', 'pass');
  return response;
}
export const config = {
  /*
   * Matcher simplifié et robuste.
   * Exclut :
   *  - les fichiers statiques Next.js (_next/static, _next/image)
   *  - le favicon
   *  - les assets PWA (icons/, manifest.json, sw.js)
   *  - les fichiers SEO (robots.txt, sitemap.xml)
   *  - les fichiers statiques classiques (images, fonts, css, js)
   *
   * Inclut explicitement "/" et toutes les autres routes.
   */
  matcher: [
    '/',
    '/((?!_next/static|_next/image|favicon\\.ico|icons/|manifest\\.json|manifest\\.webmanifest|sw\\.js|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|woff2?|ttf|eot|map)$).*)',
  ],
};