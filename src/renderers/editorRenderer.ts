import * as vscode from 'vscode';
import { ManifestSpriteSet } from '../characters/manifestLoader';
import { ShimejiSnapshot } from '../types';

/**
 * Renders Shimeji pets inside the active text editor viewport using
 * TextEditorDecorationType (`before` pseudo-elements) anchored to the top visible line.
 * Works immediately on brand-new/empty tabs before any typing.
 */
export class EditorRenderer implements vscode.Disposable {
  private activeDecorations: vscode.TextEditorDecorationType[] = [];
  private spritePaths: Map<string, string>;
  private manifestSets: Map<string, ManifestSpriteSet>;
  private enabled = true;
  private editorWidth = 920;
  private editorHeight = 560;

  constructor(
    spritePaths: Map<string, string>,
    manifestSets: Map<string, ManifestSpriteSet> = new Map()
  ) {
    this.spritePaths = spritePaths;
    this.manifestSets = manifestSets;
  }

  public setBounds(width: number, height: number): void {
    this.editorWidth = Math.max(300, width);
    this.editorHeight = Math.max(200, height);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clear();
    }
  }

  public render(snapshots: ShimejiSnapshot[]): void {
    this.clear();

    if (!this.enabled || snapshots.length === 0) {
      return;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }

    // Anchor to the top visible line (or 0,0 on a brand-new empty tab).
    const anchorPos = editor.visibleRanges[0]?.start ?? new vscode.Position(0, 0);
    const anchorRange = new vscode.Range(anchorPos, anchorPos);

    for (const pet of snapshots) {
      let spritePath: string | undefined;
      let flipX = false;

      const manifestSet = this.manifestSets.get(pet.characterId);
      if (manifestSet) {
        const resolved = manifestSet.resolveFrame(pet.state, pet.facing, pet.stateElapsedMs);
        spritePath = resolved?.filePath;
        flipX = resolved?.flipX ?? false;
      } else {
        const key = `${pet.characterId}:${pet.state}:${pet.facing}`;
        spritePath = this.spritePaths.get(key);
      }

      if (!spritePath) {
        continue;
      }

      const maxX = Math.max(0, this.editorWidth - pet.width);
      const maxY = Math.max(0, this.editorHeight - pet.height);
      const leftPx = Math.round(pet.nx * maxX);
      const topPx = Math.round(pet.ny * maxY);
      const flipCss = flipX ? ' transform: scaleX(-1);' : '';

      const decorationType = vscode.window.createTextEditorDecorationType({
        before: {
          contentIconPath: vscode.Uri.file(spritePath),
          width: `${pet.width}px`,
          height: `${pet.height}px`,
          textDecoration: `none; position: absolute; left: ${leftPx}px; top: ${topPx}px; z-index: 50; pointer-events: none;${flipCss}`,
        },
      });

      editor.setDecorations(decorationType, [anchorRange]);
      this.activeDecorations.push(decorationType);
    }
  }

  public clear(): void {
    for (const dec of this.activeDecorations) {
      dec.dispose();
    }
    this.activeDecorations = [];
  }

  public dispose(): void {
    this.clear();
  }
}
