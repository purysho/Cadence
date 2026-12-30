"use strict";

const { contextBridge } = require("electron");

const versionArgument = process.argv.find((argument) => argument.startsWith("--cadence-version="));
const version = versionArgument ? versionArgument.slice("--cadence-version=".length) : "0.1.1";

// Minimal, read-only bridge. No filesystem, shell, IPC or network capability is exposed.
contextBridge.exposeInMainWorld("cadenceDesktop", Object.freeze({
  isDesktop: true,
  platform: process.platform,
  version,
}));
