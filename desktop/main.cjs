"use strict";

const { app, BrowserWindow, Menu, dialog, protocol, session, shell } = require("electron");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const APP_SCHEME = "cadence";
const APP_HOST = "app";
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const START_URL = `${APP_ORIGIN}/index.html`;
const WEB_ROOT = app.isPackaged ? path.join(process.resourcesPath, "web") : path.resolve(__dirname, "..", "dist");

// Automated smoke tests (and portable deployments) can isolate the local profile.
// Normal launches leave Electron's standard per-user data directory untouched.
if (process.env.CADENCE_USER_DATA_DIR) {
  app.setPath("userData", path.resolve(process.env.CADENCE_USER_DATA_DIR));
}

// A stable, secure custom origin is required so IndexedDB data survives app launches
// and stays isolated from any website the teacher may visit in a normal browser.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

let mainWindow = null;

function isSafeExternal(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function serveAppFile(request) {
  let requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (requestUrl.host !== APP_HOST) return new Response("Not found", { status: 404 });

  let pathname;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (pathname === "" || pathname === "/") pathname = "/index.html";

  const candidate = path.resolve(WEB_ROOT, `.${pathname}`);
  if (candidate !== WEB_ROOT && !candidate.startsWith(`${WEB_ROOT}${path.sep}`)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const data = await readFile(candidate);
    const extension = path.extname(candidate).toLowerCase();
    return new Response(data, {
      status: 200,
      headers: {
        "content-type": MIME_TYPES[extension] ?? "application/octet-stream",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}

function navigateTo(hash) {
  const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
  if (!window || window.isDestroyed()) return;
  void window.webContents.executeJavaScript(`window.location.hash = ${JSON.stringify(hash)};`, true).catch(() => undefined);
}

function showAbout() {
  const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const options = {
    type: "info",
    title: "About Cadence",
    message: `Cadence ${app.getVersion()}`,
    detail: [
      "A free, local-first live assessment workbench for teacher-entered criterion marks.",
      "",
      "Records stay in this app's local profile on this device. No accounts, telemetry, recording or AI grading.",
      "Export a full backup from Data after every real session.",
      "",
      `Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · Node ${process.versions.node}`,
    ].join("\n"),
    buttons: ["Close"],
    noLink: true,
  };
  if (window) void dialog.showMessageBox(window, options);
  else void dialog.showMessageBox(options);
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [{
          label: app.name,
          submenu: [
            { label: "About Cadence", click: showAbout },
            { type: "separator" },
            { role: "services" },
            { type: "separator" },
            { role: "hide" },
            { role: "hideOthers" },
            { role: "unhide" },
            { type: "separator" },
            { role: "quit" },
          ],
        }]
      : []),
    {
      label: "&File",
      submenu: [
        { label: "Home", accelerator: "CmdOrCtrl+1", click: () => navigateTo("#/") },
        { label: "Rubric library", accelerator: "CmdOrCtrl+2", click: () => navigateTo("#/library") },
        { label: "Data and backups", accelerator: "CmdOrCtrl+3", click: () => navigateTo("#/data") },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "&Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        ...(isMac ? [{ role: "pasteAndMatchStyle" }] : []),
        { role: "delete" },
        { role: "selectAll" },
      ],
    },
    {
      label: "&View",
      submenu: [
        { role: "reload" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(!app.isPackaged ? [{ type: "separator" }, { role: "toggleDevTools" }] : []),
      ],
    },
    {
      label: "&Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        ...(isMac ? [{ type: "separator" }, { role: "front" }] : [{ role: "close" }]),
      ],
    },
    {
      role: "help",
      submenu: [
        { label: "Help guide", accelerator: "F1", click: () => navigateTo("#/help") },
        ...(!isMac ? [{ type: "separator" }, { label: "About Cadence", click: showAbout }] : []),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1380,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: "#F3EFE5",
    title: "Cadence",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      additionalArguments: [`--cadence-version=${app.getVersion()}`],
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow = window;
  window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternal(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  window.webContents.on("will-navigate", (event, url) => {
    let origin = "";
    try {
      origin = new URL(url).origin;
    } catch {
      origin = "";
    }
    if (origin !== APP_ORIGIN) {
      event.preventDefault();
      if (isSafeExternal(url)) void shell.openExternal(url);
    }
  });

  window.webContents.on("will-attach-webview", (event) => event.preventDefault());
  void window.loadURL(START_URL);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-attach-webview", (event) => event.preventDefault());
  });

  app.whenReady().then(() => {
    protocol.handle(APP_SCHEME, serveAppFile);

    // Cadence needs no device permissions (camera, microphone, location, notifications).
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));

    buildMenu();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
