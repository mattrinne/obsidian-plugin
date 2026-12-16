#!/usr/bin/env node
// Compares every DIRECTORY.md in a vault with the files and folders beside it.
//
// Usage: node check-directories.js <vault-root>
//
// Files and folders that the Excalidraw plugin owns are skipped, as excalidraw.js
// explains. Prints one line per problem. Exit codes: 0 no problems, 1 problems or usage error.

const fs = require("fs");
const path = require("path");
const { readExcalidraw } = require("./excalidraw");

const DIRECTORY = "DIRECTORY.md";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2] || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: node check-directories.js <vault-root>");
  process.exit(1);
}

const { isOwned } = readExcalidraw(root);

let folders = 0;
let files = 0;
let problems = 0;

function problem(folder, message) {
  problems++;
  console.log(`${path.relative(root, folder) || "."}: ${message}`);
}

// Link targets are percent-encoded, and macOS may store accents decomposed.
function decode(target) {
  const bare = target.replace(/^<|>$/g, "").split("#")[0];
  try {
    return decodeURIComponent(bare).normalize("NFC");
  } catch {
    return bare.normalize("NFC");
  }
}

function checkFolder(folder) {
  folders++;
  const children = fs
    .readdirSync(folder, { withFileTypes: true })
    .filter((child) => !child.name.startsWith(".") && child.name !== DIRECTORY)
    .filter((child) => !isOwned(path.relative(root, path.join(folder, child.name)).split(path.sep).join("/")));
  const expected = new Map(
    children.map((child) => {
      const name = child.name.normalize("NFC");
      return [child.isDirectory() ? `${name}/${DIRECTORY}` : name, name];
    })
  );
  files += children.filter((child) => !child.isDirectory()).length;

  const directoryPath = path.join(folder, DIRECTORY);
  if (!fs.existsSync(directoryPath)) {
    problem(folder, `no ${DIRECTORY}`);
  } else {
    const text = fs.readFileSync(directoryPath, "utf8").replace(/^```[\s\S]*?^```/gm, "");
    const entries = [...text.matchAll(/^\|\s*\[.*?\]\((.+?)\)\s*\|/gm)].map((match) => decode(match[1]));

    for (const [target, name] of expected) {
      const count = entries.filter((entry) => entry === target).length;
      if (count === 0) problem(folder, `no entry for ${name}`);
      if (count > 1) problem(folder, `${count} entries for ${name}`);
    }
    for (const entry of new Set(entries)) {
      if (!expected.has(entry)) problem(folder, `entry for ${entry} does not match a direct child`);
    }

    const prose = text.replace(/^\|.*$/gm, "");
    for (const [, target] of prose.matchAll(/\]\((<[^>]+>|(?:[^()\s]|\([^()\s]*\))+)\)/g)) {
      if (/^([a-z][a-z\d+.-]*:|#)/i.test(target)) continue;
      if (!fs.existsSync(path.join(folder, decode(target)))) problem(folder, `broken link to ${target}`);
    }
    if (folder !== root && !/^Parent: \[.*\]\(\.\.\/DIRECTORY\.md\)/m.test(text)) {
      problem(folder, "no parent link");
    }
  }

  for (const child of children) {
    if (child.isDirectory()) checkFolder(path.join(folder, child.name));
  }
}

checkFolder(root);
console.log(`${folders} folder(s), ${files} file(s), ${problems} problem(s)`);
process.exit(problems ? 1 : 0);
