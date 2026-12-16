/**
 * @file Shared helpers for 64-character hashed submission URLs and 7-char short hash badges.
 */

export interface SubmissionIdentityLike {
  id?: number | string | null;
  public_id?: string | null;
  short_id?: string | null;
  problem_code?: string | null;
  problem?: string | null;
}

/**
 * Returns normalized lowercase hex hash when `public_id` contains a valid 7..64 hex hash.
 */
export function getSubmissionPublicHash(sub: SubmissionIdentityLike | null | undefined): string {
  if (!sub || typeof sub.public_id !== 'string') return '';
  const trimmed = sub.public_id.trim();
  return /^[a-f0-9]{7,64}$/i.test(trimmed) ? trimmed.toLowerCase() : '';
}

/**
 * Returns the 7-character short hash prefix (e.g. `a3f9c2b`) when available,
 * falling back to `#<id>` for legacy records.
 */
export function getSubmissionShortHash(sub: SubmissionIdentityLike | null | undefined): string {
  if (!sub) return '#?';
  if (typeof sub.short_id === 'string' && sub.short_id.trim().length > 0) {
    return sub.short_id.trim().toLowerCase();
  }
  const pub = getSubmissionPublicHash(sub);
  if (pub.length >= 7) {
    return pub.slice(0, 7);
  }
  if (sub.id !== undefined && sub.id !== null && String(sub.id).trim().length > 0) {
    return `#${sub.id}`;
  }
  return '#?';
}

/**
 * Builds canonical `/:problemCode/submission/:hash` route when problem code and
 * `public_id` are present, falling back to `/submission/:hash` or `/submission/:id`.
 */
export function getSubmissionPath(
  sub: SubmissionIdentityLike | null | undefined,
  explicitProblemCode?: string | null,
): string {
  if (!sub) return '/submissions';
  const problemCode = (
    explicitProblemCode ||
    sub.problem_code ||
    sub.problem ||
    ''
  ).trim();
  const publicHash = getSubmissionPublicHash(sub);
  if (problemCode && publicHash) {
    return `/${encodeURIComponent(problemCode)}/submission/${publicHash}`;
  }
  if (publicHash) {
    return `/submission/${publicHash}`;
  }
  if (sub.id !== undefined && sub.id !== null && String(sub.id).trim().length > 0) {
    return `/submission/${sub.id}`;
  }
  return '/submissions';
}
