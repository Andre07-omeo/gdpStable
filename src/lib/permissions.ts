import { normalizeRole, type UserRole } from '@/lib/userRoles';

export type Permission =
  | 'dashboard:admin'
  | 'dashboard:admin-system'
  | 'dashboard:executive'
  | 'dashboard:commercial'
  | 'dashboard:accounting'
  | 'dashboard:supervisor'
  | 'dashboard:cashier'
  | 'reservation:read'
  | 'reservation:create'
  | 'reservation:edit-own'
  | 'reservation:edit-team'
  | 'reservation:edit-all'
  | 'reservation:approve'
  | 'reservation:delete'
  | 'invoice:read'
  | 'invoice:validate'
  | 'panel:read'
  | 'panel:manage'
  | 'team:read'
  | 'team:manage'
  | 'user:manage';

const rolePermissions: Record<UserRole, readonly Permission[]> = {
  SUPER_ADMIN: [
    'dashboard:admin', 'dashboard:admin-system', 'dashboard:executive',
    'dashboard:commercial', 'dashboard:accounting', 'dashboard:supervisor',
    'dashboard:cashier', 'reservation:read', 'reservation:create',
    'reservation:edit-own', 'reservation:edit-team', 'reservation:edit-all',
    'reservation:approve', 'reservation:delete', 'invoice:read',
    'invoice:validate', 'panel:read', 'panel:manage', 'team:read',
    'team:manage', 'user:manage',
  ],
  ADMIN_SYSTEM: [
    'dashboard:admin-system', 'dashboard:commercial', 'dashboard:accounting',
    'reservation:read', 'reservation:create', 'reservation:edit-all',
    'reservation:approve', 'reservation:delete', 'invoice:read',
    'panel:read', 'panel:manage', 'team:read', 'team:manage', 'user:manage',
  ],
  ADMIN: [
    'dashboard:admin', 'reservation:read', 'panel:read', 'panel:manage',
    'team:read', 'user:manage',
  ],
  DG: [
    'dashboard:executive', 'dashboard:commercial', 'dashboard:accounting',
    'reservation:read', 'reservation:create', 'reservation:edit-all',
    'reservation:approve', 'reservation:delete', 'invoice:read',
    'panel:read', 'team:read',
  ],
  PDG: [
    'dashboard:executive', 'dashboard:commercial', 'dashboard:accounting',
    'reservation:read', 'reservation:create', 'reservation:edit-all',
    'reservation:approve', 'reservation:delete', 'invoice:read',
    'panel:read', 'team:read',
  ],
  CHEF_COMMERCIAL: [
    'dashboard:commercial', 'reservation:read', 'reservation:create',
    'reservation:edit-own', 'reservation:edit-team', 'reservation:approve',
    'invoice:read', 'panel:read', 'team:read', 'team:manage',
  ],
  COMMERCIAL: [
    'dashboard:commercial', 'reservation:read', 'reservation:create',
    'reservation:edit-own', 'invoice:read', 'panel:read',
  ],
  COMPTABLE: [
    'dashboard:accounting', 'invoice:read', 'invoice:validate', 'panel:read',
  ],
  SUPERVISEUR: [
    'dashboard:supervisor', 'reservation:read', 'panel:read', 'panel:manage',
  ],
  CAISSIER: ['dashboard:cashier', 'invoice:read'],
};

export function hasPermission(
  role: string | null | undefined,
  permission: Permission
): boolean {
  const normalized = normalizeRole(role);
  return normalized ? rolePermissions[normalized].includes(permission) : false;
}

/** Droits de gestion de la localisation et des panneaux. */
export function canEdit(profil: string | undefined | null): boolean {
  return hasPermission(profil, 'panel:manage');
}

export function canView(profil: string | undefined | null): boolean {
  return hasPermission(profil, 'panel:read');
}