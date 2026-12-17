/**
 * @file Centralized client-side RBAC capability helpers synchronized with backend
 * object-level and permission-table authorization rules.
 */

import type { UserInfo } from '../context/useAuth';

/** Supported Admin Control Panel tab identifiers. */
export type AdminPanelTabKey =
  | 'overview'
  | 'branding'
  | 'problems'
  | 'contests'
  | 'organizations'
  | 'blogs'
  | 'submissions'
  | 'users'
  | 'checkin'
  | 'pvp_system'
  | 'chat'
  | 'judges'
  | 'media'
  | 'tickets'
  | 'cloudflared'
  | 'logs'
  | 'audit_logs';

const CONTEST_MANAGE_PERMS = [
  'edit_all_contest',
  'edit_own_contest',
  'see_private_contest',
  'contest_rating',
  'create_org_contest',
];

const PROBLEM_MANAGE_PERMS = [
  'edit_all_problem',
  'edit_own_problem',
  'see_private_problem',
  'delete_problem',
];

const ORGANIZATION_MANAGE_PERMS = [
  'edit_all_organization',
  'manage_organization',
  'view_organization',
];

const BLOG_PANEL_PERMS = [
  'edit_all_post',
  'edit_all_blog_post',
  'change_blogpost',
  'create_blog_post',
  'add_blogpost',
  'edit_own_blog_post',
];

const SUBMISSION_MOD_PERMS = [
  'view_all_submission',
  'rejudge_submission',
  'abort_submission',
];

const USER_ADMIN_PERMS = [
  'view_user',
  'add_user',
  'change_user',
  'change_profile',
  'delete_user',
  'ban_user',
  'mute_user',
  'view_group',
];

const JUDGE_ADMIN_PERMS = [
  'view_judge',
  'add_judge',
  'change_judge',
  'delete_judge',
  'manage_judges',
];

const TICKET_ADMIN_PERMS = ['view_ticket', 'reply_ticket', 'manage_ticket'];

/** Returns `true` strictly when both a bearer token and resolved user object exist. */
export function isAuthenticated(token: string | null | undefined, user: UserInfo | null | undefined): boolean {
  return Boolean(token && user);
}

/** Returns `true` strictly for the top-level platform owner account. */
export function isSiteOwner(user: UserInfo | null | undefined): boolean {
  return Boolean(user && user.admin_tier === 'owner');
}

/**
 * Returns `true` for global site administrators (`is_superuser`, `owner`, or `super_admin`).
 * Note: generic `is_staff` or `curator` flags alone NEVER bypass explicit RBAC permissions.
 */
export function isGlobalAdmin(user: UserInfo | null | undefined): boolean {
  return Boolean(
    user &&
      (user.is_superuser || user.admin_tier === 'owner' || user.admin_tier === 'super_admin')
  );
}

/**
 * Evaluates a single RBAC permission codename using backend superseding rules.
 */
export function hasEffectivePermission(user: UserInfo | null | undefined, perm: string): boolean {
  if (!user) return false;
  if (isGlobalAdmin(user)) return true;

  const perms = user.permissions || [];
  if (
    perm === 'see_private_contest' &&
    (perms.includes('edit_all_contest') || perms.includes('edit_own_contest'))
  ) {
    return true;
  }
  if (
    perm === 'see_private_problem' &&
    (perms.includes('edit_all_problem') || perms.includes('edit_own_problem'))
  ) {
    return true;
  }
  if (perm === 'view_judge' && (perms.includes('change_judge') || perms.includes('manage_judges'))) {
    return true;
  }

  return perms.includes(perm);
}

/**
 * Returns `true` when `user` is a global admin or holds at least one listed permission.
 */
export function hasAnyEffectivePermission(
  user: UserInfo | null | undefined,
  perms: readonly string[]
): boolean {
  if (!user) return false;
  if (isGlobalAdmin(user)) return true;
  return perms.some((perm) => hasEffectivePermission(user, perm));
}

/** Returns whether an authenticated user can upload media assets (`can_upload_image` / content tier). */
export function canUploadMedia(
  token: string | null | undefined,
  user: UserInfo | null | undefined
): boolean {
  if (!isAuthenticated(token, user) || !user) return false;
  return (
    isGlobalAdmin(user) ||
    user.admin_tier === 'content_admin' ||
    hasEffectivePermission(user, 'can_upload_image')
  );
}

