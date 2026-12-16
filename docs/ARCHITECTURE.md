# `tyyoj-frontend` Architecture & UX Engineering

This document describes the shipped frontend of Toi Yêu Yuri Online Judge
(`TYYOJ` / `toiyeuyuriiiiionlinejudge`): the SPA router, the zero-CDN offline
asset bundle, the global command palette, the sanitized Markdown/KaTeX pipeline,
the isolated custom-script sandbox, the 1:1 WebP avatar flow, and the owner-only
Cloudflared control plane.

| Area | Primary source |
| --- | --- |
| App shell, providers, routes | `src/App.tsx`, `src/main.tsx` |
| Route guard | `src/components/ProtectedRoute.tsx` |
| Command palette | `src/components/CommandPalette.tsx` |
| Markdown + math | `src/components/MathMarkdown.tsx` |
| Custom-script sandbox | `src/components/CustomScriptExecutor.tsx`, `public/custom-script-sandbox.html`, `public/custom-script-sandbox.js` |
| Avatar crop | `src/components/AvatarCropModal.tsx`, `src/components/UserAvatar.tsx` |
| Owner Cloudflared UI | `src/components/AdminCloudflaredPanel.tsx`, `src/views/AdminView.tsx` |
| Build/chunking | `vite.config.ts`, `index.html`, `public/theme-init.js` |

---

## 1. SPA Router & Provider Composition

The application is a single-page React 19 app using
`react-router-dom`'s `BrowserRouter`. Nginx serves `index.html` for client-side
paths; the router owns all in-app navigation.

### 1.1 Provider order

`App.tsx` nests providers so that every consumer below has its dependencies:

```text
QueryClientProvider
└── ThemeProvider
    └── AuthProvider
        └── LanguageProvider
            ├── UserPreferencesSync   (applies server-side theme preference)
            └── BrowserRouter
                ├── CustomScriptExecutor
                ├── CommandPalette
                └── AppShell (Navbar / Suspense<Routes> / Footer)
```

- `QueryClientProvider` owns the shared TanStack Query cache used by views and
  the palette.
- `ThemeProvider` applies light/dark/system mode and keeps it in sync with the
  authenticated user's `site_theme`.
- `AuthProvider` restores `tyyoj_token` from local storage, validates it against
  `GET /api/v2/auth/me`, exposes `user`, `token`, `hasPermission`, `login`,
  `logout`, and `refreshUser`.
- `LanguageProvider` exposes the bilingual `vi`/`en` dictionary and `t()`.

### 1.2 Route table

| Path | View | Loading |
| --- | --- | --- |
| `/` | `HomeView` | eager |
| `/problems` | `ProblemsView` | eager |
| `/problem/:code` | `ProblemDetailView` | lazy |
| `/submissions`, `/submission/:id` | `SubmissionsView` | lazy |
| `/status` | `JudgeStatusView` | lazy |
| `/contests` | `ContestsView` | lazy |
| `/contests/create` | `CreateContestView` behind `ProtectedRoute` | lazy |
| `/contest/:key` | `ContestDetailView` | lazy |
| `/rankings`, `/users` | `UsersView` | lazy |
| `/user/:username` | `ProfileView` | lazy |
| `/settings` | `SettingsView` behind `ProtectedRoute` | lazy |
| `/organizations` | `OrganizationsView` | lazy |
| `/organization/:slug`, `/organizations/:slug` | `OrganizationDetailView` | lazy |
| `/blog` | `BlogView` | lazy |
| `/posts/new`, `/posts/:slug/edit` | `BlogEditorView` behind `ProtectedRoute` | lazy |
| `/login` | `LoginView` | lazy |
| `/about` | `AboutView` | lazy |
| `/liveide` | `LiveIdeView` | lazy |
| `/admin`, `/admin/media` | `AdminView` behind `ProtectedRoute requireAdminAccess` | lazy |
| `/admin/problems/:code/data` | `ProblemDataEditorView` behind `ProtectedRoute` | lazy |
| `*` | `<Navigate to="/" replace />` | — |

