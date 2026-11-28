# `tyyoj-frontend` Architecture & UX Engineering

## 1. Bundle & Performance Architecture
- Code-split route chunks (`React.lazy` + skeleton `RouteFallback`) keep every production bundle under 500 kB.
- Global `CommandPalette` (`Ctrl+K` / `Cmd+K`) queries debounced `/api/v2/problems` search results with instant keyboard navigation and zero heavy layout animations.
- Debounced server-side pagination (`PaginationBar`) pairs with Redis single-flight backend responses for fast browsing under load.

## 2. Theme, Bilingual Parity & Accessibility
- `I18nContext.tsx` guarantees 1:1 translation key symmetry across Vietnamese (`vi`) and English (`en`), including admin tools (`AdminCloudflaredPanel`, `AdminMediaPanel`, contest/problem editors).
- All primary headers and multi-tab Admin controls remain responsive across `390px` mobile through `1440px` desktop without horizontal clipping or overflow.
