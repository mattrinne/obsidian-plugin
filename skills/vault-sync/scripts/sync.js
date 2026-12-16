#!/usr/bin/env node
// Commits changes in a vault and gets them onto the main branch on GitHub through
// a pull request, then brings the local main branch up to date.
//
// Usage: node sync.js <vault-root> --message "<title>" [--allow-public] <path>...
//        node sync.js <vault-root> --message "<title>" [--allow-public] --all
//        node sync.js <vault-root> --message "<title>" [--allow-public] --continue
//
// Paths are relative to the vault root. Name the old and the new path of a moved file.
// --all       Commit every change in the vault.
// --continue  Finish a merge whose conflicts have been resolved.
//
// The commit is made on the local main branch and pushed under a temporary branch
// name, so the files on disk never switch branches while Obsidian has them open.
// The pull request uses a merge commit, which keeps the local commit in the history
// and lets the local main branch fast-forward. Nothing is ever force-pushed.
//
// Exit codes: 0 done, 1 stopped for the reason printed, 2 merge conflicts to resolve.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const BRANCH_PREFIX = "vault-sync/";
const ATTEMPTS = 3;

function stop(message, code = 1) {
  console.error(message);
  process.exit(code);
}

const paths = [];
let vaultArg;
let message;
let all = false;
let resume = false;
let allowPublic = false;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--message") message = args[++i];
  else if (args[i] === "--all") all = true;
  else if (args[i] === "--continue") resume = true;
  else if (args[i] === "--allow-public") allowPublic = true;
  else if (args[i].startsWith("--")) stop(`Unknown option: ${args[i]}`);
  else if (vaultArg === undefined) vaultArg = args[i];
  else paths.push(args[i]);
}
if (!vaultArg || !message || [all, resume, paths.length > 0].filter(Boolean).length !== 1) {
  stop('Usage: node sync.js <vault-root> --message "<title>" [--allow-public] (<path>... | --all | --continue)');
}
const vault = path.resolve(vaultArg);
if (!fs.existsSync(vault)) stop(`Not a folder: ${vault}`);

// Nothing may wait for input or open an editor.
const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", GH_PROMPT_DISABLED: "1" };

function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, { cwd: vault, env, encoding: "utf8" });
  const output = (result.stdout || "").trimEnd();
  const error = result.error ? result.error.message : (result.stderr || "").trim();
  return { ok: result.status === 0, output, error: error || output };
}
const tryGit = (...gitArgs) => run("git", ["--literal-pathspecs", "-c", "core.quotePath=false", ...gitArgs]);
function git(...gitArgs) {
  const result = tryGit(...gitArgs);
  if (!result.ok) stop(`git ${gitArgs[0]} failed: ${result.error}`);
  return result.output;
}
const lines = (text) => text.split("\n").filter(Boolean);
const isAncestor = (older, newer) => tryGit("merge-base", "--is-ancestor", older, newer).ok;
const pause = (milliseconds) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);

// Check the state of the repository before changing anything.

if (!tryGit("rev-parse", "--show-toplevel").ok) stop("The vault is not a git repository, so there is nothing to sync.");
const gitPath = (name) => path.resolve(vault, git("rev-parse", "--git-path", name));
const merging = fs.existsSync(gitPath("MERGE_HEAD"));
if (["rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD"].some((name) => fs.existsSync(gitPath(name)))) {
  stop("The repository is in the middle of another git operation. Ask the user how to finish it.");
}
if (merging && !resume) stop("A merge is in progress. Resolve it, then run again with --continue.");
if (resume && !merging) stop("No merge is in progress, so there is nothing to continue.");