Every lazy route is wrapped in one `<Suspense>` with a layout-stable
`RouteFallback` skeleton (header bar, hero block, two cards). The fallback uses
`animate-pulse` only; it does not shift the page horizontally or vertically.

### 1.3 Route guards & `src/utils/permissions.ts`

`ProtectedRoute` and `src/utils/permissions.ts` provide strict UI gating matching server-side RBAC:

- While auth is loading it renders a centered spinner.
- With no token or no user it redirects to `/login` with `replace`.
- It supports `requireStaff`, `requireAdminAccess`, `requireSuperuser`, `requireOwner`, `requiredPerm`,
  and `requiredAnyPerms`.
- `requireOwner` accepts only `user.admin_tier === 'owner'`.
- `isGlobalAdmin` (`is_superuser`, `owner`, or `super_admin`) is required for global bypasses; generic `is_staff` or `curator` flags never bypass `requiredAnyPerms`, `canSeeAdminTab`, or action controls.
- Views prefer explicit backend capability flags (`can_edit`, `can_manage`, `can_create_problem`, `can_create_contest`, `can_rate`, `can_clone`, `can_submit`, etc.) paired with `Boolean(token && user)`.
- A denial renders a bilingual 403 view (`vi`/`en`) with a return link instead of leaking
  the protected view.

The backend still authorizes every API call. Hiding a route never substitutes
for server-side permission checks.

### 1.4 Layout and overflow contract

The shell is `min-h-screen`, `w-full`, `overflow-x-hidden`, with a
`max-w-7xl` centered `<main>`. Navbar, page headers, tables, and admin tabs are
required to satisfy `document.documentElement.scrollWidth <= window.innerWidth`
from `390px` mobile through `1440px` desktop. The navbar stays on one line and
the brand never wraps.

---

## 2. Zero-CDN Offline Asset Bundle

The frontend must load with no external network origin beyond its own host. All
runtime assets are bundled or served from `public/`.

### 2.1 What is bundled locally

| Asset class | Delivery |
| --- | --- |
| UI fonts | `@fontsource/inter` (400/600/700) and `@fontsource/jetbrains-mono` (400/700), imported in `src/main.tsx` |
| KaTeX styles + fonts | `katex/dist/katex.min.css` imported by `MathMarkdown.tsx`, processed by Vite |
| Code editor | `@uiw/react-codemirror`, `@codemirror/*`, `@lezer/*` bundled |
| Syntax/theme | CodeMirror language packages and `@codemirror/theme-one-dark` bundled |
| Real-time | `socket.io-client` bundled |
| Icons | `lucide-react` tree-shaken and bundled |
| Markdown | `react-markdown`, `remark-*`, `rehype-*` bundled |
| Branding | `public/logo.webp`, `public/favicon.ico` served from the app origin |
| Theme bootstrap | `public/theme-init.js`, referenced by a local `<script src>` |

There are no remote `<script>`, `<link rel="stylesheet">`, `@import`, font, or
image URLs in `index.html`, CSS, or TSX. `index.html` references only
`/favicon.ico`, `/logo.webp`, `/theme-init.js`, and the Vite entry
`/src/main.tsx`. OpenGraph metadata points at `/logo.webp`, not an external
image host.

### 2.2 Vite chunk strategy

`vite.config.ts` defines deterministic `manualChunks` groups:

- `react-vendor`: React, React DOM, React Router, TanStack Query
- `codemirror-core`: `@codemirror/view`, `@codemirror/state`
- `codemirror-extras`: remaining CodeMirror, Lezer, and UIW packages
- `katex-vendor`
- `markdown-vendor`: React Markdown, Remark, Rehype, Unified, MDAST/HAST, Micromark
- `icons-vendor`
- `realtime-vendor`: Socket.IO client and Engine.IO

`assetsInlineLimit` is `4096`, so small assets become data URLs while larger
assets stay as hashed files under the app origin. The result is route-level
code splitting plus stable vendor caching without any third-party origin.

### 2.3 CSP compatibility

