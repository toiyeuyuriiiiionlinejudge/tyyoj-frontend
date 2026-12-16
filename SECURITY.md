# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Security Architecture & Runbooks

Toi Yêu Yuri Online Judge (`TYYOJ` / `toiyeuyuriiiiionlinejudge`) enforces
defense-in-depth controls across edge rate limiting (Nginx + Redis sliding
window), strict sandbox isolation (Podman rootless containers with
`--network=none`, `--read-only`, `--cap-drop=ALL`, `--pids-limit=32`), Argon2id +
`HttpOnly`/`SameSite=Lax` sessions, TOTP anti-replay, WebAuthn monotonic
`sign_count`, SSRF filtering, and integrity-verified chunked uploads:

- Threat Model & Security Architecture: `/docs/#/security/THREAT_MODEL_AND_ARCHITECTURE.md` (`tyyoj-docs`)
- Rate Limiting & Abuse Prevention: `/docs/#/security/RATE_LIMITING_AND_ABUSE_PREVENTION.md`
- Podman & Host Hardening Guide: `/docs/#/security/PODMAN_AND_HOST_HARDENING.md`
- Incident Response Runbook: `/docs/#/security/INCIDENT_RESPONSE_RUNBOOK.md`

This document covers the browser-side controls specific to `tyyoj-frontend`:
the Content-Security-Policy, zero-CDN asset policy, custom-script isolation,
Markdown sanitization, avatar upload validation, token handling, and the
owner-only Cloudflared panel.

---

## 1. Content-Security-Policy

CSP is delivered by the unified Nginx ingress on port `7729`; the frontend does
not rely on meta-tag CSP. There are two policies: one for the application
origin and one narrow exception for the custom-script sandbox path.

### 1.1 Application origin

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self' data:;
connect-src 'self' ws: wss:;
frame-src 'self' https: http:;
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'self'
```

Security properties:

- `script-src 'self'` means no inline scripts, no `eval`, no `new Function`, and
  no third-party script origin in the app document. The only startup script is
  the same-origin `/theme-init.js` file.
- `object-src 'none'` blocks plugin/embed execution.
- `base-uri 'self'` prevents `<base>` injection from rewriting relative URLs.
- `form-action 'self'` prevents credential exfiltration through injected forms.
- `frame-ancestors 'self'` blocks external clickjacking frames.
- `connect-src 'self' ws: wss:` permits the app origin plus the same-host
  WebSocket upgrade used by Socket.IO. It does not permit arbitrary origins.
- `img-src` and `font-src` allow `data:` and `blob:` for locally generated
  previews and bundled font data, but not remote hosts.
- `style-src` keeps `'unsafe-inline'` because React and the component library
  apply inline `style` attributes for layout and theme values. This does not
  permit script execution.

### 1.2 Custom-script sandbox exception

Only `/custom-script-sandbox.html` and its same-origin script receive:

```text
default-src 'none';
script-src 'self' 'unsafe-eval';
style-src 'unsafe-inline';
connect-src 'none';
object-src 'none';
base-uri 'none';
form-action 'none';
frame-ancestors 'self'
```

- `'unsafe-eval'` is required because the sandbox runs the user's snippet with
  `new Function(code)`. It is scoped to this path only; the app origin never
  receives it.
- `connect-src 'none'` blocks `fetch`, `XMLHttpRequest`, WebSocket, EventSource,
  and beacon exfiltration from the sandbox.
- `default-src 'none'` and `base-uri 'none'` block subresource loads and base
  rewriting.
- `form-action 'none'` blocks form-based exfiltration.
- `frame-ancestors 'self'` allows the app to embed the sandbox but prevents
  third-party framing.

### 1.3 CSP verification

Deployments should verify the live headers, not just the source configuration:

```text
curl -sI http://localhost:7729/ | grep -i content-security-policy
curl -sI http://localhost:7729/custom-script-sandbox.html | grep -i content-security-policy
```

The first must contain `script-src 'self'` without `'unsafe-eval'`. The second
must contain `'unsafe-eval'` and `connect-src 'none'`.

---

## 2. Zero-CDN and Supply-Chain Policy

The frontend must remain fully functional with no external origin reachable.

- No external CDN URLs for JavaScript, CSS, fonts, images, icons, or docs.
- Fonts are self-hosted through `@fontsource/inter` and
  `@fontsource/jetbrains-mono` imports in `src/main.tsx`.
- KaTeX CSS and its fonts are imported from the local `katex` package and
  emitted into the build.
- CodeMirror, Socket.IO, React, React Router, TanStack Query, Markdown, and
  Lucide are npm dependencies bundled by Vite.
- Branding uses local `/logo.webp` and `/favicon.ico`; OpenGraph metadata also
  points at `/logo.webp`.
- `index.html` contains no inline script and no remote `<link>` or `<script>`.
- `public/theme-init.js` is a same-origin file served under `script-src 'self'`.

Supply-chain controls:

1. Dependencies are pinned through the lockfile and installed in CI, not fetched
   at runtime by the browser.
2. `npm run build` runs `tsc` first, so type errors fail the release.
3. `npm run lint` runs `eslint --max-warnings=0`.
4. Any new dependency that injects a remote runtime URL is rejected in review.
5. CSP `script-src 'self'` provides a last line of defense if a dependency
   attempts to load or eval remote code.

---

## 3. Custom-Script Sandbox Isolation

Users can store a personal JavaScript snippet. It is untrusted code and is
handled as such.

### 3.1 Isolation boundary

`CustomScriptExecutor` creates:

```html
<iframe
  src="/custom-script-sandbox.html"
  sandbox="allow-scripts"
  aria-hidden="true"
  class="hidden"
