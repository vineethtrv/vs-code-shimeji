import * as path from 'path';
import * as vscode from 'vscode';
import { ManifestSpriteSet } from './characters/manifestLoader';
import { getAllCharacters } from './characters/registry';
import { ensureSpriteAssets } from './characters/spriteGenerator';
import { ShimejiManager } from './engine/shimejiManager';
import { EditorRenderer } from './renderers/editorRenderer';
import { WebviewRenderer } from './renderers/webviewRenderer';
import { RenderMode } from './types';

let loopTimer: NodeJS.Timeout | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const spriteDir = path.join(context.extensionPath, 'media', 'generated');
  const spritePaths = ensureSpriteAssets(spriteDir);

  const manifestSets = new Map<string, ManifestSpriteSet>();
  const mochiCatDir = path.join(context.extensionPath, 'media', 'characters', 'mochi-cat');
  manifestSets.set('mochi-cat', new ManifestSpriteSet(mochiCatDir));

  const config = vscode.workspace.getConfiguration('shimeji');
  const initialSize = config.get<number>('size', 48);
  const manager = new ShimejiManager(initialSize);

  const editorRenderer = new EditorRenderer(spritePaths, manifestSets);

  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  statusBarItem.command = 'shimeji.quickMenu';
  context.subscriptions.push(statusBarItem);

  const updateStatusBar = () => {
    const enabled = vscode.workspace.getConfiguration('shimeji').get<boolean>('enabled', true);
    const count = manager.getCount();
    statusBarItem.text = enabled ? `$(octoface) ${count}` : '$(octoface) Off';
    statusBarItem.tooltip = 'Cute Shimeji Pets — Click to open pet menu';
    statusBarItem.show();
  };

  const webviewRenderer = new WebviewRenderer(
    context.extensionUri,
    spritePaths,
    manifestSets,
    manager,
    updateStatusBar
  );

  context.subscriptions.push(
    editorRenderer,
    vscode.window.registerWebviewViewProvider(WebviewRenderer.viewType, webviewRenderer)
  );

  const applyConfig = () => {
    const cfg = vscode.workspace.getConfiguration('shimeji');
    const enabled = cfg.get<boolean>('enabled', true);
    const renderMode = cfg.get<RenderMode>('renderMode', 'both');
    const size = cfg.get<number>('size', 48);
    const editorWidth = cfg.get<number>('editorWidth', 920);
    const editorHeight = cfg.get<number>('editorHeight', 560);
    const editorSize = cfg.get<number>('editorSize', 36);

    manager.setSize(size);
    editorRenderer.setBounds(editorWidth, editorHeight);
    editorRenderer.setEditorSize(editorSize);
    editorRenderer.setEnabled(enabled && (renderMode === 'both' || renderMode === 'editor'));
    webviewRenderer.setEnabled(enabled && (renderMode === 'both' || renderMode === 'panel'));
    updateStatusBar();
  };

  applyConfig();

  if (config.get<boolean>('autoSpawn', true)) {
    const defaultChar = config.get<string>('defaultCharacter', 'mochi-cat');
    manager.addPet(defaultChar);
    updateStatusBar();
  }

  // Render immediately on tab switch or scroll (including brand-new empty tabs).
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => {
      editorRenderer.render(manager.getSnapshots());
    }),
    vscode.window.onDidChangeTextEditorVisibleRanges(() => {
      editorRenderer.render(manager.getSnapshots());
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('shimeji')) {
        applyConfig();
      }
    })
  );

  const pickCharacter = async (): Promise<string | undefined> => {
    const items = getAllCharacters().map((c) => ({
      label: c.name,
      description: c.id,
      detail: c.tagline,
      characterId: c.id,
    }));
    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: 'Choose a cute Shimeji character to spawn',
    });
    return picked?.characterId;
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('shimeji.addPet', async () => {
      const charId = await pickCharacter();
      if (charId) {
        manager.addPet(charId);
        updateStatusBar();
      }
    }),
    vscode.commands.registerCommand('shimeji.chooseCharacter', async () => {
      const charId = await pickCharacter();
      if (charId) {
        await vscode.workspace
          .getConfiguration('shimeji')
          .update('defaultCharacter', charId, vscode.ConfigurationTarget.Global);
        manager.addPet(charId);
        updateStatusBar();
      }
    }),
    vscode.commands.registerCommand('shimeji.changeSize', async () => {
      const picked = await vscode.window.showQuickPick(
        [
          { label: 'Small (32px)', size: 32 },
          { label: 'Medium (48px)', size: 48 },
          { label: 'Large (64px)', size: 64 },
          { label: 'Extra Large (96px)', size: 96 },
        ],
        { placeHolder: `Current size: ${manager.getSize()}px` }
      );
      if (picked) {
        manager.setSize(picked.size);
        await vscode.workspace
          .getConfiguration('shimeji')
          .update('size', picked.size, vscode.ConfigurationTarget.Global);
      }
    }),
    vscode.commands.registerCommand('shimeji.removeLastPet', () => {
      manager.removeLastPet();
      updateStatusBar();
    }),
    vscode.commands.registerCommand('shimeji.clearPets', () => {
      manager.clearPets();
      updateStatusBar();
    }),
    vscode.commands.registerCommand('shimeji.toggleEnabled', async () => {
      const cfg = vscode.workspace.getConfiguration('shimeji');
      const current = cfg.get<boolean>('enabled', true);
      await cfg.update('enabled', !current, vscode.ConfigurationTarget.Global);
    }),
    vscode.commands.registerCommand('shimeji.quickMenu', async () => {
      const action = await vscode.window.showQuickPick(
        [
          { label: '$(add) Add Shimeji Pet', command: 'shimeji.addPet' },
          { label: '$(symbol-ruler) Change Shimeji Size', command: 'shimeji.changeSize' },
          { label: '$(remove) Remove Last Pet', command: 'shimeji.removeLastPet' },
          { label: '$(trash) Clear All Pets', command: 'shimeji.clearPets' },
          { label: '$(eye) Toggle Enable / Disable', command: 'shimeji.toggleEnabled' },
        ],
        { placeHolder: `Cute Shimeji Pets (${manager.getCount()} active)` }
      );
      if (action) {
        await vscode.commands.executeCommand(action.command);
      }
    })
  );

  // Simulation loop: 30 FPS physics + webview, throttled editor decoration updates.
  let editorFrameAccumulator = 0;
  const tickMs = 33;

  loopTimer = setInterval(() => {
    const dt = tickMs / 1000;
    manager.tick(dt);
    const snapshots = manager.getSnapshots();
    webviewRenderer.render(snapshots);

    const editorFps = vscode.workspace.getConfiguration('shimeji').get<number>('editorFps', 18);
    const editorInterval = 1 / Math.max(2, Math.min(30, editorFps));
    editorFrameAccumulator += dt;
    if (editorFrameAccumulator >= editorInterval) {
      editorFrameAccumulator = 0;
      editorRenderer.render(snapshots);
    }
  }, tickMs);

  context.subscriptions.push({
    dispose: () => {
      if (loopTimer) {
        clearInterval(loopTimer);
        loopTimer = undefined;
      }
    },
  });
}

export function deactivate(): void {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = undefined;
  }
}
