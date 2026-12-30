import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  home: <><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10.5V20h12v-9.5" /><path d="M10 20v-6h4v6" /></>,
  library: <><path d="M5 4h5v16H5zM10 4h4v16h-4z" /><path d="m15.2 5 3.6-1 3.2 14.6-3.6 1z" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  play: <path d="M8 5.5v13l10-6.5z" />,
  clipboard: <><path d="M8 5h8v3H8z" /><path d="M8 6.5H6v14h12v-14h-2" /><path d="M9 12h6M9 16h4" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  download: <><path d="M12 4v11" /><path d="m7.5 11 4.5 4.5 4.5-4.5" /><path d="M5 20h14" /></>,
  upload: <><path d="M12 16V5" /><path d="m7.5 9 4.5-4.5L16.5 9" /><path d="M5 20h14" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  back: <><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></>,
  next: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  timer: <><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4.5l3 2M9.5 3.5h5" /></>,
  note: <><path d="M5 4.5h14v15H5z" /><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" /></>,
  trash: <><path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13" /><path d="M10 11v5M14 11v5" /></>,
  edit: <><path d="M4.5 19.5h4l10-10-4-4-10 10z" /><path d="m13 7 4 4" /></>,
  copy: <><rect x="8" y="8" width="11" height="12" rx="1.5" /><path d="M5 16V5.5A1.5 1.5 0 0 1 6.5 4H16" /></>,
  export: <><path d="M12 15V4" /><path d="m8 8 4-4 4 4" /><path d="M5 13v6.5h14V13" /></>,
  shield: <><path d="M12 3.5 19 6v5.5c0 4.2-2.8 7.5-7 9-4.2-1.5-7-4.8-7-9V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.5 9.5a2.6 2.6 0 1 1 4.1 2.1c-1 .7-1.6 1.2-1.6 2.4" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></>,
  users: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5" /><path d="M15.5 6.2a2.8 2.8 0 0 1 0 5.5M17 14.2c2.2.5 3.5 2.2 3.5 4.8" /></>,
  alert: <><path d="M12 4 21 19.5H3z" /><path d="M12 9.5v4.5" /><circle cx="12" cy="16.7" r=".6" fill="currentColor" /></>,
  spark: <><path d="M12 3.5 13.8 9 19.5 10.8 13.8 12.7 12 18.5 10.2 12.7 4.5 10.8 10.2 9z" /><path d="M18.5 16.5 19.2 18.3 21 19l-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15.2 15.2 4.8 4.8" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  pause: <><path d="M8 5.5v13M16 5.5v13" /></>,
  reset: <><path d="M5 12a7 7 0 1 0 2.2-5.1" /><path d="M5 4.5v4h4" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><circle cx="12" cy="8" r=".7" fill="currentColor" /></>,
  offline: <><path d="M4 4l16 16" /><path d="M8.5 15.5a5 5 0 0 1 7 0M5.5 12.3a9.5 9.5 0 0 1 3.1-2M18.5 12.3a9.5 9.5 0 0 0-2.2-1.6M2.5 9a13 13 0 0 1 3.6-2.2M21.5 9a13 13 0 0 0-9.6-3.4" /><circle cx="12" cy="19" r=".7" fill="currentColor" /></>,
  install: <><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M12 7.5v7M9 12l3 3 3-3M9 17.5h6" /></>,
  arrowUp: <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />,
  arrowDown: <path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name] ?? PATHS.info}
    </svg>
  );
}
