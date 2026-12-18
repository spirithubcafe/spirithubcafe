import { createElement, lazy, useState } from 'react';
import type { ComponentType } from 'react';

export type PreloadableComponent<P extends object> = ComponentType<P> & {
  /** Loads the module once (retried after a failure) and resolves with the component. */
  preload: () => Promise<ComponentType<P>>;
};

/**
 * `React.lazy` for code-split components that are also server-rendered.
 *
 * A plain lazy component suspends on its first render even when its chunk has
 * already been fetched. During hydration that leaves its Suspense boundary
 * dehydrated, and any early context update then makes React drop the server
 * markup and show the fallback until the chunk arrives: the content vanishes
 * and comes back (a large layout shift). Call `preload()` before
 * `hydrateRoot` (see `src/main.tsx`): once it has resolved, this renders the
 * loaded module directly, so hydration adopts the server markup in one pass.
 */
export function lazyWithPreload<P extends object>(load: () => Promise<ComponentType<P>>): PreloadableComponent<P> {
  let loaded: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;

  const preload = (): Promise<ComponentType<P>> => {
    pending ??= load().then(
      (component) => {
        loaded = component;
        return component;
      },
      (error: unknown) => {
        pending = undefined;
        throw error;
      },
    );
    return pending;
  };

  const LazyComponent = lazy(async () => ({ default: await preload() }));

  function Preloadable(props: P) {
    // Chosen once per instance, so the element type never changes after mount.
    const [Component] = useState<ComponentType<P>>(() => loaded ?? LazyComponent);
    return createElement(Component, props);
  }

  return Object.assign(Preloadable, { preload });
}
