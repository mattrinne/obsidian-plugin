#!/usr/bin/env node
// Adds the vault files to a repository without overwriting existing content.
//
// Usage: node scaffold.js <vault-root> [--name "Vault name"] [--move-claude-md]
//
// --move-claude-md  Append the content of an existing CLAUDE.md to AGENTS.md,
//                   then replace CLAUDE.md with the import line.
//
// Exit codes: 0 done, 1 usage or invalid input, 2 CLAUDE.md needs a decision.
// On exit codes 1 and 2 nothing has been written.

const fs = require("fs");
const path = require("path");
const { readExcalidraw } = require("./special-folders");

const ASSETS = path.join(__dirname, "..", "assets");
const IMPORT_LINE = "@AGENTS.md";
const HOOK_FILE = "protect-claude-md.js";

function stop(code, message) {
  console.error(message);
  process.exit(code);
}

const args = process.argv.slice(2);
let rootArg;
let name;
let moveClaudeMd = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--name") name = args[++i];
  else if (args[i] === "--move-claude-md") moveClaudeMd = true;
  else if (args[i].startsWith("--")) stop(1, `Unknown option: ${args[i]}`);
  else if (rootArg === undefined) rootArg = args[i];
  else stop(1, `Unexpected argument: ${args[i]}`);
}
if (!rootArg) stop(1, 'Usage: node scaffold.js <vault-root> [--name "Vault name"] [--move-claude-md]');

const root = path.resolve(rootArg);
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) stop(1, `Not a folder: ${root}`);
name = name || path.basename(root);

const inVault = (...parts) => path.join(root, ...parts);
const report = (status, file, note) =>
  console.log(`${status.padEnd(8)} ${file}${note ? ` (${note})` : ""}`);

// The purpose placeholder stays in place until the user has been asked.
const template = (file) =>
  fs.readFileSync(path.join(ASSETS, file), "utf8").replaceAll("{{VAULT_NAME}}", () => name);