The app is built for `script-src 'self'`. The only inline-adjacent script is
`/theme-init.js`, which is a same-origin file, not an inline block. It runs
before first paint, reads `tyyoj-theme` from local storage, and adds or removes
the `dark` class to prevent a flash of the wrong theme (anti-FOUC). The exact
Content-Security-Policy matrix is documented in `SECURITY.md`.

---

## 3. Global Command Palette (`Ctrl+K` / `Cmd+K`)

`CommandPalette` is mounted once inside `BrowserRouter`, so it can call
`useNavigate()` and is available on every route.

### 3.1 Invocation and dismissal

- `Ctrl+K` or `Cmd+K` toggles the palette and calls `preventDefault()`.
- `Escape` closes it while open.
- `Navbar` can dispatch the custom browser event
  `tyyoj:open-command-palette`; the palette listens for it.
- Clicking the backdrop (the event target equals the overlay) closes it.
- The close button and `Escape` both reset the dialog.

### 3.2 Search and results

- Input is trimmed and debounced for `180 ms` via `useDebounce`.
- Problem search is enabled once the debounced query has at least one
  character and the palette is open.
- Request: `GET /api/v2/problems?search=<q>&limit=8&lang=<vi|en>`.
- If a token exists, the request includes `Authorization: Bearer <token>`.
- The query key includes the debounced query, language, and token presence;
  `staleTime` is `15 s`.
- The response is read from `json.data`; a non-array or malformed response
  degrades to an empty list.

### 3.3 Keyboard model and accessibility

- `ArrowDown` and `ArrowUp` wrap through the result list.
- `Enter` navigates to the active item.
- `activeIndex` is clamped to the current list length, so a shrinking result
  set never indexes out of bounds.
- The overlay uses `role="dialog"`, `aria-modal="true"`, and a translated
  `aria-label`; the list uses `role="listbox"`.
- The input receives focus on the next animation frame after opening.
- There are intentionally no open/close animations, keeping repeated keyboard
  invocation instant.

### 3.4 Result composition

Results are a single flat list:

1. Problem hits first: `code — name`, with a points subtitle and a route of
   `/problem/<encodeURIComponent(code)>`.
2. Navigation actions second: Home, Problems, Live IDE, Submissions, Status,
   Contests, Rankings, Organizations, Blog, About.
3. Authenticated users also get Settings; staff, superusers, and any non-`none`
   admin tier also get Admin.

When the query is empty, only the first six navigation actions are shown.
Filtering is case-insensitive against the translated label and the path.

---

## 4. Markdown, HTML & Math Rendering

`MathMarkdown` is the only renderer for user-authored problem statements,
blogs, comments, and contest text.

### 4.1 Pipeline

```text
raw content
  -> normalizeMathDelimiters()      \( \) -> $ $, \[ \] -> $$ $$
  -> sanitizeMarkdownSource()
       -> mask fenced code, inline code, $$...$$, $...$
       -> strip forbidden raw HTML and dangerous Markdown URIs inside masks
       -> DOMPurify.sanitize(...)
       -> restore masked segments
  -> ReactMarkdown
       -> remark-gfm, remark-math
       -> rehype-katex (trust: false, throwOnError: false)
       -> rehype-sanitize (custom KaTeX/SVG schema)
```

### 4.2 DOMPurify layer

The pre-sanitizer uses `dompurify` with:

- `FORBID_TAGS`: `script`, `iframe`, `object`, `embed`, `svg`, `math`, `style`,
  `form`, `input`, `button`, `textarea`, `select`, `meta`, `base`.
- `FORBID_ATTR`: `style`, `onerror`, `onload`, `onclick`, `onmouseover`,
  `onfocus`, `onblur`, `autofocus`, `srcdoc`.
- `ALLOWED_URI_REGEXP`: `^(?:(?:https?|mailto):|\/media\/|\/avatars\/|#)`.

Fenced code, inline code, and TeX segments are temporarily replaced with
`@@TYYOJ_SEG_<n>@@` placeholders so DOMPurify does not rewrite `<`, `&`, or
backslashes inside code. Before masking, forbidden raw HTML tags are stripped
from those segments and dangerous Markdown link targets (`javascript:`,
`vbscript:`, `data:`) are rewritten to `#blocked`. Placeholders are restored
after purification.

