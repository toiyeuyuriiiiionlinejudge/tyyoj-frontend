import { lazyWithPreload } from '../utils/lazyRoute.ts';

export const HomeView = lazyWithPreload(() =>
  import('../views/HomeView.tsx').then((m) => ({ default: m.HomeView }))
);
export const ProblemsView = lazyWithPreload(() =>
  import('../views/ProblemsView.tsx').then((m) => ({ default: m.ProblemsView }))
);
export const ContestsView = lazyWithPreload(() =>
  import('../views/ContestsView.tsx').then((m) => ({ default: m.ContestsView }))
);
export const UsersView = lazyWithPreload(() =>
  import('../views/UsersView.tsx').then((m) => ({ default: m.UsersView }))
);
export const BlogView = lazyWithPreload(() =>
  import('../views/BlogView.tsx').then((m) => ({ default: m.BlogView }))
);
export const PvpHubView = lazyWithPreload(() =>
  import('../views/PvpHubView.tsx').then((m) => ({ default: m.PvpHubView }))
);

export function preloadPublicRoute(pathname: string): Promise<void> {
  const clean = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  switch (clean) {
    case '/':
    case '/index.html':
      return HomeView.preload();
    case '/problems':
      return ProblemsView.preload();
    case '/contests':
      return ContestsView.preload();
    case '/ranking':
    case '/rankings':
    case '/leaderboard':
    case '/users':
      return UsersView.preload();
    case '/blog':
      return BlogView.preload();
    case '/pvp':
      return PvpHubView.preload();
    default:
      return Promise.resolve();
  }
}
