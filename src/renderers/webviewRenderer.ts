import * as crypto from 'crypto';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { ManifestSpriteSet } from '../characters/manifestLoader';
import { getAllCharacters } from '../characters/registry';
import { ShimejiManager } from '../engine/shimejiManager';
import { PetAction, ShimejiSnapshot } from '../types';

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
      onClonePet: (id: string) => void;
      onRemovePet: (id: string) => void;
      onClearPets: () => void;
      onPetSizeChanged: (id: string, size: number) => void;
      onUploadPet: (sourceType?: 'folder' | 'zip') => void;
    },
    private readonly customPetsRoot?: vscode.Uri
  ) {}

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.render([]);
    }
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    const localRoots = [vscode.Uri.joinPath(this.extensionUri, 'media')];
    if (this.customPetsRoot) {
      localRoots.push(this.customPetsRoot);
    }
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: localRoots,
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
        case 'setPetSize':
          if (typeof msg.id === 'string' && typeof msg.size === 'number') {
            this.callbacks.onPetSizeChanged(msg.id, msg.size);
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
        case 'petAction':
          if (typeof msg.id === 'string' && typeof msg.action === 'string') {
            this.manager.triggerPetAction(msg.id, msg.action as PetAction);
          }
          break;
        case 'clonePet':
          if (typeof msg.id === 'string') {
            this.callbacks.onClonePet(msg.id);
          }
          break;
        case 'removePet':
          if (typeof msg.id === 'string') {
            this.callbacks.onRemovePet(msg.id);
          }
          break;
        case 'uploadPet':
          this.callbacks.onUploadPet(
            msg.sourceType === 'folder' || msg.sourceType === 'zip' ? msg.sourceType : undefined
          );
          break;
        case 'openShimejiOrg':
          void vscode.env.openExternal(vscode.Uri.parse('https://shimeji.org/'));
          break;
      }
    });

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        this.notifyCharactersUpdated();
        this.render(this.manager.getSnapshots());
      }
    });

    webviewView.onDidDispose(() => {
      this.view = undefined;
    });
  }

  public render(snapshots: ShimejiSnapshot[]): void {
    if (!this.view || !this.view.visible) {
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

  public notifyCharactersUpdated(selectedCharacterId?: string): void {
    if (!this.view) {
      return;
    }
    const { characters, sprites } = this.buildCharacterPayload(this.view.webview);
    void this.view.webview.postMessage({
      type: 'charactersUpdated',
      characters: characters.map((c) => ({ id: c.id, name: c.name })),
      sprites,
      selectedCharacterId,
    });
  }

  private buildCharacterPayload(webview: vscode.Webview): {
    characters: ReturnType<typeof getAllCharacters>;
    sprites: Record<string, string>;
  } {
    const characters = getAllCharacters();
    const sprites: Record<string, string> = {};
    for (const [key, filePath] of this.spritePaths.entries()) {
      try {
        const svg = fs.readFileSync(filePath);
        sprites[key] = 'data:image/svg+xml;base64,' + svg.toString('base64');
      } catch {
        sprites[key] = webview.asWebviewUri(vscode.Uri.file(filePath)).toString();
      }
    }
    for (const [charId, manifestSet] of this.manifestSets.entries()) {
      for (const [spriteId, filePath] of manifestSet.getAllSpriteEntries().entries()) {
        sprites[charId + ':' + spriteId] = webview.asWebviewUri(vscode.Uri.file(filePath)).toString();
      }
    }
    return { characters, sprites };
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('hex');
    const { characters, sprites: spriteUriMap } = this.buildCharacterPayload(webview);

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
    #contextMenu {
      position: fixed;
      z-index: 1000;
      display: none;
      min-width: 175px;
      padding: 4px;
      border-radius: 6px;
      background: var(--vscode-menu-background, #252526);
      color: var(--vscode-menu-foreground, #cccccc);
      border: 1px solid var(--vscode-menu-border, #454545);
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
      font-size: 12px;
    }
    .ctx-section {
      padding: 4px 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
    }
    .ctx-section input[type="range"] {
      width: 84px;
    }
    .ctx-sep {
      height: 1px;
      margin: 4px 0;
      background: var(--vscode-menu-separatorBackground, #454545);
    }
    .ctx-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 5px 8px;
      border: none;
      border-radius: 4px;
      background: transparent;
      color: inherit;
      text-align: left;
      font-size: 12px;
      cursor: pointer;
    }
    .ctx-item:hover {
      background: var(--vscode-menu-selectionBackground, #094771);
      color: var(--vscode-menu-selectionForeground, #ffffff);
    }
    .ctx-item.danger:hover {
      background: #9e2a2b;
      color: #ffffff;
    }
    #uploadModal {
      position: fixed;
      inset: 0;
      z-index: 1100;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 12px;
      background: rgba(0, 0, 0, 0.55);
    }
    #uploadModal.open {
      display: flex;
    }
    .modal-card {
      width: 100%;
      max-width: 280px;
      border-radius: 6px;
      padding: 12px;
      background: var(--vscode-editorWidget-background, #252526);
      color: var(--vscode-editorWidget-foreground, #cccccc);
      border: 1px solid var(--vscode-editorWidget-border, #454545);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
      font-size: 11.5px;
      line-height: 1.45;
    }
    .modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
      font-weight: 600;
      font-size: 12.5px;
    }
    .modal-close {
      background: transparent;
      border: none;
      color: inherit;
      font-size: 14px;
      padding: 0 4px;
      opacity: 0.75;
    }
    .modal-close:hover {
      opacity: 1;
    }
    .modal-steps {
      margin: 0 0 10px 16px;
      padding: 0;
    }
    .modal-steps li {
      margin-bottom: 5px;
    }
    .modal-link {
      color: var(--vscode-textLink-foreground, #3794ff);
      text-decoration: underline;
      cursor: pointer;
      background: none;
      border: none;
      padding: 0;
      font: inherit;
    }
    .modal-actions {
      display: flex;
      gap: 6px;
    }
    .modal-actions button {
      flex: 1;
      padding: 5px 8px;
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <select id="charSelect" title="Choose Shimeji character">${optionsHtml}</select>
    <button id="addBtn" class="primary">+ Add</button>
    <button id="uploadBtn" title="Upload local Shimeji pet (Folder or .zip)">📤 Upload</button>
    <button id="clearBtn">Clear</button>
  </div>
  <div id="stage"></div>
  <div id="uploadModal" role="dialog" aria-modal="true" aria-labelledby="uploadModalTitle">
    <div class="modal-card">
      <div class="modal-header">
        <span id="uploadModalTitle">Upload Shimeji Pet</span>
        <button id="uploadModalClose" class="modal-close" title="Close">✕</button>
      </div>
      <ol class="modal-steps">
        <li>
          Visit <button id="openShimejiOrgBtn" class="modal-link" type="button">shimeji.org ↗</button>
          and pick any character or mascot.
        </li>
        <li>Download the pet's <strong>.zip</strong> archive (or extract its <strong>folder</strong>).</li>
        <li>Upload it below to spawn it in your Playground &amp; Editor.</li>
      </ol>
      <div class="modal-actions">
        <button id="uploadFolderBtn" class="primary" type="button">📁 Folder</button>
        <button id="uploadZipBtn" class="primary" type="button">🗜️ .zip</button>
      </div>
    </div>
  </div>
  <div id="contextMenu" role="menu">
    <div class="ctx-section">
      <span>Size <strong id="ctxSizeVal">${this.manager.getSize()}px</strong></span>
      <input id="ctxSizeSlider" type="range" min="20" max="128" value="${this.manager.getSize()}" />
    </div>
    <div class="ctx-sep"></div>
    <button class="ctx-item" data-action="walk_left">← Go to Left</button>
    <button class="ctx-item" data-action="walk_right">→ Go to Right</button>
    <button class="ctx-item" data-action="creep_left">🐾 Creep Left</button>
    <button class="ctx-item" data-action="creep_right">🐾 Creep Right</button>
    <button class="ctx-item" data-action="jump">⬆️ Jump</button>
    <div class="ctx-sep"></div>
    <button class="ctx-item" data-action="idle">😌 Idle</button>
    <button class="ctx-item" data-action="sit">🧘 Sit</button>
    <button class="ctx-item" data-action="stand">🧍 Stand</button>
    <div class="ctx-sep"></div>
    <button class="ctx-item" data-cmd="clonePet">👯 Clone</button>
    <button class="ctx-item danger" data-cmd="removePet">🗑️ Remove</button>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const stage = document.getElementById('stage');
    const charSelect = document.getElementById('charSelect');
    const addBtn = document.getElementById('addBtn');
    const uploadBtn = document.getElementById('uploadBtn');
    const clearBtn = document.getElementById('clearBtn');
    const uploadModal = document.getElementById('uploadModal');
    const uploadModalClose = document.getElementById('uploadModalClose');
    const openShimejiOrgBtn = document.getElementById('openShimejiOrgBtn');
    const uploadFolderBtn = document.getElementById('uploadFolderBtn');
    const uploadZipBtn = document.getElementById('uploadZipBtn');
    const contextMenu = document.getElementById('contextMenu');
    const ctxSizeSlider = document.getElementById('ctxSizeSlider');
    const ctxSizeVal = document.getElementById('ctxSizeVal');
    const sprites = ${JSON.stringify(spriteUriMap)};

    const petElements = new Map();
    let draggingId = null;
    let contextTargetId = null;
    let lastPointer = { x: 0, y: 0, t: 0 };
    let velocity = { vx: 0, vy: 0 };

    function closeContextMenu() {
      contextMenu.style.display = 'none';
      contextTargetId = null;
    }

    function openContextMenu(petId, currentWidth, clientX, clientY) {
      contextTargetId = petId;
      ctxSizeSlider.value = String(currentWidth);
      ctxSizeVal.textContent = currentWidth + 'px';
      contextMenu.style.display = 'block';
      const menuRect = contextMenu.getBoundingClientRect();
      const left = Math.max(4, Math.min(clientX, window.innerWidth - menuRect.width - 4));
      const top = Math.max(4, Math.min(clientY, window.innerHeight - menuRect.height - 4));
      contextMenu.style.left = left + 'px';
      contextMenu.style.top = top + 'px';
    }

    document.addEventListener('pointerdown', (e) => {
      if (contextMenu.style.display === 'block' && !contextMenu.contains(e.target)) {
        closeContextMenu();
      }
    });

    function closeUploadModal() {
      uploadModal.classList.remove('open');
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeContextMenu();
        closeUploadModal();
      }
    });

    ctxSizeSlider.addEventListener('input', () => {
      if (!contextTargetId) return;
      const val = Number(ctxSizeSlider.value);
      ctxSizeVal.textContent = val + 'px';
      vscode.postMessage({ type: 'setPetSize', id: contextTargetId, size: val });
    });

    contextMenu.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || !contextTargetId) return;
      const action = btn.dataset.action;
      const cmd = btn.dataset.cmd;
      if (action) {
        vscode.postMessage({ type: 'petAction', id: contextTargetId, action });
      } else if (cmd) {
        vscode.postMessage({ type: cmd, id: contextTargetId });
      }
      closeContextMenu();
    });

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

    uploadBtn.addEventListener('click', () => {
      closeContextMenu();
      uploadModal.classList.add('open');
    });

    uploadModalClose.addEventListener('click', closeUploadModal);
    uploadModal.addEventListener('click', (e) => {
      if (e.target === uploadModal) {
        closeUploadModal();
      }
    });

    openShimejiOrgBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'openShimejiOrg' });
    });

    uploadFolderBtn.addEventListener('click', () => {
      closeUploadModal();
      vscode.postMessage({ type: 'uploadPet', sourceType: 'folder' });
    });

    uploadZipBtn.addEventListener('click', () => {
      closeUploadModal();
      vscode.postMessage({ type: 'uploadPet', sourceType: 'zip' });
    });

    clearBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'clearPets' });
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
      if (msg.type === 'charactersUpdated') {
        Object.assign(sprites, msg.sprites || {});
        for (const el of petElements.values()) {
          el.dataset.spriteKey = '';
        }
        const prev = msg.selectedCharacterId || charSelect.value;
        charSelect.innerHTML = '';
        for (const c of msg.characters || []) {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = c.name;
          charSelect.appendChild(opt);
        }
        if (prev) {
          charSelect.value = prev;
        }
        return;
      }
      if (msg.type !== 'frame') return;

      const activeIds = new Set();
      for (const pet of msg.pets) {
        activeIds.add(pet.id);
        let el = petElements.get(pet.id);
        if (!el) {
          el = document.createElement('img');
          el.className = 'pet';
          el.draggable = false;
          el.addEventListener('error', () => {
            el.dataset.spriteKey = '';
          });
          el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            closeContextMenu();
            draggingId = pet.id;
            const rect = stage.getBoundingClientRect();
            lastPointer = { x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() };
            velocity = { vx: 0, vy: 0 };
            vscode.postMessage({ type: 'dragStart', id: pet.id });
          });
          el.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            draggingId = null;
            const currentWidth = Number(el.dataset.petWidth) || 64;
            openContextMenu(pet.id, currentWidth, e.clientX, e.clientY);
          });
          stage.appendChild(el);
          petElements.set(pet.id, el);
        }

        el.dataset.petWidth = String(pet.width);

        const key = pet.spriteKey || (pet.characterId + ':' + pet.state + ':' + pet.facing);
        const src = sprites[key];
        const isBroken = el.complete && el.naturalWidth === 0 && Boolean(el.getAttribute('src'));
        if (src && (el.dataset.spriteKey !== key || isBroken)) {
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
