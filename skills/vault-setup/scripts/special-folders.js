// Finds the folders that the directory files treat differently.
//
// Staging folders hold files until they are sorted. They have no DIRECTORY.md, and
// their parent lists them without a link: | inbox (staging) | What collects here. |
//
// The folder where the Excalidraw plugin saves drawings is a staging folder too.
//
// The plugin treats every Markdown file in its script folder as a script, so a
// DIRECTORY.md there would appear as a broken script. Plugin-owned files and
// folders are left out of the directory files and never sorted.

const fs = require("fs");
const path = require("path");

const DEFAULTS = {
  folder: "Excalidraw",
  scriptFolderPath: "Excalidraw/Scripts",
  libraryFolderPath: "Excalidraw/Libraries",
  fontAssetsPath: "Excalidraw/CJK Fonts",
  templateFilePath: "Excalidraw/Template.excalidraw",
};

const clean = (value) => (value || "").trim().replace(/^\/+|\/+$/g, "").normalize("NFC");

function stagingFolders(directoryText) {
  return [...directoryText.matchAll(/^\|\s*([^|[]+?)\s+\(staging\)\s*\|/gm)].map((match) =>
    match[1].normalize("NFC")
  );
}

function readExcalidraw(root) {
  const file = path.join(root, ".obsidian/plugins/obsidian-excalidraw-plugin/data.json");
  let saved = {};
  if (fs.existsSync(file)) {
    try {
      saved = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      console.error(`Excalidraw settings are not valid JSON, so the plugin defaults are used: ${error.message}`);
    }
  }
  const settings = { ...DEFAULTS, ...saved };
  // An empty folder setting means that drawings are saved in the vault root.
  const folder = clean(settings.folder);
  const inFolder = (name) => (folder ? `${folder}/${name}` : name);

  const owned = [
    clean(settings.scriptFolderPath),
    clean(settings.libraryFolderPath),
    clean(settings.fontAssetsPath),
    clean(settings.frameworkFolder) || inFolder("Frameworks"),
    inFolder("Fonts"),
    inFolder("resource-collections.json"),
    clean(settings.startupScriptPath) || inFolder("ExcalidrawStartup"),
  ];
  // A template folder elsewhere may be the user's own, so only one inside the
  // Excalidraw folder counts as plugin-owned.
  const template = clean(settings.templateFilePath);
  if (folder && template.startsWith(`${folder}/`)) owned.push(template);
  const ownedPaths = owned.filter((item) => item && item !== folder);

  // Settings may leave out the file extension.
  const isOwned = (relative) => {
    const item = relative.normalize("NFC");
    return (
      item.endsWith(".excalidrawlib") ||
      ownedPaths.some(
        (own) =>
          item === own ||
          item.startsWith(`${own}/`) ||
          [".md", ".js", ".excalidraw", ".excalidraw.md"].some((extension) => item === own + extension)
      )
    );
  };

  return { folder, isOwned };
}

module.exports = { readExcalidraw, stagingFolders };