### 4.3 rehype-sanitize layer

After DOMPurify, `rehype-sanitize` runs with a schema that extends the default
GitHub schema with the KaTeX/MathML/SVG element and attribute set needed for
rendered formulas (`math`, `semantics`, `mrow`, `mi`, `mo`, `mn`, `msup`,
`msub`, `mfrac`, `msqrt`, `mroot`, `mtable`, `mtr`, `mtd`, `mtext`,
`annotation`, `annotation-xml`, `svg`, `path`, `g`, `line`, `rect`, `circle`,
`text`, `tspan`, `span`, `div`, plus `className`, `viewBox`, `d`, `fill`,
`stroke`, dimensions, and anchor attributes). KaTeX itself runs with
`trust: false`, so `\href`, `\htmlClass`, and similar trust-dependent commands
are not honored.

The two layers are deliberately redundant: DOMPurify handles raw HTML and URI
schemes, while the rehype schema constrains the final React element tree.

---

## 5. Isolated Custom-Script Sandbox

Users may store a personal JavaScript snippet. It is executed only inside a
dedicated, opaque-origin iframe, never in the app origin.

### 5.1 Mount conditions

`CustomScriptExecutor` renders the iframe only when all of the following hold:

- A token exists.
- `user.custom_script_enabled` is true.
- `user.custom_script` is non-empty after trimming.
- The current route is **not** sensitive.

Sensitive prefixes are `/admin`, `/settings`, `/login`, and `/register`.
Matching is exact or prefix-plus-`/`, so `/administrator` is not accidentally
treated as `/admin`, while `/admin/media` and `/settings/profile` are blocked.

On a sensitive route the component returns `null`, unmounting the iframe and
dropping any running script.

### 5.2 Sandbox document

`public/custom-script-sandbox.html` loads only
`/custom-script-sandbox.js`. The iframe is created with:

```html
<iframe src="/custom-script-sandbox.html" sandbox="allow-scripts" ... />
```

There is no `allow-same-origin`, no `allow-top-navigation`, no `allow-forms`, no
`allow-popups`, and no `allow-modals`. The sandboxed document therefore has an
opaque origin (`null`): it cannot read the parent DOM, `document.cookie`,
`localStorage`, `sessionStorage`, IndexedDB, or authenticated same-origin
responses.

### 5.3 Message contract

The parent posts:

```js
win.postMessage({ type: 'TYYOJ_EXEC_CUSTOM_SCRIPT', code: scriptCode }, '*');
```

The sandbox listener:

1. Ignores any message whose `event.source` is not `window.parent`.
2. Ignores messages whose `type` is not `TYYOJ_EXEC_CUSTOM_SCRIPT`.
3. Ignores non-string `code`.
4. Compiles and runs the code with `new Function(code)` inside `try/catch`.
5. Logs failures to the sandbox console only.

The sandbox page is served with a dedicated CSP that allows `'unsafe-eval'` for
this one path and sets `connect-src 'none'`, so the script cannot exfiltrate
data over the network even though it can execute. The main app origin keeps
`script-src 'self'` with no `'unsafe-eval'`.

### 5.4 Residual risk

The sandbox prevents DOM, storage, cookie, and network access, but it cannot
prevent CPU or memory exhaustion inside the iframe. The mitigation is
route-scoped mounting plus unmounting on sensitive routes; operators should
treat user scripts as untrusted and keep the iframe hidden and non-essential.

---

## 6. 1:1 WebP Avatar Crop Flow

Avatar upload is a two-stage flow: the client provides crop intent, and the
server performs the authoritative decode, crop, resize, and encode.

### 6.1 Client crop (`AvatarCropModal`)

- A 280×280 square viewport shows the selected image at
  `baseScale = VIEWPORT_SIZE / min(naturalWidth, naturalHeight)`, multiplied by
  a zoom factor from `1.0` to `3.0` in `0.05` steps.
- Pointer drag pans the image; offsets are clamped so no empty space enters the
  square viewport.
