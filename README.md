# Cute Shimeji Pets

Adorable autonomous Shimeji pets that walk, crawl, climb walls and ceilings, jump, sit, and nap inside your VS Code editor and the interactive Shimeji Playground.

## Features

- **Two Render Modes**:
  - **Shimeji Playground** (Activity Bar panel): interactive stage where you can drag & throw pets, resize individual pets, and trigger actions via right-click context menu.
  - **Editor Mode**: renders pets directly inside your active text editor viewport.
- **Built-in Characters**:
  - **Mochi Cat (Pusheen)** (`mochi-cat`)
  - **Chibi Ghost** (`chibi-ghost`)
  - **Code Bunny** (`code-bunny`)
- **Upload Local Shimeji Pets** (Folder or `.zip`):
  - Click **📤 Upload** in the Shimeji Playground toolbar or run **Shimeji: Upload Local Pet (Folder or .zip)**.
  - Supports `manifest.json` + `animation.json` sequence packs, `shimeji.org` `manifest.json` packs, and classic Shimeji-ee `shime1`–`shime46` sprite folders (`.png`, `.webp`, `.gif`, `.jpg`).
  - Uploaded pets are persisted across VS Code restarts.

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
- `shimeji.autoSpawn`: Automatically spawn the default pet on startup (`true`).
- `shimeji.editorFps`: Editor Mode decoration refresh rate, `6`–`30` (`30`).
- `shimeji.editorWidth` / `shimeji.editorHeight`: Playable bounds in pixels for Editor Mode (`920` × `560`).

## License

MIT — see [LICENSE](LICENSE).
