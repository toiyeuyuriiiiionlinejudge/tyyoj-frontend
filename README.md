# `tyyoj-frontend` — Zero-CDN React 19 SPA

Modern, bilingual (`vi` & `en`), Light/Dark/System themed Single Page Application for **Toi Yêu Yuri Online Judge (`TYYOJ`)**, built with React 19, TypeScript, Vite, Tailwind CSS, CodeMirror 6, and locally bundled KaTeX + `@fontsource/*` web fonts — served behind Nginx on **Port `7729`**.

---

## 🧩 UI Views & Components (`src/`)

### Pages (`src/views/`)
- `HomeView.tsx`, `ProblemsView.tsx`, `ProblemDetailView.tsx`, `ProblemDataEditorView.tsx`
- `ContestsView.tsx`, `ContestDetailView.tsx`, `CreateContestView.tsx`
- `SubmissionsView.tsx`, `LiveIdeView.tsx`, `JudgeStatusView.tsx`
- `OrganizationsView.tsx`, `OrganizationDetailView.tsx`, `UsersView.tsx`, `ProfileView.tsx`, `SettingsView.tsx`
- `BlogView.tsx`, `AboutView.tsx`, `LoginView.tsx`, `AdminView.tsx`

### Key Shared Components (`src/components/`)
- `Navbar.tsx`, `Footer.tsx`, `CommandPalette.tsx` (`Ctrl+K` / `Cmd+K` zero-animation quick search across pages and `/api/v2/problems`), `PaginationBar.tsx`
- `MathMarkdown.tsx`, `MartorMarkdownEditor.tsx`, `VerdictBadge.tsx`, `StarDifficulty.tsx`
- `AvatarCropModal.tsx` (1:1 interactive square crop), `UserAvatar.tsx` (WebP avatars)
- `AdminCloudflaredPanel.tsx` (Owner-only `cloudflared` tab in `AdminView.tsx` managing Tunnel token/credentials, ingress builder targeting `http://tyyoj-nginx:7729`, live logs & `config.yml` preview), `AdminMediaPanel.tsx`, `WpAdminProblemEditor.tsx`, `WpAdminContestEditor.tsx`, `WpAdminOrganizationEditor.tsx`
- `CustomScriptExecutor.tsx` (renders personal scripts strictly inside isolated `/custom-script-sandbox.html` iframe)

---

## 🔒 Security, Themes & Asset Guarantees

- **Zero External CDNs**: Verified automatically by `test_no_cdn_assets.sh` against `src/`, `public/`, and `dist/`.
- **Strict CSP Compliance**: Designed for `script-src 'self'`; no unsafe inline scripts in the main app origin, and `/logo.webp` Native WebP assets across navbar and OpenGraph metadata.
- **Light & Dark Theme Parity**: `ThemeContext.tsx` (`light`, `dark`, `system`) paired with `/theme-init.js` anti-FOUC initialization before first paint.
- **100% `vi` & `en` i18n Key Parity**: Enforced via automated AST/regex verification in `src/context/I18nContext.tsx`.

---

## ✅ Typecheck, Lint & Build (Zero Warnings)

```bash
npx tsc --noEmit
npm run lint      # eslint . --max-warnings=0
npm run build     # Vite production bundle (< 500 kB per chunk)
```

See [Frontend Architecture & Security Guide](docs/ARCHITECTURE.md).
