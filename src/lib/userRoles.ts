export const USER_ROLES = [
  'SUPER_ADMIN',
  'ADMIN_SYSTEM',
  'ADMIN',
  'DG',
  'PDG',
  'CHEF_COMMERCIAL',
  'COMMERCIAL',
  'COMPTABLE',
  'SUPERVISEUR',
  'CAISSIER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

const roleSet = new Set<string>(USER_ROLES);

const roleAliases: Record<string, UserRole> = {
  SUPERADMIN: 'SUPER_ADMIN',
  ADMINISTRATEUR: 'ADMIN',
  ADMINISTRATEUR_SYSTEME: 'ADMIN_SYSTEM',
  DIRECTEUR_GENERAL: 'DG',
  PRESIDENT_DIRECTEUR_GENERAL: 'PDG',
  CHEF_DES_VENTES: 'CHEF_COMMERCIAL',
  COMPTABLES: 'COMPTABLE',
  SUPERVISOR: 'SUPERVISEUR',
  CASHIER: 'CAISSIER',
};

export function normalizeRole(role: string | null | undefined): UserRole | null {
  if (!role) return null;

  const normalized = role.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (roleSet.has(normalized)) return normalized as UserRole;
  return roleAliases[normalized] ?? null;
}

const dashboardByRole: Record<UserRole, string> = {
  SUPER_ADMIN: '/dashboard/admin',
  ADMIN_SYSTEM: '/dashboard/admin-system',
  ADMIN: '/dashboard/admin',
  DG: '/dashboard/dg',
  PDG: '/dashboard/pdg',
  CHEF_COMMERCIAL: '/dashboard/commercial',
  COMMERCIAL: '/dashboard/commercial',
  COMPTABLE: '/dashboard/comptable/factures',
  SUPERVISEUR: '/dashboard/superviseur',
  CAISSIER: '/dashboard/caissier',
};

export function getDashboardPathForRole(role: string | null | undefined): string {
  const normalized = normalizeRole(role);
  return normalized ? dashboardByRole[normalized] : '/dashboard';
}