- The crop rectangle is computed in **source pixels**:
  `rawSize = round(VIEWPORT_SIZE / effectiveScale)`,
  `size = max(1, min(rawSize, naturalWidth, naturalHeight))`,
  `x` and `y` clamped to the remaining source bounds.
- The displayed output size is `min(size, 512)`.
- A 96×96 `<canvas>` renders a live circular preview using
  `ctx.drawImage(img, cropX, cropY, cropSize, cropSize, 0, 0, 96, 96)`.
- Object URLs are created with `URL.createObjectURL(file)` and revoked on
  unmount.
- Confirmation sends `multipart/form-data` to
  `POST /api/v2/user/settings/avatar` with:
  - `avatar`: the original `File`
  - `crop_x`, `crop_y`, `crop_size`: integer source-pixel coordinates

The client crop is a UX preview only. The server never trusts the supplied
coordinates or the file extension.

### 6.2 Server-authoritative processing

The backend repeats the safety checks and owns the final pixels:

1. Enforce an 8 MiB upload cap.
2. Reject SVG, XML, HTML, and script polyglots by inspecting the leading bytes.
3. Accept only PNG, JPEG, WebP, or GIF magic signatures.
4. Decode with a maximum source dimension of `12000×12000` to bound
   decompression bombs.
5. Convert to RGBA8, which strips EXIF/IPTC/XMP/comment metadata.
6. Clamp the requested crop to the source bounds; if no crop is supplied,
   center-crop a `min(W, H)` square.
7. Resize the square to `S = min(cropSize, 512)` with Lanczos3, never upscaling.
8. Encode WebP at quality `85`.
9. Write `/avatars/<64-hex-id>.webp` and return that URL.

The resulting asset is always a 1:1 WebP no larger than `512×512`.

### 6.3 Rendering (`UserAvatar`)

`UserAvatar` accepts an `avatarUrl` only when it starts with `/avatars/` or
`/media/`. Any other value, including an absolute external URL, is ignored.
Images are `loading="lazy"`, `object-cover`, and fall back to a deterministic
two-letter monogram with a palette derived from the username hash. A failed
image load also falls back to the monogram, so a broken avatar never leaves a
blank frame.

---

## 7. Owner Cloudflared Control Plane UI

`AdminCloudflaredPanel` is the browser control surface for the
`tyyoj-cloudflared` Podman container. It is rendered only when
`user.admin_tier === 'owner'` on the `cloudflared` tab of `AdminView`; the tab
itself is not added to the tab list for any other tier. The backend independently
enforces owner authorization on every endpoint.

### 7.1 Data flow

| Action | Endpoint | Method |
| --- | --- | --- |
| Load configuration + runtime | `/api/v2/admin/cloudflared` | `GET` |
| Save configuration | `/api/v2/admin/cloudflared` | `PUT` |
| Restart the tunnel container | `/api/v2/admin/cloudflared/restart` | `POST` |
| Fetch sanitized logs | `/api/v2/admin/cloudflared/logs` | `GET` |

All calls send `Authorization: Bearer <token>`. The panel keeps form state in
React and never persists secrets in the browser.

### 7.2 Configuration model

The panel edits:

- **Enablement and auth mode:** `enabled`, `auth_mode` (`token` or
  `credentials`), optional `tunnel_id`.
- **Secrets:** a Zero Trust tunnel token or a credentials JSON object. Stored
  secrets are represented only by `has_token` / `has_credentials` booleans; the
  API never returns the secret value. Inputs are write-only, with optional
  `clear_token` / `clear_credentials` flags and show/hide toggles for the
  current entry.
- **Transport and edge:** `protocol` (`auto`/`quic`/`http2`),
  `edge_ip_version` (`auto`/`4`/`6`), `ha_connections` (1–8), `loglevel`,
  `transport_loglevel`, `metrics_enabled`, `metrics_port`,
  `no_autoupdate`, `grace_period_seconds`, `retries`, `warp_routing_enabled`.
- **Origin request:** `connect_timeout_seconds`, `tls_timeout_seconds`,
  `tcp_keepalive_seconds`, `keepalive_connections`,
  `keepalive_timeout_seconds`, `no_tls_verify`, `origin_server_name`,
  `http_host_header`, `disable_chunked_encoding`, `proxy_address`.
