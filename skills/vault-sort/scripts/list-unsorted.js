#!/usr/bin/env node
// Lists the files waiting to be sorted, with what is needed to place them.
//
// Usage: node list-unsorted.js <vault-root> [folder ...]
//
// Without folder names, it lists every staging folder named in the root
// DIRECTORY.md and the folder where the Excalidraw plugin saves drawings.

const fs = require("fs");
const path = require("path");
const { posix } = path;
const { readExcalidraw, stagingFolders } = require("./special-folders");
const { DIRECTORY, listFiles, incomingLinks } = require("./links");

const RECENT_MINUTES = 2;
const TEXT_LIMIT = 600;

const [rootArg, ...folderArgs] = process.argv.slice(2);
if (!rootArg || !fs.existsSync(rootArg) || !fs.statSync(rootArg).isDirectory()) {
  console.error("Usage: node list-unsorted.js <vault-root> [folder ...]");
  process.exit(1);
}
const root = path.resolve(rootArg);
const isFolder = (relative) => {
  const full = path.join(root, relative);
  return fs.existsSync(full) && fs.statSync(full).isDirectory();
};

const named = folderArgs.map((folder) => posix.normalize(folder).replace(/\/$/, ""));
for (const folder of named) {
  if (folder === "." || folder.startsWith("..") || path.isAbsolute(folder) || !isFolder(folder)) {
    console.error(`Not a folder inside the vault: ${folder}`);
    process.exit(1);
  }
}

const excalidraw = readExcalidraw(root);
const files = listFiles(root, excalidraw.isOwned);
const incoming = incomingLinks(root, files);

function drawingText(file, content) {
  let lines = [];
  if (file.endsWith(".excalidraw")) {
    try {
      lines = (JSON.parse(content).elements || [])
        .filter((element) => element.type === "text" && !element.isDeleted)
        .map((element) => element.text);
    } catch {
      return "could not be read";
    }
  } else {
    const section = content.match(/^## Text Elements[ \t]*\r?\n([\s\S]*?)(?=^(?:%%|#{1,2} )|(?![\s\S]))/m);
    lines = section ? section[1].split("\n").map((line) => line.replace(/\s\^[\w-]+\s*$/, "")) : [];
  }
  const text = lines.join(" ").replace(/\s+/g, " ").trim();
  if (!text) return "none";
  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)} [cut]` : text;
}

function describe(file) {
  const full = path.join(root, file);
  const { mtime } = fs.statSync(full);
  const isText = /\.(md|excalidraw)$/i.test(file);
  const content = isText ? fs.readFileSync(full, "utf8") : "";
  const isDrawing = file.endsWith(".excalidraw") || /^---[\s\S]*?^excalidraw-plugin:/m.test(content);
  const kind = isDrawing ? "drawing" : file.endsWith(".md") ? "note" : "attachment";
  const recent = Date.now() - mtime.getTime() < RECENT_MINUTES * 60000;

  console.log(`- ${file}`);
  console.log(`  ${kind}, modified ${mtime.toISOString().slice(0, 10)}${recent ? ", RECENTLY EDITED" : ""}`);
  console.log(`  linked from: ${[...incoming.get(file)].join("; ") || "nothing"}`);
  if (isDrawing) console.log(`  text in drawing: ${drawingText(file, content)}`);
}

const rootDirectory = path.join(root, DIRECTORY);
const staging = fs.existsSync(rootDirectory) ? stagingFolders(fs.readFileSync(rootDirectory, "utf8")) : [];
const defaults = [...staging, excalidraw.folder].filter((folder) => folder && isFolder(folder));
const sources = [...new Set(named.length ? named : defaults)];
if (!sources.length) console.log("The vault has no staging folder.");

const seen = new Set();
for (const folder of sources) {
  const waiting = files.filter(
    (file) => file.startsWith(`${folder}/`) && posix.basename(file) !== DIRECTORY && !seen.has(file)
  );
  waiting.forEach((file) => seen.add(file));
  console.log(`${folder}: ${waiting.length} file(s) to sort`);
  waiting.forEach(describe);
}
