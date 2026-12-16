#!/usr/bin/env node
// Moves files within a vault, then updates the links to and from them and the
// entries in the directory files on both sides.
//
// Usage: node move-files.js <vault-root> <plan.json>
//
// The plan is a list of moves, with paths relative to the vault root:
//   [{ "from": "inbox/Note.md", "to": "reference/Note.md", "description": "..." }]
//
// Every move is checked before the first one is made. Exit codes: 0 done,
// 1 the plan was rejected and nothing was changed.

const fs = require("fs");
const path = require("path");
const { posix } = path;
const { readExcalidraw } = require("./special-folders");
const { DIRECTORY, TABLE_ROW, listFiles, canHoldLinks, decode, encode, mapLinks } = require("./links");

const [rootArg, planArg] = process.argv.slice(2);
if (!rootArg || !planArg) {
  console.error("Usage: node move-files.js <vault-root> <plan.json>");
  process.exit(1);
}
const root = path.resolve(rootArg);
const full = (relative) => path.join(root, relative);
const read = (relative) => fs.readFileSync(full(relative), "utf8");
const write = (relative, text) => fs.writeFileSync(full(relative), text);

const { isOwned } = readExcalidraw(root);
let files = listFiles(root, isOwned);

// Check the whole plan first.

const errors = [];
let plan = [];
try {
  plan = JSON.parse(fs.readFileSync(planArg, "utf8"));
  if (!Array.isArray(plan)) throw new Error("the plan must be a list");
} catch (error) {
  console.error(`Cannot read the plan: ${error.message}`);
  process.exit(1);
}

const taken = new Set(files.map((file) => file.normalize("NFC").toLowerCase()));
plan.forEach((move, index) => {
  const fail = (message) => errors.push(`Move ${index + 1}: ${message}`);
  for (const key of ["from", "to", "description"]) {
    if (typeof move[key] !== "string" || !move[key].trim()) return fail(`"${key}" is missing`);
  }
  move.from = files.find((file) => file.normalize("NFC") === posix.normalize(move.from).normalize("NFC"));
  if (!move.from) return fail("the file to move does not exist, or belongs to the Excalidraw plugin");
  move.to = posix.normalize(move.to);
  if (move.to.startsWith("..") || path.isAbsolute(move.to)) return fail(`${move.to} is outside the vault`);
  if (posix.basename(move.from) === DIRECTORY) return fail("directory files stay in their folder");
  if (posix.extname(move.from) !== posix.extname(move.to)) return fail("the file extension must stay the same");
  if (move.from.endsWith(".excalidraw.md") && !move.to.endsWith(".excalidraw.md")) {
    return fail("a drawing must keep its .excalidraw.md ending");
  }
  if (!fs.existsSync(full(posix.join(posix.dirname(move.to), DIRECTORY)))) {
    return fail(`${posix.dirname(move.to)} has no ${DIRECTORY}, so create the folder and that file first`);
  }
  const key = move.to.normalize("NFC").toLowerCase();
  if (taken.has(key)) return fail(`${move.to} already exists or is used twice`);
  taken.add(key);
});
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

// Directory file entries

function removeEntry(folder, name) {
  const file = posix.join(folder, DIRECTORY);
  if (!fs.existsSync(full(file))) return;
  const lines = read(file).split("\n");
  const kept = lines.filter((line) => {
    const row = line.match(TABLE_ROW);
    return !row || decode(row[1]) !== name.normalize("NFC");
  });
  if (kept.length === lines.length) return;
  // A table that has lost its last row becomes "None yet."
  const text = kept.join("\n").replace(/^\| File \| Description \|\n\|[-| :]+\|(?!\n\|)/m, "None yet.");
  write(file, text);
}

function addEntry(folder, name, description) {
  const file = posix.join(folder, DIRECTORY);
  const cell = (text) => text.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
  const row = `| [${cell(name)}](${encode(name)}) | ${cell(description)} |`;
  const table = `| File | Description |\n| --- | --- |\n${row}`;
  const text = read(file);
  const start = text.search(/^## Files[ \t]*$/m);
  if (start === -1) {
    write(file, `${text.trimEnd()}\n\n## Files\n\n${table}\n`);
    return;
  }
  const next = text.slice(start + 1).search(/^## /m);
  const end = next === -1 ? text.length : start + 1 + next;
  const section = text.slice(start, end);
  const lastRow = [...section.matchAll(/^\|.*$/gm)].pop();
  let updated;
  if (lastRow) {
    const at = lastRow.index + lastRow[0].length;
    updated = `${section.slice(0, at)}\n${row}${section.slice(at)}`;
  } else if (section.includes("None yet.")) {
    updated = section.replace("None yet.", () => table);
  } else {
    updated = `${section.trimEnd()}\n\n${table}\n${next === -1 ? "" : "\n"}`;
  }
  write(file, text.slice(0, start) + updated + text.slice(end));
}

// Moves

function newTarget(link, source, target) {
  let next;
  if (link.style === "relative" && !link.isWikilink) {
    next = posix.relative(posix.dirname(source), target);
  } else if (link.style === "name") {
    next = posix.basename(target);
  } else {
    next = target;
  }
  return link.hasExtension ? next : next.replace(/\.md$/, "");
}

for (const { from, to, description } of plan) {
  const updated = [];
  removeEntry(posix.dirname(from), posix.basename(from));

  for (const source of files.filter(canHoldLinks)) {
    const text = read(source);
    const newSource = source === from ? to : source;
    const result = mapLinks(text, source, files, (link) => {
      const target = link.file === from ? to : link.file;
      // Only relative links depend on where the file that holds them is.
      const isAffected = link.file === from || (source === from && link.style === "relative");
      if (!isAffected) return undefined;
      return newTarget(link, newSource, target);
    });
    if (result !== text) {
      write(source, result);
      updated.push(newSource);
    }
  }

  fs.renameSync(full(from), full(to));
  files = files.map((file) => (file === from ? to : file));
  addEntry(posix.dirname(to), posix.basename(to), description);

  console.log(`moved ${from} to ${to}, links updated in ${updated.join("; ") || "no files"}`);
  const nameKey = (file) => posix.basename(file).normalize("NFC").toLowerCase();
  const sameName = files.filter((file) => file !== to && nameKey(file) === nameKey(to));
  if (sameName.length) {
    console.log(`  same file name also at ${sameName.join("; ")}: check wikilinks that use the name alone`);
  }
}