- **Ordered ingress rules:** `hostname`, optional `path`, `service`, plus
  optional `no_tls_verify`, `origin_server_name`, and `http_host_header` per
  rule.

Numeric inputs pass through `parseFiniteNumber`, so empty or invalid text never
becomes `NaN` in the JSON payload. Rule order is editable with up/down controls
and rules can be added or removed.

### 7.3 Ingress and origin contract

The default and recommended service target is the unified Nginx ingress inside
the `tyyoj-net` network:

```text
http://tyyoj-nginx:7729
```

The terminal rule is `http_status:404`. Cloudflared must never target live HTTP
on port 80; local browser access is `http://localhost:7729/` and the container
reaches Nginx at `http://tyyoj-nginx:7729`. The panel's preview renders the
generated `/var/cloudflared/config.yml` for operator review before saving.

### 7.4 Lifecycle and observability

- Saving validates and persists the configuration, then returns the refreshed
  config plus runtime snapshot.
- Restart is disabled unless the tunnel is enabled; it calls the restart
  endpoint and updates the runtime badge (`stopped`, provisioning, running,
  error) and uptime/health text.
- Logs are fetched on demand into a collapsible drawer that mirrors
  `podman logs --tail 100 tyyoj-cloudflared`. The backend sanitizes the output
  before returning it; the UI renders it as plain text inside `<pre>`, never as
  HTML.
- Runtime errors from the backend are displayed as text, not injected markup.

### 7.5 Bilingual and responsive requirements

Every label, hint, status badge, toast, and validation message in the panel has
matching `vi` and `en` keys. The panel collapses from a multi-column grid to a
single column on mobile and keeps the ingress rule editor usable without
horizontal overflow.

---

## 8. Theme, Language & Responsiveness

- **Anti-FOUC:** `theme-init.js` runs before paint and toggles the root `dark`
  class from `tyyoj-theme` or the system preference.
- **Theme parity:** light and dark classes are applied together in every
  component (`bg-* dark:bg-*`, `text-* dark:text-*`, `border-* dark:border-*`).
- **Bilingual parity:** `I18nContext` dictionaries must contain identical key
  sets for `vi` and `en`; missing keys are treated as defects, including in
  admin panels, the command palette, avatar dialogs, and Cloudflared controls.
- **Responsive parity:** layouts are verified at `390px`, `768px`, `1024px`, and
  `1440px`; no page may exceed the viewport width.

---

## 9. Blog & Editorial System

- **Hub (`src/views/BlogView.tsx`, `/blog`):** Category cards (`Problem Editorials`, `Contest Recaps`, `Olympiad Announcements`), search (`?q=`), tag and organization filters, bilingual localized excerpts, multi-author `UserAvatar` chips, comment counters, `+ Write New Post` CTA (`/posts/new`), and paginated feed (`GET /api/v2/blog`).
- **Article Detail & Comments (`src/views/BlogPostDetailView.tsx`, `/blog/:slug`):** Renders full Markdown/KaTeX post body via `MathMarkdown`, status badges (`Sticky`, `Global`, `Organization`, `Private`, `Scheduled`), edit/delete/translation actions for permitted editors, and threaded comments (`POST/DELETE /api/v2/blog/:slug/comments`).
- **Editorial Composer (`src/views/BlogEditorView.tsx`, `/posts/new`, `/posts/:slug/edit`):** Guarded by `ProtectedRoute`; pairs `SearchableUserMultiSelect` (`Authors`), organization scoping, `Publish after` scheduling, visibility toggles, tag suggestions, and dual `MartorMarkdownEditor` fields for Content and Summary.
- **Home Announcements (`src/views/HomeView.tsx`):** Surfaces global editorial updates via `GET /api/v2/blog?global_only=true&limit=3`.
- **Admin Blog Studio (`src/components/AdminBlogPanel.tsx`):** Lazy-loaded inside `AdminView` (`/admin` `blogs` tab) featuring list filters, auto/manual slugging, dual-pane `Available tags <-> Chosen tags` curation with inline `+` tag creation, split Date/`Today` & Time/`Now` scheduling, collapsible Summary, OpenGraph image preview, bilingual `TranslationModal`, and `Save` / `Save and add another` / `Save and continue editing` workflows.