function read(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

function readJson(relative) {
  const text = read(inVault(relative));
  if (text === null || text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch (error) {
    stop(1, `${relative} is not valid JSON, so it cannot be merged: ${error.message}`);
  }
}

function write(relative, content) {
  fs.mkdirSync(path.dirname(inVault(relative)), { recursive: true });
  fs.writeFileSync(inVault(relative), content);
}

// Checks that can stop the run come before the first write.

const settings = readJson(".claude/settings.json");
const obsidianApp = readJson(".obsidian/app.json");

const claudePath = inVault("CLAUDE.md");
const agentsPath = inVault("AGENTS.md");
const claudeStat = fs.lstatSync(claudePath, { throwIfNoEntry: false });
const claudeIsLink = Boolean(claudeStat) && claudeStat.isSymbolicLink();
const claudeLinksToAgents =
  claudeIsLink &&
  fs.existsSync(claudePath) &&
  fs.existsSync(agentsPath) &&
  fs.realpathSync(claudePath) === fs.realpathSync(agentsPath);

if (claudeIsLink && !claudeLinksToAgents) {
  stop(2, "CLAUDE.md is a symbolic link to a file other than AGENTS.md. Ask the user how to handle it.");
}

const claudeText = claudeStat && !claudeIsLink ? fs.readFileSync(claudePath, "utf8").trim() : "";
const claudeHasContent = claudeText !== "" && claudeText !== IMPORT_LINE;
if (claudeHasContent && !moveClaudeMd) {
  stop(
    2,
    "CLAUDE.md has its own content. Ask the user whether to move it to AGENTS.md, then run again with --move-claude-md."
  );
}

// README.md: replaced only when it is empty or a lone title, as a new repository has.

const readme = read(inVault("README.md"));
if (readme === null || /^(#[^\n]*)?$/.test(readme.trim())) {
  write("README.md", template("README.md"));
  report(readme === null ? "created" : "replaced", "README.md", readme === null ? "" : "it held only a title");
} else {
  report("kept", "README.md", "add the missing sections from assets/README.md");
}

// AGENTS.md, with any content moved from CLAUDE.md added at the end.

const agents = read(agentsPath);
const moved = claudeHasContent ? `\n## Instructions moved from CLAUDE.md\n\n${claudeText}\n` : "";
if (agents === null) {
  write("AGENTS.md", template("AGENTS.md") + moved);
  report("created", "AGENTS.md");
} else {
  if (moved) write("AGENTS.md", agents.trimEnd() + "\n" + moved);
  report("kept", "AGENTS.md", "add the missing sections from assets/AGENTS.md");
}
if (moved) report("moved", "CLAUDE.md content", "now at the end of AGENTS.md");

// CLAUDE.md

if (claudeText === IMPORT_LINE) {
  report("kept", "CLAUDE.md", "already the import line");
} else {
  if (claudeIsLink) fs.unlinkSync(claudePath);
  write("CLAUDE.md", IMPORT_LINE + "\n");
  report(claudeStat ? "replaced" : "created", "CLAUDE.md", claudeIsLink ? "it was a link to AGENTS.md" : "");
}

// Staging folder for new Excalidraw drawings, under the name the plugin uses.
// The .gitkeep file is there because git does not keep empty folders.

const { folder: drawings } = readExcalidraw(root);
const hasDrawingsFolder = drawings !== "" && !drawings.includes("/");
if (!hasDrawingsFolder) {
  report("skipped", "Excalidraw folder", `the plugin saves drawings in ${drawings || "the vault root"}`);
} else if (fs.existsSync(inVault(drawings))) {
  report("kept", `${drawings}/`, "list it as a staging folder");
} else {
  write(`${drawings}/.gitkeep`, "");
  report("created", `${drawings}/`, "staging folder for new drawings");
}

// Root DIRECTORY.md

if (read(inVault("DIRECTORY.md")) === null) {
  const folders = hasDrawingsFolder
    ? `| Folder | Description |\n| --- | --- |\n| ${drawings} (staging) | New drawings from the Excalidraw plugin, waiting to be sorted, and the plugin's own files. |`
    : "None yet.";
  write("DIRECTORY.md", template("DIRECTORY.md").replace("{{FOLDERS}}", () => folders));
  report("created", "DIRECTORY.md");
} else {
  report("kept", "DIRECTORY.md", "bring it into the format described in AGENTS.md");
}

// Hook script and its registration

const hookRelative = `.claude/hooks/${HOOK_FILE}`;
const hookSource = fs.readFileSync(path.join(ASSETS, HOOK_FILE), "utf8");
const hookCurrent = read(inVault(hookRelative));
if (hookCurrent === null) {
  write(hookRelative, hookSource);
  report("created", hookRelative);
} else {
  report("kept", hookRelative, hookCurrent === hookSource ? "already current" : "differs from the version in this skill");
}

const hookSettings = JSON.parse(fs.readFileSync(path.join(ASSETS, "settings.json"), "utf8"));
const preToolUse = settings.hooks?.PreToolUse ?? [];
const registered = preToolUse.some((group) =>
  (group.hooks ?? []).some((hook) => (hook.command ?? "").includes(HOOK_FILE))
);
if (registered) {
  report("kept", ".claude/settings.json", "hook already registered");
} else {
  const isNew = Object.keys(settings).length === 0;
  const merged = isNew
    ? hookSettings
    : {
        ...settings,
        hooks: { ...settings.hooks, PreToolUse: [...preToolUse, ...hookSettings.hooks.PreToolUse] },
      };
  write(".claude/settings.json", JSON.stringify(merged, null, 2) + "\n");
  report(isNew ? "created" : "merged", ".claude/settings.json");
}

// Obsidian saves new attachments beside the current note, so that they are
// listed in the same DIRECTORY.md as the note they belong to.

if (obsidianApp.attachmentFolderPath === undefined) {
  write(".obsidian/app.json", JSON.stringify({ ...obsidianApp, attachmentFolderPath: "./" }, null, 2) + "\n");
  report("set", ".obsidian/app.json", "new attachments are saved beside the current note");
} else {
  report("kept", ".obsidian/app.json", `attachment folder already set to "${obsidianApp.attachmentFolderPath}"`);
}
