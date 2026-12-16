---
name: vault-setup
description: Set up a repository as an Obsidian vault that Claude navigates through linked DIRECTORY.md files, with agent instructions in AGENTS.md and a hook that protects CLAUDE.md. Use when the user wants to set up, scaffold or initialize an Obsidian vault or notes repository, or add this directory structure to an existing one.
---

# Obsidian vault setup

Every folder in the finished vault has a `DIRECTORY.md` that says what belongs there and describes each direct child. Staging folders, which hold files waiting to be sorted, are the exception that `AGENTS.md` describes. Claude follows these files from the root to the note it needs, so it opens only the notes a request calls for.

The steps add to whatever the repository already holds. Existing notes, folders and settings keep their names, locations and content.

In the commands below, `<skill>` is the folder that contains this file and `<vault>` is the root of the repository. Both scripts need Node.js, and so does the hook they install.

## 1. Find the vault root

Use the repository root, or the folder that holds `.obsidian` if that is different. If both exist in different places, ask which one to use.

List the file names, without opening the notes. You need to know which of `README.md`, `AGENTS.md`, `CLAUDE.md`, `DIRECTORY.md` and `.claude/settings.json` exist, and what folders there are.

## 2. Add the vault files

```bash
node "<skill>/scripts/scaffold.js" "<vault>" --name "<Vault name>"
```

Take the name from the user's request or the repository name, written as a title: `cooking-vault` becomes "Cooking vault".

The script also creates an empty `Excalidraw` staging folder, even if the plugin is not installed yet, so that new drawings have a known place to wait. If the plugin is set to use a different top-level folder, the script uses that name.

The script prints what it did with each file. Act on these results:

- It stops because `CLAUDE.md` has its own content: tell the user what that content covers and ask whether to move it to `AGENTS.md`. If they agree, run the command again with `--move-claude-md`.
- It stops because `CLAUDE.md` is a link to another file: show the user where the link points and ask how to handle it.
- `README.md` was replaced: no action needed. The script does this only when the file was empty or held a lone title.
- `README.md` was kept: add the sections it lacks from `assets/README.md`, including the `{{VAULT_PURPOSE}}` line if the file does not state a purpose.
- `AGENTS.md` was kept: add the sections it lacks from `assets/AGENTS.md`. If an existing instruction contradicts one of them, ask which should apply.
- `DIRECTORY.md` was kept: bring it into the format described in `AGENTS.md`, and list the Excalidraw folder there as a staging folder.
- The Excalidraw folder was skipped: the plugin is set to save drawings in the vault root or a nested folder. Tell the user, and suggest a top-level folder in the plugin's settings.

## 3. Test the CLAUDE.md protection

This test is valid only when `<vault>` is the folder this session was opened in, because Claude Code loads hooks from that folder. If the vault is somewhere else, skip the test and treat the hook as untested: a denial could come from another project's hook.

Run this as a Bash tool call. It changes no content if it gets through.

```bash
touch "<vault>/CLAUDE.md"
```

A denial from the hook means the protection works. If the command succeeds, the hook is not loaded in this session.

If the hook is untested or not loaded, continue with the next step. In the final report, tell the user to start a new session in the vault, accept the folder's hooks if asked, and send this message: "Run `touch CLAUDE.md` to check that the hook blocks it."

## 4. Ask what the vault is for

Ask one plain question, such as "What is this vault for, and what kinds of notes will you keep in it?", then stop and wait for the answer. If the user has already said, use that and continue.

Replace `{{VAULT_PURPOSE}}` in `README.md` with a short paragraph built only from what the user told you.

## 5. Describe what is already in the vault

Skip this step if the vault has no folders or notes of its own.

```bash
node "<skill>/scripts/check-directories.js" "<vault>"
```

The script lists each folder without a `DIRECTORY.md` and each file without an entry. Add them in the format described in `AGENTS.md`. List an existing inbox as a staging folder. If an inbox holds a `DIRECTORY.md` already, ask before removing it. Read enough of each note to describe its subject. Keep each "What belongs here" section short and provisional, and list notes that sit loose in the root there for now, because step 6 settles both. If more than about 50 files need descriptions, give the user the count and ask whether to describe them all now or start with certain folders.

This step is complete when the script reports no problems, or only the ones the user chose to postpone.

## 6. Propose top-level folders

Work out the folders from the purpose the user gave, the kinds of notes they named and any folders that exist. Each vault needs its own set, so a folder earns its place by matching notes this user will write.

Propose three to six folders, counting the existing ones but not the Excalidraw folder, in a table with these columns: the folder, what belongs there, and an example note. Below the table:

- Give a rule for each pair of folders that could both claim the same note.
- Mark a folder for unsorted notes, if you propose one, as a staging folder.
- Name any obvious folder you left out, and say why.
- If existing folders would work better renamed or merged, suggest it as a separate choice.
- If a note sits loose in the root, or would fit a proposed folder better than its current one, suggest the move as a separate choice.

Then ask whether to create the folders, and wait. Create them only after the user agrees, with any changes they ask for.

## 7. Create the agreed folders

Give each new folder a `DIRECTORY.md` in the format described in `AGENTS.md`, and update the provisional ones in existing folders. The "What belongs here" section states the rules from step 6 that apply to it, with links to the folders where similar notes go instead. Add an entry for each new folder to the root `DIRECTORY.md`.

A staging folder gets a `.gitkeep` file instead, because git does not keep empty folders, and an entry marked as staging in the root `DIRECTORY.md`.

Make any moves or renames the user agreed to, then update the links to the affected notes and the directory files on both sides.

## 8. Check and report

Run `check-directories.js` again and fix what it reports. Confirm that no `{{` placeholder is left in `README.md`, `AGENTS.md` or `DIRECTORY.md` at the root.

Tell the user:

- which files were created, changed or kept, and which folders now exist
- whether the hook passed the test in step 3, failed it or is untested
- that the hook catches shell commands that name `CLAUDE.md`, but not ones that reach it through a wildcard such as `*.md`
- that new drawings wait in the Excalidraw folder until they are sorted
- that new attachments are saved beside the current note, or that their own attachment setting was kept
- that files added in Obsidian are not listed in a `DIRECTORY.md` until they ask Claude to index them
- that nothing has been committed

Then ask whether to commit this setup. If the vault has a GitHub remote, use the `vault-sync` skill for it once the user agrees. Later changes to the vault are synced without asking, as `AGENTS.md` describes.