/** Returns whether `user` is authorized to open a specific tab inside `/admin`. */
export function canSeeAdminTab(
  user: UserInfo | null | undefined,
  tab: AdminPanelTabKey
): boolean {
  if (!user) return false;
  switch (tab) {
    case 'overview':
      return isGlobalAdmin(user);
    case 'branding':
      return isGlobalAdmin(user);
    case 'problems':
      return hasAnyEffectivePermission(user, PROBLEM_MANAGE_PERMS);
    case 'contests':
      return hasAnyEffectivePermission(user, CONTEST_MANAGE_PERMS);
    case 'organizations':
      return isGlobalAdmin(user) || hasAnyEffectivePermission(user, ORGANIZATION_MANAGE_PERMS);
    case 'blogs':
      return (
        isGlobalAdmin(user) ||
        user.admin_tier === 'content_admin' ||
        hasAnyEffectivePermission(user, BLOG_PANEL_PERMS)
      );
    case 'submissions':
      return hasAnyEffectivePermission(user, SUBMISSION_MOD_PERMS);
    case 'users':
      return hasAnyEffectivePermission(user, USER_ADMIN_PERMS);
    case 'checkin':
      return isGlobalAdmin(user);
    case 'pvp_system':
      return isGlobalAdmin(user);
    case 'chat':
      return isGlobalAdmin(user);
    case 'judges':
      return isGlobalAdmin(user);
    case 'media':
      return (
        isGlobalAdmin(user) ||
        user.admin_tier === 'content_admin' ||
        hasEffectivePermission(user, 'can_upload_image')
      );
    case 'tickets':
      return hasAnyEffectivePermission(user, TICKET_ADMIN_PERMS);
    case 'cloudflared':
      return isSiteOwner(user);
    case 'logs':
      return isGlobalAdmin(user);
    case 'audit_logs':
      return isGlobalAdmin(user);
    default:
      return false;
  }
}

const ALL_ADMIN_TABS: readonly AdminPanelTabKey[] = [
  'overview',
  'branding',
  'problems',
  'contests',
  'organizations',
  'blogs',
  'submissions',
  'users',
  'checkin',
  'pvp_system',
  'chat',
  'judges',
  'media',
  'tickets',
  'cloudflared',
  'logs',
  'audit_logs',
];

/** Lists every `/admin` tab permitted for `user`. */
export function getAccessibleAdminTabs(user: UserInfo | null | undefined): AdminPanelTabKey[] {
  return ALL_ADMIN_TABS.filter((tab) => canSeeAdminTab(user, tab));
}

/** Returns `true` when `user` may open `/admin`. */
export function canAccessAdminPanel(user: UserInfo | null | undefined): boolean {
  return getAccessibleAdminTabs(user).length > 0;
}

/** Returns `true` when `user` may subscribe to privileged judge telemetry. */
export function canViewJudgeTelemetry(
  token: string | null | undefined,
  user: UserInfo | null | undefined
): boolean {
  return Boolean(
    isAuthenticated(token, user) && hasAnyEffectivePermission(user, JUDGE_ADMIN_PERMS)
  );
}

/** Returns `true` when `user` may manage judge containers, auto-start, and crash logs. */
export function canManageJudgeContainers(user: UserInfo | null | undefined): boolean {
  return isGlobalAdmin(user);
}

/** Returns `true` when `user` may create site-wide problems. */
export function canCreateProblem(
  token: string | null | undefined,
  user: UserInfo | null | undefined
): boolean {
  return Boolean(
    isAuthenticated(token, user) &&
      hasAnyEffectivePermission(user, ['edit_own_problem', 'edit_all_problem'])
  );
}

/** Returns `true` when `user` may manage or create site-wide contests. */
export function canManageContestsSitewide(
  token: string | null | undefined,
  user: UserInfo | null | undefined
): boolean {
  return Boolean(
    isAuthenticated(token, user) &&
      hasAnyEffectivePermission(user, ['edit_all_contest', 'edit_own_contest'])
  );
}

/** Returns `true` when `user` holds global Elo rating recalculation permission. */
export function canRateContestsSitewide(
  token: string | null | undefined,
  user: UserInfo | null | undefined
): boolean {
  return Boolean(
    isAuthenticated(token, user) && hasEffectivePermission(user, 'contest_rating')
  );
}