---

## 10. Numeric Problem Difficulty Ratings & Profile Brackets

Problem difficulty in `ProblemsView`, `ProblemDetailView`, problem editors, and `ProfileView` uses numeric `difficulty_rating` (`0..=4000`, default `800`) rather than legacy `1..=5` star ratings:

| Rating Range | Canonical Tier | Badge Color |
| --- | --- | --- |
| `< 1200` | Newbie | Gray |
| `1200–1399` | Pupil | Green |
| `1400–1599` | Specialist | Cyan |
| `1600–1899` | Expert | Blue |
| `1900–2099` | Candidate Master | Violet |
| `2100–2399` | Master | Orange |
| `2400+` | Grandmaster | Red |

- **Directory filtering & sorting (`ProblemsView`):** Queries `GET /api/v2/problems?min_rating=&max_rating=&sort=rating_asc|rating_desc`. Legacy `1..=5` star filter values or editor inputs convert automatically on the backend to `800, 1200, 1600, 2000, 2400`.
- **Profile rating breakdown (`ProfileView`):** Consumes `rating_brackets` from `GET /api/v2/user/:username` across 8 solved-problem brackets (`<1000`, `1000-1199`, `1200-1399`, `1400-1599`, `1600-1899`, `1900-2099`, `2100-2399`, `2400+`).
- **UI parity:** All tier labels, range filters, sort labels, and profile bracket tooltips enforce 100% `vi`/`en` dictionary parity (`I18nContext`) and Light/Dark contrast parity.

---

## 11. Admin Account & Profile Studio UI

The `/admin` (`users` tab) control plane (`src/components/AdminUsersPanel.tsx` + `src/components/AdminUserEditorModal.tsx`) replaces inline user rows with a dedicated management directory and two-tab user studio:

- **Searchable, Filterable Directory (`AdminUsersPanel.tsx`):** Debounced query filtering (`q`), status (`active`, `inactive`, `banned`, `staff`), and `admin_tier` selectors backed by paginated `GET /api/v2/admin/users`, quick moderation/security indicators (`Banned`, `Muted`, `Unlisted`, `2FA`), and `+ Add user` / Edit / Delete actions.
- **Two-Tab Studio (`AdminUserEditorModal.tsx`):**
  - **Account & Permissions tab:** Username, First/Last Name, Email, Argon2id password creation & inline administrative password reset (`POST /api/v2/admin/users/:id/password` with immediate session revocation notice), Active / Banned switches, `admin_tier` & custom `media_quota_bytes` defaults (`2 GB` / `512 MB`), inline `+ Create Group` (`POST /api/v2/admin/groups`), and dual-pane `Groups`, `Direct User Permissions`, and `Organizations` selectors with computed **Effective Permissions** preview.
  - **Profile, Moderation & Security tab:** Avatar preview & admin clear (`DELETE /avatar`), `display_rank`, `display_name_override`, `badges`, `display_badge`, live `MathMarkdown` `about` preview, points/rating/timezone/UI/editor preferences, moderation (`comment_mute`, `is_unlisted`, `allow_tagging`, `ban_reason`, internal staff-only `internal_notes`), `ip_allowlist` CIDR rules, `current_contest_id`, 2FA reset (`POST /reset-2fa`), and WebAuthn credential revocation (`DELETE /webauthn/:cred_id`).
- **Strict Owner & Workflow Safety:** Non-owner staff see read-only owner protection warnings when viewing `owner` accounts (backed by `403 Forbidden` server guards), and editors support **Save**, **Save and add another**, and **Save and continue editing** flows.

---

## 12. Build & Quality Gates

The frontend ships only when all of these pass:

```text
npx tsc --noEmit
npm run lint        # eslint --max-warnings=0
npm run build       # tsc && vite build
```

`npm run build` produces the offline `dist/` bundle served by the unified Nginx
ingress on port `7729`. No build step downloads runtime assets from an external
CDN.
