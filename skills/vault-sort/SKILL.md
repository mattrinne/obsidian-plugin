---
name: vault-sort
description: Sort unfiled notes, drawings and attachments in an Obsidian vault that uses DIRECTORY.md files, moving them from the inbox and the top-level Excalidraw folder to where they belong. Use when the user asks to sort, file, clear or process the inbox, or to organize or move Excalidraw drawings.
---

# Obsidian vault sort

A staging folder, such as an inbox, holds files until they are sorted. It has no `DIRECTORY.md`, and its parent lists it as `inbox (staging)`. The folder where the Excalidraw plugin saves new drawings is a staging folder too. This skill files their contents where the vault's `DIRECTORY.md` files say they belong. Files with a clear home are moved straight away, and the rest wait for the user's decision.

In the commands below, `<skill>` is the folder that contains this file and `<vault>` is the root of the vault. The scripts need Node.js.

## 1. Find the unsorted files

If the root has no `DIRECTORY.md`, stop and tell the user that the vault needs directory files first, which the `vault-setup` skill can add.

```bash
node "<skill>/scripts/list-unsorted.js" "<vault>"
```

The script lists the files in every staging folder named in the root `DIRECTORY.md` and in the Excalidraw folder. It leaves out the plugin's own files, such as scripts, libraries and templates, which must stay where the plugin expects them.

Add folder names after `<vault>` to list only those folders. Do this if the user asked about one of them, or if the root describes a folder as holding unsorted notes without marking it as staging.

For each file, the script prints its kind, the files that link to it and the text inside a drawing. If nothing is waiting, say so and stop.

## 2. Choose a destination for each file

Read each note in full. For a drawing, use the text the script printed, because the rest of the file is compressed data. Look at images and PDFs, since each file needs a description. If one cannot be opened, describe it from the note that links to it and tell the user.

Follow the directory chain from the root to the folder whose "What belongs here" section covers the file. These rules decide common cases:

- A drawing or attachment goes in the same folder as the note that embeds or links to it. If that note is being moved too, they go together.
- A drawing that nothing links to is placed by its text, like a note.
- A note on several subjects goes where its main subject belongs. Keep it whole.

A destination is clear when one existing folder covers the file and no other fits equally well. Treat the file as unclear, and leave it where it is for now, when:

- two folders fit equally well, or none does
- it needs a folder that does not exist yet, such as one for a new project
- notes in different folders link to it
- it is a drawing with no text and no links
- the script marked it `RECENTLY EDITED`, because the user may still have it open

Keep file names, except for automatic ones such as `Untitled.md`, `Pasted image 20260131101500.png` or `Drawing 2026-01-31 10.15.00.excalidraw.md`. Give those a name that states the subject, and keep the full ending, including `.excalidraw.md`.

This step is complete when every listed file is marked clear, with a destination, or unclear, with a reason.

## 3. Move the clear files

Write the moves to a JSON file in a temporary folder outside the vault. Paths are relative to the vault root, and `to` includes the file name:

```json
[
  {
    "from": "inbox/Untitled.md",
    "to": "gardening/Tomato blight.md",
    "description": "How to recognize and treat early and late blight on tomatoes."
  }
]
```

The description becomes the file's entry in the new folder's `DIRECTORY.md`. Make it specific enough to decide whether to open the file without opening it.

```bash
node "<skill>/scripts/move-files.js" "<vault>" "<plan.json>"
```

The script checks the whole plan before moving anything. It then moves each file, updates the links to and from it, and updates the directory files on both sides. If it warns that another file has the same name, check the wikilinks to that name.

## 4. Bring the directory files up to date

If the Excalidraw folder exists but the root `DIRECTORY.md` does not list it, add this row, using the folder's own name:

```markdown
| Excalidraw (staging) | New drawings from the Excalidraw plugin, waiting to be sorted, and the plugin's own files. |
```

If a staging folder is now empty, make sure it holds a `.gitkeep` file, because git does not keep empty folders. Then check the vault:

```bash
node "<skill>/scripts/check-directories.js" "<vault>"
```

Fix what it reports for the folders you worked in. Files still waiting in a staging folder need no entry. If it reports problems elsewhere in the vault, mention them without fixing them.

## 5. Sync with GitHub

If the vault is a git repository, follow the `vault-sync` skill now, without asking. Pass it the old and new path of each moved file, the files whose links were updated, and every `DIRECTORY.md` and `.gitkeep` you changed. Skip this if the user said not to commit or push.

## 6. Report and ask about the unclear files

Give the user a table of the files moved, with their old and new locations, and note any that were renamed. Include the link to the pull request from the sync. If every file was clear, the work is done.

Otherwise, show the unclear files in a second table: the file, what it holds, your suggested destination and why it is unclear. Mark any folder that would be new. For a drawing with no text and no links, ask the user to open it and say what it shows. Ask where the files should go, then stop and wait.

## 7. File the rest after the user answers

Create each agreed folder with a `DIRECTORY.md` in the format described in the vault's `AGENTS.md`, and add it to the parent's `DIRECTORY.md`. Move the files as in step 3, then run the check in step 4 and the sync in step 5 again. Files the user is undecided about stay where they are.

Report what was moved and created, and what is still waiting.
