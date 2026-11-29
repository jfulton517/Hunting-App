// The phone's compass heading (which way the top of the phone points), from the device's
// orientation sensor. iPhones ask permission on a tap; Android gives it with no prompt.
import { useCallback, useEffect, useRef, useState } from 'react';

export type HeadingStatus = 'off' | 'waiting' | 'on' | 'unsupported' | 'denied';

type OrientationEventIOS = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type PermissionAPI = { requestPermission?: () => Promise<'granted' | 'denied'> };

export function useHeading(): { heading: number | null; status: HeadingStatus; start: () => Promise<void>; stop: () => void } {
  const [heading, setHeading] = useState<number | null>(null);
  const [status, setStatus] = useState<HeadingStatus>(() => (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window ? 'off' : 'unsupported'));
  const cleanup = useRef<(() => void) | null>(null);
  const smooth = useRef<number | null>(null);

  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
    setStatus((s) => (s === 'unsupported' ? s : 'off'));
    setHeading(null);
  }, []);

  const start = useCallback(async () => {
    if (!('DeviceOrientationEvent' in window)) return setStatus('unsupported');
    const api = DeviceOrientationEvent as unknown as PermissionAPI;
    if (typeof api.requestPermission === 'function') {
      try {
        if ((await api.requestPermission()) !== 'granted') return setStatus('denied');
      } catch {
        return setStatus('denied');
      }
    }
    setStatus('waiting');
    const onEvent = (e: Event) => {
      const ev = e as OrientationEventIOS;
      let h: number | null = null;
      if (typeof ev.webkitCompassHeading === 'number') h = ev.webkitCompassHeading;
      else if (ev.absolute && ev.alpha != null) h = 360 - ev.alpha;
      if (h == null || Number.isNaN(h)) return;
      // Account for the screen being turned sideways.
      const angle = (screen.orientation?.angle ?? 0) as number;
      h = (h + angle + 360) % 360;
      // Light smoothing so the dial doesn't jitter (handles the 359° → 0° wrap).
      const prev = smooth.current;
      const next = prev == null ? h : (prev + (((h - prev + 540) % 360) - 180) * 0.25 + 360) % 360;
      smooth.current = next;
      setHeading(Math.round(next));
      setStatus('on');
    };
    const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(type, onEvent);
    cleanup.current = () => window.removeEventListener(type, onEvent);
    // No compass reading after a few seconds: this device has no usable compass.
    setTimeout(() => setStatus((s) => (s === 'waiting' ? 'unsupported' : s)), 4000);
  }, []);

  useEffect(() => () => cleanup.current?.(), []);
  return { heading, status, start, stop };
}
