// Finds, resolves and rewrites the links between files in a vault.
//
// All paths are relative to the vault root, with forward slashes.

const fs = require("fs");
const path = require("path");
const { posix } = path;

const DIRECTORY = "DIRECTORY.md";

const MARKDOWN_LINK = /(!?\[(?:[^[\]]|\[[^\]]*\])*\]\()(<[^>]+>|(?:[^()\s]|\([^()\s]*\))+)((?:\s+"[^"]*")?\))/g;
const WIKILINK = /(!?\[\[)([^\]|#^\\]+)([^\]]*\]\])/g;
const CANVAS_FILE = /("file"\s*:\s*)("(?:[^"\\]|\\.)*")/g;
const TABLE_ROW = /^\|\s*\[.*?\]\((.+?)\)\s*\|\s*(.*?)\s*\|\s*$/;

function listFiles(root, isSkipped = () => false, folder = "") {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((child) => {
    const relative = posix.join(folder, child.name);
    if (child.name.startsWith(".") || isSkipped(relative)) return [];
    return child.isDirectory() ? listFiles(root, isSkipped, relative) : [relative];
  });
}

const canHoldLinks = (file) => /\.(md|canvas|excalidraw)$/i.test(file);

function decode(target) {
  const bare = target.replace(/^<|>$/g, "");
  try {
    return decodeURIComponent(bare).normalize("NFC");
  } catch {
    return bare.normalize("NFC");
  }
}

const encode = (target) =>
  target.replace(/[% ()<>#?]/g, (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());

// Keeps the files that isMatch(name, normalize) accepts. Obsidian ignores case in
// links, so files that differ only in case count when none match exactly.
function matchFiles(files, isMatch) {
  const exact = (text) => text.normalize("NFC");
  const ignoreCase = (text) => exact(text).toLowerCase();
  const found = files.filter((file) => isMatch(exact(file), exact));
  return found.length ? found : files.filter((file) => isMatch(ignoreCase(file), ignoreCase));
}

// Returns { file, style } for a link target, or null when nothing matches.
// Styles: relative (to the source file), vault (path from the root), partial
// (the end of a path) and name (the file name alone).
function resolve(target, source, files, { relativeFirst }) {
  const wanted = target.trim().normalize("NFC");
  if (!wanted) return null;
  const find = (candidate) =>
    matchFiles(files, (name, normalize) => {
      const wantedName = normalize(candidate);
      return name === wantedName || name === `${wantedName}.md`;
    })[0];

  const relative = find(posix.normalize(posix.join(posix.dirname(source), wanted)));
  const isExplicit = /^\.\.?\//.test(wanted);
  if (relative && (relativeFirst || isExplicit)) return { file: relative, style: "relative" };
  if (isExplicit) return null;

  const fromRoot = wanted.replace(/^\//, "");
  if (fromRoot.includes("/") || relativeFirst) {
    const exact = find(fromRoot);
    if (exact) return { file: exact, style: "vault" };
  }
  // Obsidian accepts the end of a path and prefers the file nearest the root.
  const matches = matchFiles(files, (name, normalize) => {
    const ending = `/${normalize(fromRoot)}`;
    return `/${name}`.endsWith(ending) || `/${name}`.endsWith(`${ending}.md`);
  }).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (!matches.length) return null;
  return { file: matches[0], style: fromRoot.includes("/") ? "partial" : "name" };
}

// Calls change(link) for each internal link in the text. A returned string
// replaces the link target, and undefined leaves the link as it is.
function mapLinks(text, source, files, change) {
  if (source.toLowerCase().endsWith(".canvas")) {
    return text.replace(CANVAS_FILE, (whole, before, json) => {
      const target = JSON.parse(json);
      const file = files.find((item) => item.normalize("NFC") === target.normalize("NFC"));
      const next = file && change({ file, style: "vault", hasExtension: true });
      return next === undefined ? whole : before + JSON.stringify(next);
    });
  }
  const hasExtension = (target, file) =>
    file.normalize("NFC").toLowerCase().endsWith(posix.basename(target).normalize("NFC").toLowerCase());
  return text
    .replace(MARKDOWN_LINK, (whole, before, raw, after) => {
      if (/^<?([a-z][a-z\d+.-]*:|#)/i.test(raw)) return whole;
      const [, pathPart, fragment] = raw.replace(/^<|>$/g, "").match(/^([^#]*)(#.*)?$/);
      const target = decode(pathPart);
      const found = resolve(target, source, files, { relativeFirst: true });
      const next = found && change({ ...found, hasExtension: hasExtension(target, found.file) });
      return next === undefined || next === null ? whole : before + encode(next) + (fragment || "") + after;
    })
    .replace(WIKILINK, (whole, before, target, after) => {
      const found = resolve(target, source, files, { relativeFirst: false });
      const next =
        found && change({ ...found, hasExtension: hasExtension(target.trim(), found.file), isWikilink: true });
      return next === undefined || next === null ? whole : before + next + after;
    });
}

// Maps each file to the files that link to it. Directory files are left out,
// because they list everything.
function incomingLinks(root, files) {
  const incoming = new Map(files.map((file) => [file, new Set()]));
  for (const source of files) {
    if (!canHoldLinks(source) || posix.basename(source) === DIRECTORY) continue;
    mapLinks(fs.readFileSync(path.join(root, source), "utf8"), source, files, ({ file }) => {
      if (file !== source) incoming.get(file).add(source);
    });
  }
  return incoming;
}

module.exports = { DIRECTORY, TABLE_ROW, listFiles, canHoldLinks, decode, encode, mapLinks, incomingLinks };
