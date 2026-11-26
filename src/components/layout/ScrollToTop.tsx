import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

export function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const previousPathname = useRef(pathname);

  useLayoutEffect(() => {
    // Let the browser restore the saved position for Back and Forward.
    if (previousPathname.current !== pathname && navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    previousPathname.current = pathname;
  }, [pathname, navigationType]);

  return null;
}
