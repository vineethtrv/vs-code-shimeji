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
    const previousDecorations = this.activeDecorations;
    const nextDecorations: vscode.TextEditorDecorationType[] = [];

    if (this.enabled && snapshots.length > 0) {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        // Anchor to the top visible line (or 0,0 on a brand-new empty tab).
        const anchorPos = editor.visibleRanges[0]?.start ?? new vscode.Position(0, 0);
        const anchorRange = new vscode.Range(anchorPos, anchorPos);

        for (const pet of snapshots) {
          let spritePath: string | undefined;
          let flipX = false;
          let frameWidth: number | undefined;
          let frameHeight: number | undefined;

          const manifestSet = this.manifestSets.get(pet.characterId);
          if (manifestSet) {
            const resolved = manifestSet.resolveFrame(pet.state, pet.facing, pet.stateElapsedMs);
            spritePath = resolved?.filePath;
            flipX = resolved?.flipX ?? false;
            frameWidth = resolved?.width;
            frameHeight = resolved?.height;
          } else {
            const key = `${pet.characterId}:${pet.state}:${pet.facing}`;
            spritePath = this.spritePaths.get(key);
          }

          if (!spritePath) {
            continue;
          }

          const targetSize = pet.width;
          const intrinsicSize =
            frameWidth && frameHeight
              ? Math.max(frameWidth, frameHeight)
              : manifestSet
                ? manifestSet.getIntrinsicSize()
                : spritePath.endsWith('.webp')
                  ? 512
                  : 64;
          const scale = targetSize / intrinsicSize;

          const maxX = Math.max(0, this.editorWidth - targetSize);
          const maxY = Math.max(0, this.editorHeight - targetSize);
          const leftPx = Math.round(pet.nx * maxX);
          const topPx = Math.round(pet.ny * maxY);
          const scaleX = flipX ? -scale : scale;
          const translateX = flipX ? targetSize : 0;

          const decorationType = vscode.window.createTextEditorDecorationType({
            before: {
              contentIconPath: vscode.Uri.file(spritePath),
              textDecoration: `none; position: absolute; left: ${leftPx}px; top: ${topPx}px; z-index: 50; pointer-events: none; transform-origin: top left; transform: translate(${translateX}px, 0) scale(${scaleX.toFixed(4)}, ${scale.toFixed(4)});`,
            },
          });

          editor.setDecorations(decorationType, [anchorRange]);
          nextDecorations.push(decorationType);
        }
      }
    }

    this.activeDecorations = nextDecorations;
    // Dispose old decorations AFTER applying new ones to prevent blank-frame flicker.
    for (const dec of previousDecorations) {
      dec.dispose();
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