const originHead = tryGit("symbolic-ref", "--short", "refs/remotes/origin/HEAD");
const main = originHead.ok ? originHead.output.replace(/^origin\//, "") : "main";
const current = tryGit("symbolic-ref", "--short", "HEAD").output;
if (current !== main) {
  stop(`The vault is on ${current ? `the branch ${current}` : "a detached commit"}, not ${main}. Ask the user before changing it.`);
}

// Commit

const earlier = tryGit("log", "--format=%h %s", `origin/${main}..HEAD`).output;
if (earlier && !resume) console.log(`also includes earlier commits that were not on GitHub:\n${earlier}`);

if (resume) {
  const unmerged = lines(git("diff", "--name-only", "--relative", "--diff-filter=U"));
  const unresolved = unmerged.filter((file) => {
    const full = path.join(vault, file);
    return fs.existsSync(full) && /^(<{7}|>{7}) /m.test(fs.readFileSync(full, "utf8"));
  });
  if (unresolved.length) stop(`Conflict markers are left in:\n${unresolved.join("\n")}`, 2);
  if (unmerged.length) git("add", "-A", "--", ...unmerged);
  git("commit", "--no-edit");
  console.log("merged   the changes from GitHub");
} else {
  const known = all
    ? ["."]
    : paths.filter((file) => {
        const isKnown = fs.existsSync(path.join(vault, file)) || git("ls-files", "--", file) !== "";
        if (!isKnown) console.log(`skipped  ${file} (not on disk and never committed)`);
        return isKnown;
      });
  if (known.length) git("add", "-A", "--", ...known);
  if (known.length && !tryGit("diff", "--cached", "--quiet", "--", ...known).ok) {
    git("commit", "--only", "-m", message, "--", ...known);
    console.log(`committed ${git("rev-parse", "--short", "HEAD")} ${message}`);
  } else {
    console.log("no changes to commit");
  }
}

// Find the GitHub repository. Changes stay committed locally if this stops.

const keep = "The changes are committed locally and are not on GitHub.";
const url = tryGit("config", "--get", "remote.origin.url").output;
if (!url) stop(`The repository has no remote named origin. ${keep}`);
const slug = (url.match(/github\.com(?::\d+)?[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/) || [])[1];
if (!slug) stop(`The remote origin is not on github.com. ${keep}`);

const viewRepository = () => run("gh", ["repo", "view", slug, "--json", "visibility,mergeCommitAllowed"]);
let view = viewRepository();
if (!view.ok && (env.GITHUB_TOKEN || env.GH_TOKEN)) {
  // A token set for another purpose overrides the account that gh is logged in with.
  const firstError = view.error;
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  view = viewRepository();
  if (view.ok) console.log("note     the GitHub token in the environment cannot see this repository, so gh used its saved login");
  else view.error = firstError;
}
if (!view.ok) stop(`gh cannot open ${slug}: ${view.error}\n${keep}`);
const repository = JSON.parse(view.output);
if (repository.visibility === "PUBLIC" && !allowPublic) {
  stop(`${slug} is public, so anyone could read these notes. Ask the user, then run again with --allow-public. ${keep}`);
}

// Bring in changes from GitHub, then open and merge a pull request. Another change
// can reach GitHub in between, so this is tried more than once.

const remoteMain = `origin/${main}`;
let request = null;
let done = false;

function mergeFromGitHub() {
  git("fetch", "--quiet", "origin");
  if (!tryGit("rev-parse", "--verify", "--quiet", remoteMain).ok) {
    stop(`GitHub has no ${main} branch yet. ${keep}`);
  }
  if (isAncestor(remoteMain, "HEAD")) return;
  const result = tryGit("merge", "--no-edit", remoteMain);
  if (result.ok) {
    console.log("merged   the changes from GitHub");
    return;
  }
  const conflicts = lines(git("diff", "--name-only", "--relative", "--diff-filter=U"));
  if (!conflicts.length) stop(`Cannot merge the changes from GitHub: ${result.error}\n${keep}`);
  stop(`CONFLICTS in ${conflicts.length} file(s). Resolve them, then run again with --continue:\n${conflicts.join("\n")}`, 2);
}

// A pull request left open by an earlier sync is reused when its commits are in this one.
function findRequest() {
  const result = run("gh", ["pr", "list", "-R", slug, "--base", main, "--state", "open", "--json", "number,url,headRefName,headRefOid,isCrossRepository"]);
  if (!result.ok) return null;
  return (
    JSON.parse(result.output).find(
      (item) => !item.isCrossRepository && item.headRefName.startsWith(BRANCH_PREFIX) && isAncestor(item.headRefOid, "HEAD")
    ) || null
  );
}

function openRequest(branch) {
  const files = lines(git("diff", "--name-only", `${remoteMain}...HEAD`));
  const body = `Files changed:\n\n${files.map((file) => `- \`${file}\``).join("\n")}\n`;
  const result = run("gh", ["pr", "create", "-R", slug, "--base", main, "--head", branch, "--title", message, "--body", body]);
  if (!result.ok) stop(`The branch ${branch} is pushed, but the pull request could not be opened: ${result.error}`);
  return { url: result.output.split("\n").pop(), headRefName: branch };
}

for (let attempt = 1; attempt <= ATTEMPTS && !done; attempt++) {
  mergeFromGitHub();
  if (git("rev-parse", "HEAD") === git("rev-parse", remoteMain)) break;

  request = request || findRequest();
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const branch = request ? request.headRefName : `${BRANCH_PREFIX}${stamp}`;
  const push = tryGit("push", "--quiet", "origin", `HEAD:refs/heads/${branch}`);
  if (!push.ok) stop(`Cannot push to GitHub: ${push.error}\n${keep}`);
  if (!request) {
    request = openRequest(branch);
    console.log(`opened   ${request.url}`);
  }
  if (!repository.mergeCommitAllowed) {
    stop(`${slug} does not allow merge commits, so the pull request is left open: ${request.url}`);
  }

  // GitHub needs a moment to work out whether a new pull request can be merged.
  let merge;
  for (let wait = 0; wait < 4; wait++) {
    if (wait) pause(2000);
    merge = run("gh", ["pr", "merge", request.url, "--merge", "--match-head-commit", git("rev-parse", "HEAD")]);
    if (merge.ok) break;
  }
  git("fetch", "--quiet", "origin");
  if (merge.ok) {
    done = true;
    console.log(`merged   ${request.url} into ${main}`);
    if (!tryGit("push", "--quiet", "origin", "--delete", branch).ok) console.log(`note     the branch ${branch} is still on GitHub`);
  } else if (isAncestor(remoteMain, "HEAD") || attempt === ATTEMPTS) {
    stop(`The pull request is open but could not be merged: ${request.url}\n${merge.error}`);
  }
}

git("merge", "--ff-only", "--quiet", remoteMain);
console.log(`up to date: local ${main} matches GitHub at ${git("rev-parse", "--short", "HEAD")}`);

const left = lines(git("status", "--porcelain"));
if (left.length) console.log(`not included, still uncommitted:\n${left.join("\n")}`);
