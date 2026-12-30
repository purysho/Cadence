# Installing Cadence

Cadence is available as **desktop apps for Windows, macOS and Linux** and as an installable **Progressive Web App (PWA)**.

The README download buttons point to desktop assets on the latest GitHub Release. Those assets are built by `.github/workflows/desktop.yml` on native GitHub runners when a `v*` tag is pushed, so they are **not included** in the repository until that workflow has run. Unsigned builds may show Windows SmartScreen or macOS Gatekeeper warnings; signed and notarised builds are only provided when the release says so.

## Desktop apps

Release asset names:

| Platform | Assets |
| --- | --- |
| Windows (x64) | `Cadence-0.1.0-Windows-Setup.exe`, `Cadence-0.1.0-Windows-Portable.exe` |
| macOS | `Cadence-0.1.0-macOS-arm64.dmg`, `Cadence-0.1.0-macOS-x64.dmg`, plus `.zip` builds |
| Linux (x64) | `Cadence-0.1.0-Linux-x86_64.AppImage`, `Cadence-0.1.0-Linux-amd64.deb` |

1. Download the asset for your computer from the GitHub Release.
2. Check its SHA-256 value against `SHA256SUMS-desktop.txt` in the same release before running it.
3. Install or launch it. On Windows, run the Setup `.exe` or the portable `.exe`; on macOS, open the `.dmg` and drag Cadence to Applications; on Linux, make the AppImage executable or install the `.deb` with your package manager.
4. Cadence uses its own local profile (`cadence://app`), separate from any browser-installed PWA. To move records, export a full backup from the old app and import it in the new one.

The desktop apps are built from the same production bundle and scoring engine as the PWA. Each app keeps records in its own local Electron profile on the stable `cadence://app` origin; it does not register the web service worker, because all files are bundled. Packaging configuration lives in `desktop/package.json`; the native build workflow is `.github/workflows/desktop.yml`.

Package metadata currently uses the reserved placeholder homepage `https://cadence.invalid` and maintainer `maintainers@cadence.invalid`. Replace those in `desktop/package.json` with real project URLs before a formal public release; `.invalid` guarantees the placeholder cannot point at a real site.

### Build the installers on GitHub

1. Push the repository source to GitHub on the default branch; committing the contents of `Cadence-v0.1.0-source.zip` is enough. You do not need to commit `release/` outputs.
2. To test packaging without publishing a release, open **Actions → Build Cadence desktop apps → Run workflow** on the default branch. Windows, macOS and Linux jobs each smoke-test the desktop shell, build their installers and upload them as workflow artifacts.
3. To create the public download release, publish a GitHub Release with the tag `v0.1.0`. The tag push runs the same three build jobs; once they pass, the release job builds the production site, packages and verifies fresh source/web ZIPs with `SHA256SUMS.txt`, writes `SHA256SUMS-desktop.txt`, and attaches every installer plus both ZIPs and both checksum files to the release.
4. Confirm the release contains the asset names in the table above and both checksum files before sharing the download buttons.

Builds are unsigned unless the repository owner configures the optional signing secrets referenced by the workflow. macOS signing/notarisation and Windows signing have not been verified from this workspace.

## PWA installation

Installation as a PWA means adding the hosted site to a computer, tablet or phone through a modern browser. Use a published Cadence site over **HTTPS**, or `http://localhost` during development.

- Use a current version of Chrome or Edge on desktop, Chrome on Android, or Safari on iPhone/iPad. Safari on macOS Sonoma or later can add a web app to the Dock.
- Cadence stores records in the browser profile where you install it. Installing in a different browser, profile or device starts with an empty store. Export a backup from **Data** and import it where needed.
- This is a technical preview. Review the starter rubrics before real assessment and never use the synthetic demo for decisions about learners.

## Windows (PWA)

Installs in Chrome or Edge on Windows 10/11; the same browser steps also apply on ChromeOS.

