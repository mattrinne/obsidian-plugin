---
name: vault-write
description: Write a document to the right place in one of the user's Obsidian vaults, choosing the vault and the folder, and updating that folder's DIRECTORY.md. Use when the user asks to save, write, add, file or record something in Obsidian, a vault or their notes, whether it is a document already made in this conversation, an existing file or something still to be written. Works from any project.
---

# Obsidian vault write

The user gives the document, and you decide where it goes. Choose the vault and folder from what the vaults say about themselves, write the document there and report the location. Ask only in the cases listed below.

In the commands below, `<skill>` is the folder that contains this file and `<vault>` is the root of the chosen vault. The scripts need Node.js.

## 1. Choose the vault

If the user named a vault, use that one. Otherwise, or to find its path, list the vaults:

```bash
node "<skill>/scripts/list-vaults.js"
```

Compare the document with each vault's purpose and folders. Judge it by its subject and not by the project this session is open in.

Ask the user when:

- two vaults fit equally well
- no vault's purpose covers the document, even if there is only one vault. Name the vaults you ruled out, and offer to use one of them anyway or to set up a new vault with the `vault-setup` skill.
- the user named a vault marked `NOT SET UP`. Say that the `vault-setup` skill can set it up. Otherwise leave such vaults out, because they do not say what they are for.
- no vaults were found. Ask for the path.

## 2. Choose the folder

Read `AGENTS.md` in the vault root. This session may be open somewhere else, so those instructions are not loaded yet. Follow them where they differ from this skill.

Follow the directory chain from the root `DIRECTORY.md` to the deepest folder whose "What belongs here" section covers the document.

Then look for a note that already covers the same subject: check the descriptions in that folder, and search the vault for the main terms, leaving out hidden folders such as `.obsidian`. If one exists, decide by what the user asked for:

- They want it changed or added to: edit that note.
- The new document is separate but related: write it as a new note and link the two.
- It is unclear whether the new document replaces the old one: ask.

A new subfolder needs no question when the parent's `DIRECTORY.md` calls for one, as in "each project gets its own subfolder", and the document makes its name plain. Any other new folder does: propose it and wait.

If two folders fit equally well or none does, ask, and give your suggestion. Offer the vault's inbox as a choice if it has one.

## 3. Write the document

- Already written in this conversation: save its full, latest text. Do not shorten it.
- An existing file: copy it and leave the original in place. Copy the images it embeds into the same folder as the note, and update the links to them. Replace a relative link to a file outside the vault with plain text that names the file.
- Not written yet: write it now from the conversation and what the user asked for. Ask first only if you lack facts that the document cannot do without.

Name the file by its subject, following any naming rule in the folder's `DIRECTORY.md`, such as a date at the start. Leave out the characters `\ / : * ? " < > | # ^ [ ]`, which break file names or Obsidian links. If that name is taken, choose another. Never overwrite a file to make room.

Link to related notes you found in step 2 with wikilinks. Add properties at the top only if other notes in the vault have them.

## 4. Update the directory files

In the same turn, without asking:

- Add an entry for the document, and for each image copied with it, to the `DIRECTORY.md` of its folder. If you edited an existing note, rewrite its description if it no longer fits.
- For a new subfolder, create its `DIRECTORY.md` and add an entry to the parent's.

Use the format in the vault's `AGENTS.md`. Make each description specific enough to decide whether to open the file without opening it. Replace "None yet." when you add the first row of a table.

Then check the result:

```bash
node "<skill>/../vault-setup/scripts/check-directories.js" "<vault>"
```

Fix every problem in the folders you changed. If it reports problems elsewhere, mention them without fixing them.

## 5. Sync with GitHub

If the vault is a git repository, follow the `vault-sync` skill now, without asking. Pass it every file you created or changed in steps 3 and 4. Skip this if the user said not to commit or push.

## 6. Report

Tell the user:

- the vault and the path of the note within it, with one sentence on why it belongs there
- any folder you created and any existing note you changed
- facts or figures in the document that you supplied yourself, so that the user can check them
- the result of the sync, with the link to the pull request, or that the vault is not a git repository