/>
```

The absence of `allow-same-origin` is the critical control. The framed document
receives an opaque origin (`null`), so it cannot:

- Read or modify the parent DOM.
- Read `document.cookie` or the parent's `localStorage` / `sessionStorage`.
- Call same-origin APIs with the user's credentials.
- Navigate the top-level page (`allow-top-navigation` is absent).
- Open popups, submit forms, or use modals (`allow-forms`, `allow-popups`, and
  `allow-modals` are absent).

`connect-src 'none'` in the sandbox CSP additionally blocks all network APIs, so
even a script that obtains a value cannot send it out.

### 3.2 Execution gating

The iframe is mounted only when:

- The user is authenticated and has a token.
- `custom_script_enabled` is true.
- The script is non-empty after trimming.
- The current route is not `/admin`, `/settings`, `/login`, or `/register`
  (exact match or `/<prefix>/…`).

On a sensitive route the component returns `null`; React unmounts the iframe and
the script stops. This prevents a user script from observing admin forms,
settings secrets, or login credentials.

### 3.3 Message validation

Parent to sandbox:

```js
win.postMessage({ type: 'TYYOJ_EXEC_CUSTOM_SCRIPT', code }, '*');
```

The target origin is `'*'` because the sandbox origin is opaque and cannot be
named. The sandbox compensates by checking `event.source === window.parent`
before reading the payload. It also requires `type ===
'TYYOJ_EXEC_CUSTOM_SCRIPT'` and a string `code`. Unknown messages are ignored.
Execution is wrapped in `try/catch`; errors are logged only inside the sandbox.

### 3.4 Residual risk and operator guidance

The sandbox cannot prevent CPU or memory exhaustion inside the iframe, and it
cannot forcibly terminate a tight loop from the parent. Mitigations:

- Keep the iframe hidden and non-essential.
- Unmount it on all sensitive routes.
- Treat the feature as opt-in per user.
- Monitor browser responsiveness and disable the feature for abusive accounts.

---

## 4. Markdown, HTML and Math Sanitization

`MathMarkdown` renders all user-authored rich text. It applies two independent
sanitization layers before content reaches the DOM.

### 4.1 DOMPurify layer

`DOMPurify.sanitize` runs on the Markdown source with:

- Forbidden tags: `script`, `iframe`, `object`, `embed`, `svg`, `math`, `style`,
  `form`, `input`, `button`, `textarea`, `select`, `meta`, `base`.
- Forbidden attributes: `style`, `onerror`, `onload`, `onclick`, `onmouseover`,
  `onfocus`, `onblur`, `autofocus`, `srcdoc`.
- Allowed URI pattern:
  `^(?:(?:https?|mailto):|\/media\/|\/avatars\/|#)`.

This blocks `javascript:`, `vbscript:`, and `data:` link targets while allowing
normal web links, email links, local media, local avatars, and fragments.
Dangerous Markdown link targets are additionally rewritten to `#blocked` by a
dedicated regular expression.

Fenced code blocks, inline code, `$$…$$`, and `$…$` spans are masked with
`@@TYYOJ_SEG_<n>@@` placeholders so the sanitizer does not corrupt code or TeX.
Forbidden raw HTML and dangerous URIs inside those masked segments are stripped
before masking. Placeholders are restored only after purification.

### 4.2 rehype-sanitize layer

After DOMPurify, `react-markdown` parses the source and `rehype-sanitize` applies
a schema that extends the default GitHub schema with only the KaTeX/MathML/SVG
elements and attributes required for formula rendering. KaTeX runs with
`trust: false`, disabling trust-dependent commands such as `\href` and
`\htmlClass`.

The two layers are intentionally redundant. A bypass would need to survive both
DOMPurify's HTML/URI filtering and the final rehype element/attribute schema.

### 4.3 Output handling

- Markdown is rendered as React elements, not as a raw `dangerouslySetInnerHTML`
  blob.
- Cloudflared logs and other operational text are rendered as plain text inside
  `<pre>`, never as HTML.
- User avatars are restricted to `/avatars/` and `/media/` paths (see below).

---

## 5. Avatar Upload Security

Avatar handling is split between a client crop preview and a
server-authoritative processor. The client is never trusted.

### 5.1 Client responsibilities

`AvatarCropModal`:

- Accepts a `File` from the user.
- Creates a temporary object URL and revokes it on unmount.
- Computes a 1:1 source-pixel crop rectangle from the 280×280 viewport and a
  zoom range of 1.0–3.0.
- Shows a 96×96 canvas preview.
- Sends the original file plus `crop_x`, `crop_y`, and `crop_size` to
  `POST /api/v2/user/settings/avatar` with the bearer token.

The client does not encode WebP, does not trust the file extension, and does not
decide the final dimensions.

### 5.2 Server-authoritative validation

The backend must enforce, and does enforce, the following before writing a file:

1. Authenticated, non-banned user.
2. Maximum upload size `8 MiB`.
3. Leading-byte rejection of SVG, XML, HTML, and script polyglots.
4. Raster magic-byte allowlist: PNG, JPEG, WebP, GIF.
5. Maximum source dimension `12000×12000` to bound decompression bombs.
6. RGBA8 conversion, which strips EXIF/IPTC/XMP/comment metadata.
7. Crop coordinates clamped to the source bounds; a missing crop center-crops a
   `min(W, H)` square.
8. Output square `S = min(cropSize, 512)`, resized with Lanczos3 and never
   upscaled.
9. WebP encoding at quality `85`.
10. Filename `/avatars/<64-hex-id>.webp`, where the ID is server-generated.

The response URL is a same-origin `/avatars/…webp` path. SVG and animated
metadata-bearing formats are never served as avatars.

### 5.3 Rendering allowlist

`UserAvatar` renders an image only when the URL starts with `/avatars/` or
`/media/`. Absolute URLs, `data:` URLs, and protocol-relative URLs are ignored
and replaced by a deterministic monogram. A failed load also falls back to the
monogram. This prevents an attacker-controlled profile field from turning into
an arbitrary image or tracking-pixel load.

---

## 6. Authentication and Authorization in the Browser

- The bearer token is stored under `tyyoj_token` in `localStorage` and attached
  as `Authorization: Bearer <token>` to API requests.
- On startup and on token change, `AuthProvider` validates the token against
  `GET /api/v2/auth/me`. A non-OK response clears the token and user state.
- `logout()` removes the token and clears the user.
- `ProtectedRoute` redirects unauthenticated users to `/login` and renders a 403
  view for insufficient staff/superuser/owner/permission tiers.

Important boundaries:

1. `ProtectedRoute` is a UX control. It is not an authorization boundary.
2. Every protected API endpoint must independently authenticate the token and
   authorize the action on the server.
3. Because the token lives in `localStorage`, any successful XSS would be
   high-impact. The CSP, DOMPurify/rehype sanitization, and opaque-origin script
   sandbox are the primary mitigations.
4. Tokens must never be placed in URLs, logs, analytics events, or error
   messages.

---

## 7. Owner Cloudflared Panel Security

`AdminCloudflaredPanel` is rendered only for `user.admin_tier === 'owner'` on the
Cloudflared tab of `AdminView`. The backend independently enforces owner
authorization on `GET`/`PUT /api/v2/admin/cloudflared`,
`POST /api/v2/admin/cloudflared/restart`, and
`GET /api/v2/admin/cloudflared/logs`.

### 7.1 Secret handling

- Tunnel tokens and credentials JSON are write-only inputs.
- The API returns only `has_token` and `has_credentials` booleans, never the
  stored secret.
- Saving a blank secret field preserves the stored value; explicit
  `clear_token` / `clear_credentials` flags remove it.
- Show/hide toggles affect only the current unsaved input.
- Secrets are never written to `localStorage`, `sessionStorage`, URLs, or
  console logs.
- The `config.yml` preview is generated server-side; it must not embed secret
  material beyond what the operator explicitly entered.

### 7.2 Ingress safety

- The default service target is the unified Nginx ingress inside `tyyoj-net`:
  `http://tyyoj-nginx:7729`.
- The terminal rule is `http_status:404`.
- The panel and documentation never target live HTTP on port 80. Local access is
  `http://localhost:7729/`; container-to-container access is
  `http://tyyoj-nginx:7729`.
- Ingress rules are ordered and editable, so the operator can review the exact
  hostname/path/service mapping before saving.
- `no_tls_verify` is exposed but should remain off unless the operator has a
  specific internal-certificate reason.

### 7.3 Logs and rendering

- Logs are fetched on demand and rendered as plain text in a `<pre>` block.
- The backend sanitizes log output before returning it.
- Log text is never interpreted as HTML or injected into the DOM.
- Runtime status and error strings are displayed as text.

### 7.4 Operational controls

- Restart is disabled unless the tunnel is enabled.
- Numeric fields are parsed with a finite fallback, preventing `NaN` from
  reaching the JSON payload.
- The panel is bilingual (`vi`/`en`) and responsive, so security-relevant labels
  and warnings are never hidden by layout overflow.

---

## 8. Security Checklist for Frontend Changes

- [ ] No new external CDN, font, script, style, or image origin.
- [ ] Main app remains compatible with `script-src 'self'` (no `eval`, no
      `new Function`, no inline event handlers).
- [ ] The sandbox exception remains limited to
      `/custom-script-sandbox.html` with `connect-src 'none'`.
- [ ] User rich text goes through `MathMarkdown`; no raw
      `dangerouslySetInnerHTML` for untrusted content.
- [ ] Avatar URLs are restricted to `/avatars/` or `/media/` and the server
      re-validates the upload.
- [ ] New API calls attach the bearer token and handle `401` by clearing state.
- [ ] Owner-only controls are hidden in the UI **and** authorized on the server.
- [ ] Cloudflared ingress targets `http://tyyoj-nginx:7729`, never port 80.
- [ ] Vietnamese and English strings stay in parity.
- [ ] `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with zero
      warnings.

---

## Reporting a Vulnerability

The Toi Yêu Yuri Online Judge (`TYYOJ`) team takes the security of our platform
and sandbox execution engine seriously.

If you believe you have found a security vulnerability (such as a sandbox
escape, privilege escalation, SSRF, XSS, CSP bypass, or unauthorized data
access):

1. **Do NOT open a public GitHub issue.**
2. Email full vulnerability details, reproduction steps, and proof-of-concept
   steps to:
   - `toiyeuyuriiiii+onlinejudge@gmail.com`
   - `nguyenminhkhoi.nmk.dev@gmail.com`
3. We will acknowledge receipt within 24 hours and coordinate remediation per
   the Incident Response Runbook.
