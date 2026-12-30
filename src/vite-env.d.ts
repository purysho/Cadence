/// <reference types="vite/client" />

interface Window {
  /** Read-only bridge exposed by desktop/preload.cjs in the Electron builds only. */
  cadenceDesktop?: {
    isDesktop: true;
    platform: string;
    version: string;
  };
}