1. Open the published Cadence site in Chrome or Edge. If you are hosting it yourself, follow [Hosting the static build](#hosting-the-static-build) first.
2. Wait for the page and header to finish loading.
3. Choose the **install icon** in the address bar, or open the browser menu and choose **Install Cadence** (Chrome may label it **Apps → Install this site as an app**; Edge uses **Apps → Install this site as an app**).
4. Confirm the install name and choose **Install**.
5. Cadence opens in its own window. Close it, reopen it from the Start menu or desktop shortcut, and check that **Help → Install & offline use** reports the offline cache as **Ready**.
6. Turn off Wi-Fi briefly and reopen Cadence to confirm the app shell loads. Local saves continue while offline.

To remove the app, uninstall it from Windows Settings or the browser’s app list. Removing the app does not automatically erase its IndexedDB data; use **Data → Erase all data** first if you intend to destroy the records.

## macOS (PWA)

1. Open the published Cadence site.
2. **Chrome or Edge:** choose the install icon in the address bar, or open the browser menu and choose **Install Cadence** / **Install page as app**, then confirm.
3. **Safari on macOS Sonoma or later:** choose **File → Add to Dock**, then confirm. Older Safari versions do not offer this install route; use Chrome, Edge or keep Cadence open in a pinned tab.
4. Launch Cadence from Applications, Launchpad or the Dock. Open it once more while online so the service worker can take control.
5. Check **Help → Install & offline use** for **Offline cache: Ready**, then test one offline launch.

Safari’s Dock app and Chrome’s installed app keep data in their own browser storage. Moving from one to the other requires a backup export and import.

## Linux (PWA)

1. Open the published Cadence site in Chrome or Chromium.
2. Choose the install icon in the address bar. Alternatively open the browser menu and choose **Install Cadence**, **Install page as app**, or **Cast, save and share → Install page as app** depending on the browser version.
3. Confirm to add Cadence to your applications menu.
4. Launch it from the applications menu, reopen once while online, and confirm the offline cache is ready from the Help page.
5. Test an offline reopen before relying on it in a classroom without connectivity.

AppImage and `.deb` desktop packages are built by the desktop workflow described above; RPM and Flatpak packages are not provided.

## Android, iPhone and iPad (PWA)

- **Android Chrome:** open the published site, tap the three-dot menu and choose **Install app** or **Add to Home screen**. Confirm.
- **iPhone or iPad Safari:** open the site, tap **Share**, then **Add to Home Screen**. Confirm with **Add**.
- Open the installed icon once while online, then check the Help page’s offline cache status. Mobile browsers may evict stored data under storage pressure or when site data is cleared, so export backups regularly.

## Hosting the static build

The release archive `release/Cadence-v0.1.0-web.zip` is the complete built site. It is relocatable: the manifest, icon paths and service worker scope are relative, so it works at a domain root or a project subpath. It includes `.nojekyll` and the generated `dist/sw.js` with a content-hash cache version.

### Option A — GitHub Pages with the included workflow

1. Put the project in a GitHub repository using GitHub Desktop or the command line. The repository can be public for free GitHub Pages hosting.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow `.github/workflows/pages.yml` runs typecheck, unit/integration tests and the build, then deploys `dist/` using GitHub’s official Pages actions.
4. Open the deployment URL shown in the workflow run. Load it twice online, then install it from the browser as described above.

### Option B — any static HTTPS host

1. Extract `Cadence-v0.1.0-web.zip`.
2. Upload the extracted files to the root (or a subfolder) of a static host that serves HTTPS, such as GitHub Pages, GitLab Pages, Cloudflare Pages or a school web server.
3. Configure the host to serve `index.html` for directory requests. Cadence uses hash routes (`/#/library`, `/#/data`, `/#/help`), so no server-side SPA rewrite rules are needed.
4. Do not rename `sw.js` or the `assets/` files; the generated worker precaches their exact built filenames.
5. Optional custom domain: add your own `CNAME` file to `public/`, configure Pages and DNS, then run `npm run build` and redeploy. No `CNAME` is included in the supplied web ZIP.

### Option C — local production preview

```bash
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173`. This is a full production build with the service worker, intended for local evaluation and automated tests. `npm run dev` deliberately does not register a service worker. Serving the built files from a LAN IP over plain HTTP is not a secure context for PWA installation.

## Updating, offline cache and data safety

- **Updates:** when a new build is deployed, the generated `sw.js` has a new cache version. On the next online visit the new worker installs, precaches the new shell and removes old `cadence-shell-*` caches. Reload once after an update while online.
- **Offline start:** navigations are served from the cached `index.html`; same-origin assets are served cache-first. Features do not need a network connection.
- **Data does not travel with the app code:** an update or reinstall does not create a backup. Records remain in IndexedDB for that origin and browser profile until erased.
- **Origin changes lose access:** moving from one hostname, port or scheme to another creates a different browser origin with a separate empty database. Export from the old address and import at the new one.
- **Verify downloads:** check the web/source ZIP against `SHA256SUMS.txt` before hosting, and check a desktop installer against `SHA256SUMS-desktop.txt` before running it. See the README for checksum commands.

## Troubleshooting

| Symptom | Likely cause and action |
| --- | --- |
| No install icon or menu item | The site is not HTTPS, the browser is unsupported, the app is already installed, or the install criteria have not settled. Reload, check the address scheme and use a current Chrome, Edge or Safari. |
| Offline cache says “Not active” | The service worker has not installed or is not controlling the page yet. Use the production build or hosted site, reload online, and reopen once. Development mode has no service worker by design. |
| Records are missing after switching browser or device | IndexedDB is local to the origin, browser and profile. Export a backup from the old profile and import it in the new one. |
| Storage blocked or database will not open | Private browsing or site-storage settings can block IndexedDB. Use a normal profile with site storage allowed; existing data is not changed by a failed open. |
| A ZIP fails its checksum | Delete the download and obtain it again from the same release. Do not host or unpack a file whose SHA-256 does not match `SHA256SUMS.txt`. |
