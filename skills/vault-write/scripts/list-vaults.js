#!/usr/bin/env node
// Lists the user's Obsidian vaults, with what is needed to choose between them.
//
// Usage: node list-vaults.js
//
// Obsidian records every vault it has opened in obsidian.json. For each vault that
// still exists, this prints the purpose from its README.md and the folders in its
// root DIRECTORY.md. It changes nothing. Exit codes: 0 done, 1 no vault found.

const fs = require("fs");
const os = require("os");
const path = require("path");

const home = os.homedir();
const REGISTRIES = {
  darwin: [path.join(home, "Library/Application Support/obsidian")],
  win32: [path.join(process.env.APPDATA || path.join(home, "AppData/Roaming"), "obsidian")],
  linux: [
    path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "obsidian"),
    path.join(home, ".var/app/md.obsidian.Obsidian/config/obsidian"),
    path.join(home, "snap/obsidian/current/.config/obsidian"),
  ],
};

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null);

function registeredVaults() {
  const paths = new Set();
  for (const folder of REGISTRIES[process.platform] || REGISTRIES.linux) {
    const text = read(path.join(folder, "obsidian.json"));
    if (text === null) continue;
    try {
      for (const vault of Object.values(JSON.parse(text).vaults || {})) {
        if (vault.path) paths.add(vault.path);
      }
    } catch (error) {
      console.error(`Cannot read the vault list in ${folder}: ${error.message}`);
    }
  }
  return [...paths].filter((vault) => fs.existsSync(vault) && fs.statSync(vault).isDirectory());
}

// The purpose is the first paragraph after the title.
function purpose(readme) {
  const paragraphs = (readme || "").split(/\n\s*\n/).map((text) => text.trim());
  const first = paragraphs.map((text) => text.replace(/^#[^\n]*\n?/, "").trim()).find(Boolean);
  return !first || first.includes("{{") ? "not stated" : first.replace(/\s+/g, " ");
}

// Rows of the Folders table: | [name](name/DIRECTORY.md) | text | or | name (staging) | text |
function folderRows(directory) {
  const section = directory.match(/^## Folders[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  return [...(section ? section[1] : "").matchAll(/^\|\s*(.+?)\s*\|\s*(.*?)\s*\|[ \t]*$/gm)]
    .slice(2)
    .map(([, name, description]) => `${name.replace(/^\[(.*?)\]\(.*\)$/, "$1")}: ${description}`);
}

const vaults = registeredVaults();
if (!vaults.length) {
  console.log("No vaults found in Obsidian's vault list.");
  process.exit(1);
}

for (const vault of vaults) {
  console.log(`- ${path.basename(vault)}`);
  console.log(`  path: ${vault}`);
  const directory = read(path.join(vault, "DIRECTORY.md"));
  if (directory === null) {
    console.log("  NOT SET UP: no DIRECTORY.md in its root");
    continue;
  }
  console.log(`  purpose: ${purpose(read(path.join(vault, "README.md")))}`);
  const rows = folderRows(directory);
  console.log(rows.length ? "  folders:" : "  folders: none");
  for (const row of rows) console.log(`    ${row}`);
}
