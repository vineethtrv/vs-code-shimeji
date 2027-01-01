import * as path from 'path';
import * as vscode from 'vscode';
import {
  deleteCustomPet,
  importLocalPetFromDirectory,
  importLocalPetFromZip,
  loadSavedCustomPets,
  readPetNameFromDirectory,
  readPetNameFromZip,
} from './characters/localPetImporter';
import { ManifestSpriteSet } from './characters/manifestLoader';
import { getAllCharacters, getCustomCharacters } from './characters/registry';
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

  const customPetsDir = path.join(context.globalStorageUri.fsPath, 'custom-pets');
  for (const saved of loadSavedCustomPets(customPetsDir)) {
    manifestSets.set(saved.config.id, saved.manifestSet);
  }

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

  const SAVED_PETS_KEY = 'shimeji.savedPets';
  const persistActivePets = () => {
    void context.globalState.update(SAVED_PETS_KEY, panelManager.getSavedStates());
  };

  const addPetBoth = (characterId: string, size?: number, persist = true) => {
    panelManager.addPet(characterId, size);
    editorManager.addPet(characterId, size);
    updateStatusBar();
    if (persist) {
      persistActivePets();
    }
  };

  const removeLastPetBoth = () => {
    panelManager.removeLastPet();
    editorManager.removeLastPet();
    updateStatusBar();
    persistActivePets();
  };

  const clearPetsBoth = () => {
    panelManager.clearPets();
    editorManager.clearPets();
    updateStatusBar();
    persistActivePets();
  };

  const setSizeBoth = (size: number) => {
    panelManager.setSize(size);
    editorManager.setSize(size);
    updateStatusBar();
    persistActivePets();
  };

  const clonePetBoth = (id: string) => {
    const cloned = panelManager.clonePet(id);
    if (cloned) {
      editorManager.addPet(cloned.character.id, cloned.width);
      updateStatusBar();
      persistActivePets();
    }
  };

  const removePetBoth = (id: string) => {
    const idx = panelManager.getPetIndex(id);
    if (idx !== -1 && panelManager.removePetById(id)) {
      editorManager.removePetByIndex(idx);
      updateStatusBar();
      persistActivePets();
    }
  };

  const setPetSizeSingle = (id: string, size: number) => {
    const idx = panelManager.getPetIndex(id);
    panelManager.setPetSize(id, size);
    if (idx !== -1) {
      editorManager.setPetSizeByIndex(idx, size);
    }
    persistActivePets();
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
      onUploadPet: (sourceType?: 'folder' | 'zip') => {
        void vscode.commands.executeCommand('shimeji.uploadPet', sourceType);
      },
    },
    vscode.Uri.file(customPetsDir)
  );

  context.subscriptions.push(
    editorRenderer,
    vscode.window.registerWebviewViewProvider(WebviewRenderer.viewType, webviewRenderer, {
      webviewOptions: { retainContextWhenHidden: true },
    })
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

  const savedPets = context.globalState.get<Array<{ characterId: string; size?: number }>>(
    SAVED_PETS_KEY
  );
  if (Array.isArray(savedPets)) {
    for (const saved of savedPets) {
      if (saved && typeof saved.characterId === 'string') {
        addPetBoth(saved.characterId, saved.size, false);
      }
    }
  } else if (config.get<boolean>('autoSpawn', true)) {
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
    vscode.commands.registerCommand('shimeji.uploadPet', async (preselectedType?: 'folder' | 'zip') => {
      let chosenType: 'folder' | 'zip' | undefined = preselectedType;
      if (!chosenType) {
        const sourceChoice = await vscode.window.showQuickPick(
          [
            {
              label: '$(folder) Select Pet Folder',
              description: 'Folder with shime*.png/.webp sprites or manifest.json',
              sourceType: 'folder' as const,
            },
            {
              label: '$(file-zip) Select .zip Archive',
              description: 'Zipped Shimeji pet pack',
              sourceType: 'zip' as const,
            },
            {
              label: '$(globe) Browse Pets on shimeji.org',
              description: 'Open https://shimeji.org/ to download characters & mascots',
              sourceType: 'web' as const,
            },
          ],
          { placeHolder: 'Upload a local Shimeji pet (or browse shimeji.org)' }
        );
        if (!sourceChoice) {
          return;
        }
        if (sourceChoice.sourceType === 'web') {
          await vscode.env.openExternal(vscode.Uri.parse('https://shimeji.org/'));
          return;
        }
        chosenType = sourceChoice.sourceType;
      }

      const selected = await vscode.window.showOpenDialog({
        canSelectMany: false,
        canSelectFolders: chosenType === 'folder',
        canSelectFiles: chosenType === 'zip',
        filters: chosenType === 'zip' ? { 'Zip Archives': ['zip'] } : undefined,
        openLabel: chosenType === 'folder' ? 'Upload Pet Folder' : 'Upload Pet .zip',
      });
      if (!selected || selected.length === 0) {
        return;
      }

      const pickedPath = selected[0].fsPath;
      const manifestName =
        chosenType === 'zip'
          ? readPetNameFromZip(pickedPath)
          : readPetNameFromDirectory(pickedPath);
      const defaultName =
        manifestName ??
        (chosenType === 'zip'
          ? path.basename(pickedPath, path.extname(pickedPath))
          : path.basename(pickedPath));
      const customName = await vscode.window.showInputBox({
        prompt: 'Name for this Shimeji pet',
        value: defaultName,
        validateInput: (val) => (val.trim().length === 0 ? 'Please enter a name' : undefined),
      });
      if (customName === undefined) {
        return;
      }

      try {
        const imported =
          chosenType === 'zip'
            ? importLocalPetFromZip(pickedPath, customPetsDir, customName)
            : importLocalPetFromDirectory(pickedPath, customPetsDir, customName);
        manifestSets.set(imported.config.id, imported.manifestSet);
        webviewRenderer.notifyCharactersUpdated(imported.config.id);
        addPetBoth(imported.config.id);
        void vscode.window.showInformationMessage(
          `Uploaded "${imported.config.name}" (${imported.manifestSet.getAllSpriteEntries().size} sprites)!`
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Failed to upload Shimeji pet: ${message}`);
      }
    }),
    vscode.commands.registerCommand('shimeji.removeCustomPet', async () => {
      const customChars = getCustomCharacters();
      if (customChars.length === 0) {
        void vscode.window.showInformationMessage('No uploaded custom pets found.');
        return;
      }
      const picked = await vscode.window.showQuickPick(
        customChars.map((c) => ({ label: c.name, description: c.tagline, id: c.id })),
        { placeHolder: 'Select an uploaded pet to delete' }
      );
      if (!picked) {
        return;
      }
      deleteCustomPet(customPetsDir, picked.id);
      manifestSets.delete(picked.id);
      webviewRenderer.notifyCharactersUpdated();
      void vscode.window.showInformationMessage(`Deleted "${picked.label}".`);
    }),
    vscode.commands.registerCommand('shimeji.quickMenu', async () => {
      const action = await vscode.window.showQuickPick(
        [
          { label: '$(add) Add Shimeji Pet', command: 'shimeji.addPet' },
          { label: '$(cloud-upload) Upload Local Pet (Folder or .zip)', command: 'shimeji.uploadPet' },
          { label: '$(symbol-ruler) Change Shimeji Size', command: 'shimeji.changeSize' },
          { label: '$(remove) Remove Last Pet', command: 'shimeji.removeLastPet' },
          { label: '$(trash) Clear All Pets', command: 'shimeji.clearPets' },
          { label: '$(trash) Delete Uploaded Pet', command: 'shimeji.removeCustomPet' },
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
