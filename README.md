# VS Code Shimeji Pets

Adorable autonomous Shimeji pets that walk, crawl, climb walls and ceilings, jump, sit, and nap inside your VS Code editor and the interactive Shimeji Playground.

![VS Code Shimeji Pets intro demo](media/Doc/intro.gif)

- **Version**: `0.1.1`
- **Repository**: [https://github.com/vineethtrv/vscode-shimeji-pets](https://github.com/vineethtrv/vscode-shimeji-pets)

## Features & Demos

### 1. Add Pets & Interact in the Shimeji Playground

Open the **Shimeji Pets** panel from the Activity Bar, choose a built-in character (**Mochi Cat**, **Chibi Ghost**, or **Code Bunny**) or any uploaded pet from the dropdown, and click **+ Add**. You can grab, drag, and throw pets around the Playground stage.

![Add pets and interact in the Shimeji Playground](media/Doc/add-pet.gif)

### 2. Watch Pets in Your Text Editor

Pets also roam directly inside your active text editor viewport while you code. You can switch where pets appear using the `shimeji.renderMode` setting (`both`, `editor`, or `panel`).

![Shimeji pets walking and climbing in the VS Code editor](media/Doc/editor.gif)

### 3. Right-Click Context Menu & Controls

Right-click any pet in the Shimeji Playground to open its context menu:
- **Resize** the individual pet (`20px` – `128px` slider)
- **Trigger actions**: Go to Left / Right, Creep Left / Right, Jump, Idle, Sit, Stand
- **Clone** or **Remove** the pet

Active pets and their individual sizes are automatically restored when you restart VS Code.

![Pet right-click context menu options](media/Doc/contextMenu.gif)

### 4. Upload Custom Characters from shimeji.org

Click **📤 Upload** in the Shimeji Playground toolbar to open the upload guide popup:
1. Visit **[https://shimeji.org/](https://shimeji.org/)** (linked directly in the popup) and pick any character or mascot.
2. Download the character's **`.zip`** archive (or extract its **folder**).
3. Click **📁 Folder** or **🗜️ .zip** in the popup to import it — supports `manifest.json` + `animation.json` sequence packs, `shimeji.org` `manifest.json` packs, and classic Shimeji-ee `shime1`–`shime46` sprite folders (`.png`, `.webp`, `.gif`, `.jpg`).

![Upload custom Shimeji pets popup and shimeji.org guide](media/Doc/upload.gif)

## Commands

| Command | Description |
| --- | --- |
| `Shimeji: Add Pet` | Spawn a new pet |
| `Shimeji: Choose Character` | Set the default character and spawn it |
| `Shimeji: Upload Local Pet (Folder or .zip)` | Import a custom Shimeji pet from disk |
| `Shimeji: Delete Uploaded Pet` | Remove an imported custom pet |
| `Shimeji: Change Size` | Resize active pets (32px–96px presets, 20–128px slider) |
| `Shimeji: Remove Last Pet` | Remove the most recently spawned pet |
| `Shimeji: Clear All Pets` | Remove all active pets |
| `Shimeji: Toggle Enable/Disable` | Pause/hide or resume pets |
| `Shimeji: Open Pet Menu` | Quick menu (also accessible from the status bar) |

## Extension Settings

- `shimeji.enabled`: Enable or disable Shimeji pets (`true`).
- `shimeji.renderMode`: Where pets appear — `both`, `editor`, or `panel` (`both`).
- `shimeji.defaultCharacter`: Default character spawned on startup (`mochi-cat`).
- `shimeji.initialSize`: Initial pet size in pixels, `20`–`128` (`64`).
- `shimeji.autoSpawn`: Automatically spawn the default pet on first startup (`true`).
- `shimeji.editorFps`: Editor Mode decoration refresh rate, `6`–`30` (`30`).
- `shimeji.editorWidth` / `shimeji.editorHeight`: Playable bounds in pixels for Editor Mode (`920` × `560`).

## Recent Fixes (`0.1.1`)

- **Editor Mode sprite scaling**: Fixed oversized/zoomed custom characters in Editor Mode by skipping `16×16` tray/metadata icons (`icon.png`, `banner.*`, `thumbnail.*`) during import and scaling each frame by its own intrinsic pixel dimensions.
- **Sidebar Webview reload**: Retained Webview context when hidden and refreshed sprite URIs on visibility restore so pets never turn into blank outlined boxes after switching sidebars.
- **Session persistence**: Saved active pets and individual pet sizes in `globalState` so they remain across VS Code restarts.
- **Local pet pack compatibility**: Added support for `manifest.json` + `animation.json` sequence packs, `shimeji.org` packs, and classic `shime1`–`shime46` folders/`.zip` archives.

## Developer Details

- **Publisher**: `vineethtrv`
- **Source Repository**: [https://github.com/vineethtrv/vscode-shimeji-pets](https://github.com/vineethtrv/vscode-shimeji-pets)
- **Issues & Contributions**: [https://github.com/vineethtrv/vscode-shimeji-pets/issues](https://github.com/vineethtrv/vscode-shimeji-pets/issues)
- **Build & Test**:
  ```bash
  npm install
  npm run typecheck
  npm test
  npm run compile
  ```

## License

MIT — see [LICENSE](LICENSE).
