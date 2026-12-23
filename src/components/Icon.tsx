import type { SVGProps } from 'react';

export type IconName =
  | 'album'
  | 'artists'
  | 'back'
  | 'check'
  | 'chevronDown'
  | 'chevronUp'
  | 'close'
  | 'edit'
  | 'grip'
  | 'heart'
  | 'heartFilled'
  | 'home'
  | 'leveling'
  | 'more'
  | 'music'
  | 'next'
  | 'pause'
  | 'play'
  | 'playNext'
  | 'playlist'
  | 'previous'
  | 'queue'
  | 'radio'
  | 'repeat'
  | 'search'
  | 'shuffle'
  | 'signOut'
  | 'trash'
  | 'volume'
  | 'volumeMute';

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
}

const HEART = 'M12 20S3.5 15 3.5 8.8A4.6 4.6 0 0 1 8 4.2c1.7 0 3.2.9 4 2.3.8-1.4 2.3-2.3 4-2.3a4.6 4.6 0 0 1 4.5 4.6C20.500 15 12 20 12 20Z';

export function Icon({ name, ...props }: IconProps) {
  const filled = name === 'play' || name === 'pause' || name === 'next' || name === 'previous';

  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {name === 'play' && <path d="M8 5.2v13.6a.7.7 0 0 0 1.07.6l10.5-6.8a.72.72 0 0 0 0-1.2L9.07 4.6A.7.7 0 0 0 8 5.2Z" stroke="none" />}
      {name === 'pause' && <path d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z" stroke="none" />}
      {name === 'next' && <path d="m6 5 10 7-10 7V5Zm11 0h2v14h-2V5Z" stroke="none" />}
      {name === 'previous' && <path d="M5 5h2v14H5V5Zm3 7 10-7v14L8 12Z" stroke="none" />}
      {name === 'album' && <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2" /></>}
      {name === 'artists' && <><circle cx="9" cy="8" r="3" /><path d="M3.5 19v-1.5A4.5 4.5 0 0 1 8 13h2a4.5 4.5 0 0 1 4.5 4.5V19M16 5.5a3 3 0 0 1 0 5.8M17 13.5a4.5 4.5 0 0 1 3.5 4.4V19" /></>}
      {name === 'back' && <path d="m15 5-7 7 7 7" />}
      {name === 'check' && <path d="m5 12.5 4.5 4.5L19 7.5" />}
      {name === 'chevronDown' && <path d="m5 9 7 7 7-7" />}
      {name === 'chevronUp' && <path d="m5 15 7-7 7 7" />}
      {name === 'close' && <path d="m6 6 12 12M18 6 6 18" />}
      {name === 'edit' && <path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />}
      {name === 'grip' && <path d="M5 9h14M5 15h14" />}
      {name === 'heart' && <path d={HEART} />}
      {name === 'heartFilled' && <path d={HEART} fill="currentColor" />}
      {name === 'leveling' && <path d="M5 20v-6M5 10V4M12 20v-9M12 7V4M19 20v-3M19 13V4M3 14h4M10 7h4M17 17h4" />}
      {name === 'playNext' && <><path d="M4 6h16M4 18h16M4 12h6" /><path d="m14 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" stroke="none" /></>}
      {name === 'signOut' && <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />}
      {name === 'trash' && <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />}
      {name === 'home' && <path d="m3 11 9-8 9 8M5.5 9.5V21h13V9.5M9.5 21v-7h5v7" />}
      {name === 'more' && <><circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none" /></>}
      {name === 'radio' && <><rect x="3" y="8" width="18" height="12" rx="2.5" /><path d="m7.5 8 9-4.5" /><circle cx="15.5" cy="14" r="2.5" /><path d="M6.5 12.5h4M6.5 15.5h4" /></>}
      {name === 'repeat' && <path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />}
      {name === 'playlist' && <><path d="M4 6h10M4 11h10M4 16h6" /><path d="M16 12v8m-4-4h8" /></>}
      {name === 'search' && <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 4 4" /></>}
      {name === 'shuffle' && <path d="M3 7h3.5c4.5 0 6.5 10 11 10H21M17 13l4 4-4 4M3 17h3.5c1.7 0 3-1.4 4.2-3.2M13.3 9.8C14.6 8 16 7 17.5 7H21M17 3l4 4-4 4" />}
      {name === 'music' && <><path d="M9 18V6l10-2v12" /><circle cx="6" cy="18" r="3" /><circle cx="16" cy="16" r="3" /></>}
      {name === 'queue' && <><path d="M4 6h10M4 11h10M4 16h6" /><path d="m16 15 4 2.5-4 2.5v-5Z" fill="currentColor" stroke="none" /></>}
      {(name === 'volume' || name === 'volumeMute') && <path d="M5 10v4h3l4 4V6L8 10H5Z" />}
      {name === 'volume' && <><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a8 8 0 0 1 0 11" /></>}
      {name === 'volumeMute' && <path d="m16 10 4 4m0-4-4 4" />}
    </svg>
  );
}
