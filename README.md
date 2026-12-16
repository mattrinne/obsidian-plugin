# obsidian-plugin

A Claude plugin for setting up and working in Obsidian vaults.

## Skills in this plugin

| Skill | Use |
| --- | --- |
| `vault-setup` | Sets up a repository as an Obsidian vault that Claude navigates through linked `DIRECTORY.md` files. Needs Node.js. |
| `vault-sort` | Files notes, drawings and attachments from the inbox and the Excalidraw folder where the vault's `DIRECTORY.md` files say they belong, and updates links. Needs Node.js. |
| `vault-write` | Writes a document to the vault and folder where it belongs, from any project, and updates that folder's `DIRECTORY.md`. Finds the vaults in Obsidian's own vault list. Needs Node.js. |
| `vault-sync` | Commits changes in a vault and merges them into the main branch on GitHub through a pull request, resolving conflicts locally. The other skills run it after each change. Needs Node.js, git and the GitHub CLI. |

## Installing the plugin

In Claude Code, add this repository as a marketplace, then install the plugin from it:

```bash
claude plugin marketplace add mattrinne/obsidian-plugin
```

```bash
claude plugin install obsidian-plugin@mattrinne
```

Start a new session, then ask Claude to set up an Obsidian vault or run `/obsidian-plugin:vault-setup`.

To load a local checkout for one session without installing it, run `claude --plugin-dir <path to this repository>`.

## Adding a skill

Create `skills/<skill-name>/SKILL.md` with `name` and `description` in its frontmatter. Claude Code finds it without a change to the manifests. Check the result with:

```bash
claude plugin validate .
```

## Releasing a change

Push to `main`. `plugin.json` has no `version`, so Claude Code identifies each release by its commit. To update an installed copy:

```bash
claude plugin marketplace update mattrinne
```

```bash
claude plugin update obsidian-plugin@mattrinne
```
