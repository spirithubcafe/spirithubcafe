import { lazyWithPreload } from '../../lib/lazyWithPreload';

// Server-rendered on every storefront page; main.tsx preloads it before
// hydration on phones so the bar does not vanish and reappear on load.
export const MobileBottomNav = lazyWithPreload(() => import('./MobileBottomNav').then((m) => m.MobileBottomNav));

/** Same breakpoint as the bar's `md:hidden`: it is only visible below 768px. */
export const MOBILE_BOTTOM_NAV_MEDIA_QUERY = '(max-width: 767.98px)';
