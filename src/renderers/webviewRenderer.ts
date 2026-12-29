import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { ManifestSpriteSet } from '../characters/manifestLoader';
import { getAllCharacters } from '../characters/registry';
import { ShimejiManager } from '../engine/shimejiManager';
import { ShimejiSnapshot } from '../types';

/**
 * Interactive Sidebar/Panel WebviewView renderer with smooth updates,
 * character spawning controls, size slider, and mouse drag-and-throw support.
 */
export class WebviewRenderer implements vscode.WebviewViewProvider {
  public static readonly viewType = 'shimeji.playgroundView';

  private view?: vscode.WebviewView;
  private enabled = true;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly spritePaths: Map<string, string>,
    private readonly manifestSets: Map<string, ManifestSpriteSet>,
    private readonly manager: ShimejiManager,
    private readonly callbacks: {
      onAddPet: (characterId: string) => void;
      onClearPets: () => void;
      onSizeChanged: (size: number) => void;
    }
  ) {}

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.render([]);
    }
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')],
    };

    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((msg) => {
      switch (msg.type) {
        case 'resize':
          if (typeof msg.width === 'number' && typeof msg.height === 'number') {
            this.manager.setBounds({ width: msg.width, height: msg.height });
          }
          break;
        case 'addPet':
          if (typeof msg.characterId === 'string') {
            this.callbacks.onAddPet(msg.characterId);
          }
          break;
        case 'clearPets':
          this.callbacks.onClearPets();
          break;
        case 'setSize':
          if (typeof msg.size === 'number') {
            this.callbacks.onSizeChanged(msg.size);
          }
          break;
        case 'commitSize':
          if (typeof msg.size === 'number') {
            void vscode.workspace
              .getConfiguration('shimeji')
              .update('size', this.manager.getSize(), vscode.ConfigurationTarget.Global);
          }
          break;
        case 'dragStart':
          this.manager.getPet(msg.id)?.startDrag();
          break;
        case 'dragMove':
          this.manager
            .getPet(msg.id)
            ?.moveDrag(msg.x, msg.y, { width: msg.width, height: msg.height });
          break;
        case 'dragEnd':
          this.manager.getPet(msg.id)?.endDrag(msg.vx ?? 0, msg.vy ?? 0);
          break;
      }
    });

    webviewView.onDidDispose(() => {
      this.view = undefined;
    });
  }

  public render(snapshots: ShimejiSnapshot[]): void {
    if (!this.view) {
      return;
    }
    const payload = this.enabled
      ? snapshots.map((pet) => {
          const manifestSet = this.manifestSets.get(pet.characterId);
          if (manifestSet) {
            const resolved = manifestSet.resolveFrame(pet.state, pet.facing, pet.stateElapsedMs);
            return {
              ...pet,
              spriteKey: resolved ? `${pet.characterId}:${resolved.key}` : `${pet.characterId}:sprite-1`,
              flipX: resolved?.flipX ?? false,
            };
          }
          return {
            ...pet,
            spriteKey: `${pet.characterId}:${pet.state}:${pet.facing}`,
            flipX: false,
          };
        })
      : [];
    void this.view.webview.postMessage({
      type: 'frame',
      pets: payload,
      size: this.manager.getSize(),
    });
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('hex');
    const characters = getAllCharacters();

    const spriteUriMap: Record<string, string> = {};
    for (const [key, filePath] of this.spritePaths.entries()) {
      spriteUriMap[key] = webview.asWebviewUri(vscode.Uri.file(filePath)).toString();
    }
    for (const [charId, manifestSet] of this.manifestSets.entries()) {
      for (const [spriteId, filePath] of manifestSet.getAllSpriteEntries().entries()) {
        spriteUriMap[charId + ':' + spriteId] = webview.asWebviewUri(vscode.Uri.file(filePath)).toString();
      }
    }

    const optionsHtml = characters
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; user-select: none; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      display: flex;
      flex-direction: column;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 6px 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
      background: var(--vscode-sideBarSectionHeader-background);
      align-items: center;
      font-size: 11px;
    }
    select, button {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
      border: 1px solid var(--vscode-contrastBorder, transparent);
      border-radius: 3px;
      padding: 3px 6px;
      font-size: 11px;
      cursor: pointer;
    }
    button.primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    label.size-control {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
    }
    input[type="range"] {
      width: 64px;
      accent-color: var(--vscode-button-background);
    }
    #stage {
      position: relative;
      flex: 1;
      width: 100%;
      overflow: hidden;
    }
    .pet {
      position: absolute;
      top: 0;
      left: 0;
      cursor: grab;
      will-change: transform;
      touch-action: none;
    }
    .pet:active {
      cursor: grabbing;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <select id="charSelect" title="Choose Shimeji character">${optionsHtml}</select>
    <button id="addBtn" class="primary">+ Add</button>
    <button id="clearBtn">Clear</button>
    <label class="size-control">
      Size <input id="sizeSlider" type="range" min="20" max="128" value="${this.manager.getSize()}" />
    </label>
  </div>
  <div id="stage"></div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const stage = document.getElementById('stage');
    const charSelect = document.getElementById('charSelect');
    const addBtn = document.getElementById('addBtn');
    const clearBtn = document.getElementById('clearBtn');
    const sizeSlider = document.getElementById('sizeSlider');
    const sprites = ${JSON.stringify(spriteUriMap)};

    const petElements = new Map();
    let draggingId = null;
    let lastPointer = { x: 0, y: 0, t: 0 };
    let velocity = { vx: 0, vy: 0 };

    function reportBounds() {
      const rect = stage.getBoundingClientRect();
      vscode.postMessage({ type: 'resize', width: rect.width, height: rect.height });
    }

    const ro = new ResizeObserver(reportBounds);
    ro.observe(stage);
    reportBounds();

    addBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'addPet', characterId: charSelect.value });
    });

    clearBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'clearPets' });
    });

    sizeSlider.addEventListener('input', () => {
      vscode.postMessage({ type: 'setSize', size: Number(sizeSlider.value) });
    });
    sizeSlider.addEventListener('change', () => {
      vscode.postMessage({ type: 'commitSize', size: Number(sizeSlider.value) });
    });

    stage.addEventListener('pointermove', (e) => {
      if (!draggingId) return;
      const rect = stage.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastPointer.t) / 1000);
      velocity.vx = (x - lastPointer.x) / dt;
      velocity.vy = (y - lastPointer.y) / dt;
      lastPointer = { x, y, t: now };
      vscode.postMessage({ type: 'dragMove', id: draggingId, x, y, width: rect.width, height: rect.height });
    });

    window.addEventListener('pointerup', () => {
      if (!draggingId) return;
      vscode.postMessage({ type: 'dragEnd', id: draggingId, vx: velocity.vx, vy: velocity.vy });
      draggingId = null;
    });

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type !== 'frame') return;

      if (typeof msg.size === 'number' && document.activeElement !== sizeSlider) {
        sizeSlider.value = String(msg.size);
      }

      const activeIds = new Set();
      for (const pet of msg.pets) {
        activeIds.add(pet.id);
        let el = petElements.get(pet.id);
        if (!el) {
          el = document.createElement('img');
          el.className = 'pet';
          el.draggable = false;
          el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            draggingId = pet.id;
            const rect = stage.getBoundingClientRect();
            lastPointer = { x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() };
            velocity = { vx: 0, vy: 0 };
            vscode.postMessage({ type: 'dragStart', id: pet.id });
          });
          stage.appendChild(el);
          petElements.set(pet.id, el);
        }

        const key = pet.spriteKey || (pet.characterId + ':' + pet.state + ':' + pet.facing);
        const src = sprites[key];
        if (src && el.dataset.spriteKey !== key) {
          el.src = src;
          el.dataset.spriteKey = key;
        }
        el.style.width = pet.width + 'px';
        el.style.height = pet.height + 'px';
        const scaleX = pet.flipX ? ' scaleX(-1)' : '';
        el.style.transform = 'translate3d(' + pet.x + 'px, ' + pet.y + 'px, 0)' + scaleX;
      }

      for (const [id, el] of petElements.entries()) {
        if (!activeIds.has(id)) {
          el.remove();
          petElements.delete(id);
        }
      }
    });
  </script>
</body>
</html>`;
  }
}
