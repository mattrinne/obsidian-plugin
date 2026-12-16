# {{VAULT_NAME}} instructions

This repository is an Obsidian vault. Every folder has a `DIRECTORY.md` that describes the folder and its direct children. Navigate by these files, so that you open only the notes a request needs.

## Looking up a note

1. Read the root [DIRECTORY.md](DIRECTORY.md).
2. Follow the link to the child folder whose description fits the request, and repeat in that folder's `DIRECTORY.md` until a file description fits.
3. Open only the files that fit.
4. If no description fits, search the vault by keyword. When the search finds the note, correct the description that failed to lead you there.

## Adding a note

1. Walk the directory chain to the folder whose "What belongs here" section covers the note. If two folders fit equally well, ask the user.
2. If no folder fits, propose a new folder and its purpose to the user before creating it.
3. Save the note, then update the directory files as described below.

## Keeping directory files current

Update directory files in the same change as the files they describe:

- File added, renamed, moved or deleted: update the entry in the `DIRECTORY.md` of every folder affected.
- File contents changed enough that its description is wrong: rewrite the description.
- Folder added: create its `DIRECTORY.md` and add an entry to the parent's.
- Folder renamed, moved or deleted: update the parent's entry and any links into the folder.

The change is complete when every direct child of each affected folder has exactly one entry and every link resolves.

## Directory file format

```markdown
# <Folder name>

Parent: [<Parent folder name>](../DIRECTORY.md)

## What belongs here

<What this folder holds, and where similar notes go instead.>

## Folders

| Folder | Description |
| --- | --- |
| [<name>](<name>/DIRECTORY.md) | <What the folder holds.> |

## Files

| File | Description |
| --- | --- |
| [<name.md>](<name.md>) | <The subject and the questions the file answers.> |
```

- List direct children only. Deeper items belong to the child folder's own directory.
- Include attachments, such as images, PDFs and Excalidraw drawings. Their descriptions save opening them.
- Leave out `DIRECTORY.md` itself and hidden items such as `.obsidian`, `.claude` and `.git`.
- Write a description specific enough to decide whether to open the file without opening it.
- Write "None yet." in place of an empty table.
- Use relative Markdown links, with spaces in paths written as `%20`. Every directory file has the same name, so an Obsidian wikilink to one is ambiguous.
- The root directory file has no parent line.

## Changing these instructions

Put all agent instructions in this file. `CLAUDE.md` only imports it, and a hook blocks edits to `CLAUDE.md`.
