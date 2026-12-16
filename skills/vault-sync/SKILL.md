---
name: vault-sync
description: Commit changes in an Obsidian vault and get them onto the main branch on GitHub through a pull request that is opened and merged automatically, resolving merge conflicts locally. Use after Claude adds, edits, moves or deletes anything in a vault, and when the user asks to sync, back up, commit or push a vault.
---

# Obsidian vault sync

Run this after every change to a vault, without asking first. The user wants GitHub to stay current on its own. Skip it only if the user said not to commit or push this change.

In the commands below, `<skill>` is the folder that contains this file and `<vault>` is the root of the vault. The script needs Node.js, git and the GitHub CLI (`gh`), logged in.

## 1. Run the sync

```bash
node "<skill>/scripts/sync.js" "<vault>" --message "<what changed>" "<path>" "<path>"
```

Name each file this change added, edited, moved or deleted, relative to the vault root, including the `DIRECTORY.md` files. For a moved file, name the old path and the new one. The user may have unfinished edits in other files, and those stay out of the commit.

The message becomes the title of the commit and the pull request. State the change, as in "Add design for Quote API rate limiting".

If the user asked to sync the whole vault, use `--all` in place of the paths. First look at `git status` in the vault. Plugin settings, such as `.obsidian/plugins/<name>/data.json`, can hold passwords or keys. If a file does, leave it out by naming paths, and tell the user.

The script commits, merges in anything new from GitHub, pushes a temporary branch, opens a pull request, merges it, deletes the temporary branch and updates the local main branch. Act on its exit code:

- 0: go to step 3.
- 1: it stopped for the reason it printed. Fix the cause if it is yours to fix, such as a wrong path. Otherwise tell the user what happened and where the changes are now. Do not work around it with a force push, an admin merge or a change to the repository's settings.
- 2: the same lines changed here and on GitHub. Go to step 2.

If the script says that the repository is public, ask the user before you run it again with `--allow-public`.

## 2. Resolve merge conflicts

Resolve them yourself. In each listed file, read both versions and the lines around them:

- `DIRECTORY.md`: keep the entries from both sides, with one entry for each file that exists.
- A note: keep what both sides added. Where they contradict each other, keep the version with the later commit date and tell the user what the other one said.
- A note deleted on one side and edited on the other: keep the edited note.
- An image or other file that cannot be combined: keep both, one under a new name.

Remove every conflict marker. Check that the result reads as one document, then check the directory files. Fix the problems that this change or the merge caused, and only mention the others:

```bash
node "<skill>/../vault-setup/scripts/check-directories.js" "<vault>"
```

Finish the sync:

```bash
node "<skill>/scripts/sync.js" "<vault>" --message "<what changed>" --continue
```

If you cannot resolve a conflict, run `git merge --abort` in the vault. The local commit stays, and nothing from this change reaches GitHub. Tell the user.

## 3. Report

Give the link to the pull request and say that it was merged. Mention each conflict and how you resolved it, any earlier commits that went along, and any uncommitted files that the script listed as not included.
