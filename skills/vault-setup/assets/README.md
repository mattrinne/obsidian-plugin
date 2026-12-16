# {{VAULT_NAME}}

{{VAULT_PURPOSE}}

This repository is an [Obsidian](https://obsidian.md) vault. Open the repository folder as a vault in Obsidian to read and edit the notes. Claude also files and looks up notes here on request.

## Vault directory files

Every folder contains a `DIRECTORY.md`. It says what belongs in the folder and lists each file and folder directly inside it, with a description of each. Each folder entry links to that folder's own `DIRECTORY.md`, so any filed note can be reached from the root by following links.

Staging folders are the exception. They hold files waiting to be sorted, so they have no `DIRECTORY.md`, and the root directory marks them as "(staging)". The Excalidraw plugin saves new drawings in one of them.

Start at the [root directory](DIRECTORY.md).

## Agent instruction files

- [AGENTS.md](AGENTS.md) holds the instructions for finding and filing notes, and the format of a directory file. Change agent behavior there.
- `CLAUDE.md` only imports `AGENTS.md`. A hook stops Claude from changing it.
- `.claude/settings.json` registers that hook, and `.claude/hooks/protect-claude-md.js` contains it. The hook needs Node.js.
