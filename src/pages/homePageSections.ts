import { lazyWithPreload } from '../lib/lazyWithPreload';

// The homepage's code-split sections that are part of the server-rendered HTML.
// main.tsx preloads them before hydrating a homepage, so their server markup is
// adopted instead of collapsing to the Suspense fallback and back (CLS ~0.6).
export const CustomBundleBuilder = lazyWithPreload(() =>
  import('@/components/CustomBundleBuilder').then((m) => m.CustomBundleBuilder),
);

export const CuratedBundlesSection = lazyWithPreload(() =>
  import('../components/sections/CuratedBundlesSection').then((m) => m.CuratedBundlesSection),
);

/** `/`, `/om` and `/sa` (with or without a trailing slash). */
export const isHomePagePath = (pathname: string): boolean => /^\/(?:om|sa)?\/?$/.test(pathname);

export const preloadHomePageSections = () =>
  Promise.all([CustomBundleBuilder.preload(), CuratedBundlesSection.preload()]);
