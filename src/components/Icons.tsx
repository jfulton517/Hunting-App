// HuntCoach icon set: crisp line icons in a field-tactical style (square ends, even 1.8 stroke),
// drawn on a 24×24 grid so they stay sharp at any size and take the current text color.
import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="square" strokeLinejoin="miter" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

/** Forecast: a barometer dial. */
export const IconForecast = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3.5 17a8.5 8.5 0 0 1 17 0" />
    <path d="M12 8.5v1.6M6 11l1.1 1.1M18 11l-1.1 1.1M3.5 17h1.6M20.5 17h-1.6" />
    <path d="M12 17l4.2-5" />
    <circle cx="12" cy="17" r="1.3" fill="currentColor" stroke="none" />
    <path d="M3.5 20.5h17" strokeWidth={1.2} />
  </Svg>
);

/** Hunt: a scope reticle. */
export const IconHunt = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

/** Whitetail buck, head-on. */
export const IconBuck = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.6 11.2c0 3.4 1 6.6 2.4 8.8 1.4-2.2 2.4-5.4 2.4-8.8z" />
    <path d="M9.6 11.6 5.8 10.2c.6 1.6 1.9 2.7 3.6 3M14.4 11.6l3.8-1.4c-.6 1.6-1.9 2.7-3.6 3" />
    <path d="M10.6 11C9.9 8 8.1 5.9 5 5.4M8.9 8.1 8.7 4.1M7 6.4 6.3 3.6M5 5.4 3.6 3.8" />
    <path d="M13.4 11c.7-3 2.5-5.1 5.6-5.6M15.1 8.1l.2-4M17 6.4l.7-2.8M19 5.4l1.4-1.6" />
  </Svg>
);

/** Strutting gobbler, fan spread. */
export const IconTurkey = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.8 16a9.2 9.2 0 0 1 18.4 0" />
    <path d="M12 6.8v3M7.2 8.4l1.8 2.4M16.8 8.4 15 10.8M4.2 11.6l2.8 1.3M19.8 11.6 17 12.9" />
    <path d="M9 21c-.6-1-.9-2.2-.9-3.4 0-2.3 1.7-4 3.9-4s3.9 1.7 3.9 4c0 1.2-.3 2.4-.9 3.4z" fill="currentColor" fillOpacity={0.25} />
    <path d="M12 13.6v-2.4" />
    <circle cx="12" cy="10.2" r="1.3" fill="currentColor" stroke="none" />
    <path d="M12.9 10.7c.5.6.5 1.6.1 2.3" strokeWidth={1.3} />
  </Svg>
);

/** Trail camera strapped to a tree. */
export const IconTrailCam = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="3.5" width="12" height="17" rx="2" />
    <circle cx="12" cy="13.5" r="3" />
    <path d="M9 7.2h.01M12 7.2h.01M15 7.2h.01" strokeWidth={2.4} strokeLinecap="round" />
    <path d="M2.5 9.5H6M18 9.5h3.5M2.5 16.5H6M18 16.5h3.5" strokeWidth={1.4} />
  </Svg>
);

/** Hunter in a ball cap. */
export const IconAccount = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="9" r="3.6" />
    <path d="M8.3 8c.2-2.4 1.8-3.8 3.7-3.8s3.5 1.4 3.7 3.8H19" />
    <path d="M4.5 21c0-4.2 3.4-6.8 7.5-6.8s7.5 2.6 7.5 6.8" />
  </Svg>
);

/** Location reticle used for the place picker. */
export const IconWaypoint = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="6.5" />
    <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconRefresh = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4v4.5H15" />
  </Svg>
);

/** Notifications: a bell. */
export const IconBell = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9a6 6 0 0 1 12 0c0 4 1.3 5.5 2 6.5H4c.7-1 2-2.5 2-6.5Z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </Svg>
);

export const IconChevron = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M7 10l5 5 5-5" />
  </Svg>
);

/** Scout: binoculars. */
export const IconScout = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="6.5" cy="15.5" r="3.6" />
    <circle cx="17.5" cy="15.5" r="3.6" />
    <path d="M3.2 14 5.5 6.5h3L10 12M20.8 14 18.5 6.5h-3L14 12M10 13.5h4" />
  </Svg>
);

/** Open book — the Learn hub. */
export const IconLearn = (p: IconProps) => (
  <Svg {...p} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6.5C10.5 5.3 8.4 4.8 5.5 4.8 4.7 4.8 4 5.5 4 6.3v11c0 .8.7 1.4 1.5 1.4 2.9 0 5 .5 6.5 1.7 1.5-1.2 3.6-1.7 6.5-1.7.8 0 1.5-.6 1.5-1.4v-11c0-.8-.7-1.5-1.5-1.5-2.9 0-5 .5-6.5 1.7z" />
    <path d="M12 6.5v12.6" />
  </Svg>
);
