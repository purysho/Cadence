// Expected desktop installer and archive names for one Cadence version.
// Shared by build-time checks, release-manifest checks and tests.

export function expectedDesktopAssets(version) {
  return {
    windows: [
      `Cadence-${version}-Windows-Setup.exe`,
      `Cadence-${version}-Windows-Portable.exe`,
    ],
    macos: [
      `Cadence-${version}-macOS-arm64.dmg`,
      `Cadence-${version}-macOS-arm64.zip`,
      `Cadence-${version}-macOS-x64.dmg`,
      `Cadence-${version}-macOS-x64.zip`,
    ],
    linux: [
      `Cadence-${version}-Linux-x86_64.AppImage`,
      `Cadence-${version}-Linux-amd64.deb`,
    ],
  };
}

export function allDesktopAssets(version) {
  return Object.values(expectedDesktopAssets(version)).flat();
}

export function expectedArchiveAssets(version) {
  return [
    `Cadence-v${version}-source.zip`,
    `Cadence-v${version}-web.zip`,
  ];
}

export const DESKTOP_ASSET_EXTENSION = /\.(?:exe|dmg|zip|AppImage|deb)$/;
