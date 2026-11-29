# ADR 0003: Admin Account & Profile Studio UI (`AdminUsersPanel` & `AdminUserEditorModal`)

## Status
Accepted

## Context
`/admin`'s `users` tab previously offered basic tier dropdowns, single-click ban/mute toggles, and a small permission selector. Managing full user lifecycle workflows — account creation, password resets, `auth_groups` RBAC assignment, extended profile fields (`first_name`, `last_name`, `display_name_override`, `badges`, `display_badge`, `about`), moderation metadata (`comment_mute`, `is_unlisted`, `ban_reason`, `internal_notes`), `ip_allowlist` CIDR policies, and 2FA/WebAuthn revocation — required an integrated administrative studio with complete `vi`/`en` parity and strict `owner`-protection semantics.

## Decision
1. **Dedicated Directory Component (`src/components/AdminUsersPanel.tsx`):**
   - Renders paginated `GET /api/v2/admin/users` listings with debounced search (`?q=`), status/tier filters, quick status badges, and delete confirmations.
2. **Two-Tab Studio Modal (`src/components/AdminUserEditorModal.tsx`):**
   - Separates identity/RBAC/credentials (**Account & Permissions**) from appearance/preferences/moderation/security (**Profile, Moderation & Security**).
   - Provides inline `POST /api/v2/admin/groups` creation, dual-pane group/permission/organization pickers with live computed effective permissions, inline password reset, `MathMarkdown` bio preview, TOTP 2FA reset, and per-credential WebAuthn revocation.
   - Prevents cascading React effect renders via derived loading keys (`loadedKey !== requestKey`), enforces 100% `vi`/`en` parity in `src/context/I18nContext.tsx`, and mirrors light/dark and responsive styles.

## Consequences
- All user, profile, group RBAC, and credential recovery workflows are consolidated inside `AdminView` -> `AdminUsersPanel` with consistent server-side `owner` isolation and zero external CDN dependencies.
