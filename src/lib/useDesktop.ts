// True on a computer-sized screen (or a tablet in landscape): the app switches to the desktop
// layout with a sidebar and side-by-side panels.
import { useEffect, useState } from 'react';

export const DESKTOP_QUERY = '(min-width: 1024px)';

export function useDesktop(): boolean {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(DESKTOP_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(DESKTOP_QUERY);
    if (!mq) return;
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return on;
}
