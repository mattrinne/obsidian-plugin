// PreToolUse hook: denies tool calls that would write to a CLAUDE.md file.
// Agent instructions belong in AGENTS.md, which CLAUDE.md imports.
//
// File tools are checked by path, so that check is exact. Shell commands are
// checked by pattern: a command is denied when it names CLAUDE.md and also uses
// a writing command. A shell command that reaches the file without naming it
// (for example through a wildcard) is not detected.

const fs = require("fs");
const path = require("path");

// Case-insensitive because the default macOS file system is.
const NAME = /claude\.md/i;

const WRITERS =
  /(^|[\s(`/])(tee|mv|cp|rm|ln|touch|truncate|install|dd|unlink|rsync|patch|chmod|ed|ex|vim?|nano)\s/;
const IN_PLACE = /\b(sed|perl|ruby|awk|gawk)\b.*\s(-[a-z]*i|--in-place)/i;
const GIT_WRITERS = /\bgit\b.*\s(checkout|restore|rm|mv|apply)\s/;
const REDIRECT = />[>|&]?\s*["']?[^\s"'<>|;&]*claude\.md/i;
const INTERPRETERS = /(^|[\s;&|(`/])(python[\d.]*|node|ruby|perl|osascript|php|deno|bun)\s/;

function isClaudeMd(filePath) {
  if (path.basename(filePath).toLowerCase() === "claude.md") return true;
  try {
    // Catches a symlink with another name that points to CLAUDE.md.
    return path.basename(fs.realpathSync(filePath)).toLowerCase() === "claude.md";
  } catch {
    return false; // The file does not exist yet.
  }
}

function shellWritesClaudeMd(command) {
  if (!NAME.test(command)) return false;
  // Inline scripts span several lines, so they are checked as a whole.
  if (INTERPRETERS.test(command)) return true;
  return command
    .split(/&&|\|\||[;\n]|(?<!>)\|/)
    .filter((part) => NAME.test(part))
    .some((part) =>
      [WRITERS, IN_PLACE, GIT_WRITERS, REDIRECT].some((pattern) => pattern.test(part))
    );
}

const { tool_name, tool_input = {} } = JSON.parse(fs.readFileSync(0, "utf8"));
const filePath = tool_input.file_path || tool_input.notebook_path;

const denied =
  tool_name === "Bash"
    ? shellWritesClaudeMd(tool_input.command || "")
    : Boolean(filePath) && isClaudeMd(filePath);

if (denied) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "CLAUDE.md is protected and only imports AGENTS.md. Put agent instructions in AGENTS.md. If CLAUDE.md itself must change, ask the user to edit it.",
      },
    })
  );
}
