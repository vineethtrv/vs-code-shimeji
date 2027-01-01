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
  const spidermanDir = path.join(context.extensionPath, 'media', 'characters', 'spiderman');
  manifestSets.set('spiderman', new ManifestSpriteSet(spidermanDir));
  const puppyDir = path.join(context.extensionPath, 'media', 'characters', 'puppy');
  manifestSets.set('puppy', new ManifestSpriteSet(puppyDir));
  const mascotDir = path.join(context.extensionPath, 'media', 'characters', 'mascot');
  manifestSets.set('mascot', new ManifestSpriteSet(mascotDir));
  const pikachuDir = path.join(context.extensionPath, 'media', 'characters', 'pikachu');
  manifestSets.set('pikachu', new ManifestSpriteSet(pikachuDir));
  const deadpoolDir = path.join(context.extensionPath, 'media', 'characters', 'deadpool');
  manifestSets.set('deadpool', new ManifestSpriteSet(deadpoolDir));
  const yuriDir = path.join(context.extensionPath, 'media', 'characters', 'yuri');
  manifestSets.set('yuri', new ManifestSpriteSet(yuriDir));
  const nezukoDir = path.join(context.extensionPath, 'media', 'characters', 'nezuko');
  manifestSets.set('nezuko', new ManifestSpriteSet(nezukoDir));
  const sonicDir = path.join(context.extensionPath, 'media', 'characters', 'sonic');
  manifestSets.set('sonic', new ManifestSpriteSet(sonicDir));

  const config = vscode.workspace.getConfiguration('shimeji');
  const initialSize = config.get<number>('initialSize', 64);
  const panelManager = new ShimejiManager(initialSize);
  const editorManager = new ShimejiManager(initialSize);

  const editorRenderer = new EditorRenderer(spritePaths, manifestSets);

  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  statusBarItem.command = 'shimeji.quickMenu';
  context.subscriptions.push(statusBarItem);

  const updateStatusBar = () => {
    const enabled = vscode.workspace.getConfiguration('shimeji').get<boolean>('enabled', true);
    const count = panelManager.getCount();
    statusBarItem.text = enabled ? `$(octoface) ${count}` : '$(octoface) Off';
    statusBarItem.tooltip = 'Cute Shimeji Pets — Click to open pet menu';
    statusBarItem.show();
  };

  const addPetBoth = (characterId: string) => {
    panelManager.addPet(characterId);
    editorManager.addPet(characterId);
    updateStatusBar();
  };

  const removeLastPetBoth = () => {
    panelManager.removeLastPet();
    editorManager.removeLastPet();
    updateStatusBar();
  };

  const clearPetsBoth = () => {
    panelManager.clearPets();
    editorManager.clearPets();
    updateStatusBar();
  };

  const setSizeBoth = (size: number) => {
    panelManager.setSize(size);
    editorManager.setSize(size);
    updateStatusBar();
  };

  const clonePetBoth = (id: string) => {
    const cloned = panelManager.clonePet(id);
    if (cloned) {
      editorManager.addPet(cloned.character.id);
      updateStatusBar();
    }
  };

  const removePetBoth = (id: string) => {
    if (panelManager.removePetById(id)) {
      editorManager.removeLastPet();
      updateStatusBar();
    }
  };

  const setPetSizeSingle = (id: string, size: number) => {
    const idx = panelManager.getPetIndex(id);
    panelManager.setPetSize(id, size);
    if (idx !== -1) {
      editorManager.setPetSizeByIndex(idx, size);
    }
  };

  const webviewRenderer = new WebviewRenderer(
    context.extensionUri,
    spritePaths,
    manifestSets,
    panelManager,
    {
      onAddPet: addPetBoth,
      onClonePet: clonePetBoth,
      onRemovePet: removePetBoth,
      onClearPets: clearPetsBoth,
      onPetSizeChanged: setPetSizeSingle,
    }
  );

  context.subscriptions.push(
    editorRenderer,
    vscode.window.registerWebviewViewProvider(WebviewRenderer.viewType, webviewRenderer)
  );

  const applyConfig = () => {
    const cfg = vscode.workspace.getConfiguration('shimeji');
    const enabled = cfg.get<boolean>('enabled', true);
    const renderMode = cfg.get<RenderMode>('renderMode', 'both');
    const editorWidth = cfg.get<number>('editorWidth', 920);
    const editorHeight = cfg.get<number>('editorHeight', 560);

    editorRenderer.setBounds(editorWidth, editorHeight);
    editorRenderer.setEnabled(enabled && (renderMode === 'both' || renderMode === 'editor'));
    webviewRenderer.setEnabled(enabled && (renderMode === 'both' || renderMode === 'panel'));
    updateStatusBar();
  };

  applyConfig();

  if (config.get<boolean>('autoSpawn', true)) {
    const defaultChar = config.get<string>('defaultCharacter', 'mochi-cat');
    addPetBoth(defaultChar);
  }

  // Render immediately on tab switch or scroll (including brand-new empty tabs).
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => {
      editorRenderer.render(editorManager.getSnapshots());
    }),
    vscode.window.onDidChangeTextEditorVisibleRanges(() => {
      editorRenderer.render(editorManager.getSnapshots());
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
        addPetBoth(charId);
      }
    }),
    vscode.commands.registerCommand('shimeji.chooseCharacter', async () => {
      const charId = await pickCharacter();
      if (charId) {
        await vscode.workspace
          .getConfiguration('shimeji')
          .update('defaultCharacter', charId, vscode.ConfigurationTarget.Global);
        addPetBoth(charId);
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
        { placeHolder: `Current size: ${panelManager.getSize()}px` }
      );
      if (picked) {
        setSizeBoth(picked.size);
        await vscode.workspace
          .getConfiguration('shimeji')
          .update('initialSize', picked.size, vscode.ConfigurationTarget.Global);
      }
    }),
    vscode.commands.registerCommand('shimeji.removeLastPet', () => {
      removeLastPetBoth();
    }),
    vscode.commands.registerCommand('shimeji.clearPets', () => {
      clearPetsBoth();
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
        { placeHolder: `Cute Shimeji Pets (${panelManager.getCount()} active)` }
      );
      if (action) {
        await vscode.commands.executeCommand(action.command);
      }
    })
  );

  // Independent simulation loops: both panelManager and editorManager run at 30 FPS real-time speed.
  let editorFrameAccumulator = 0;
  const tickMs = 33;

  loopTimer = setInterval(() => {
    const dt = tickMs / 1000;
    panelManager.tick(dt);
    editorManager.tick(dt);
    webviewRenderer.render(panelManager.getSnapshots());

    const editorFps = vscode.workspace.getConfiguration('shimeji').get<number>('editorFps', 30);
    const editorInterval = 1 / Math.max(6, Math.min(30, editorFps));
    editorFrameAccumulator += dt;
    if (editorFrameAccumulator >= editorInterval) {
      editorFrameAccumulator = 0;
      editorRenderer.render(editorManager.getSnapshots());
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
