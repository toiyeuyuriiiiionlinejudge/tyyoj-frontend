/**
 * @file Media library formatting and admin-tier styling helpers.
 */

export { formatBytes } from './format';

/**
 * Resolves Tailwind badge utility classes matching an admin hierarchy tier key.
 *
 * @param tier - Admin tier (`owner`, `super_admin`, `content_admin`, `curator`, or `none`).
 * @returns Space-separated Tailwind CSS class list.
 */
export function getTierBadgeClass(tier: string): string {
  switch (tier) {
    case 'owner':
      return 'bg-gradient-to-r from-rose-500/15 to-purple-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30';
    case 'super_admin':
      return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20';
    case 'content_admin':
      return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20';
    case 'curator':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
    default:
      return 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700';
  }
}
