import * as fs from 'fs';
import * as path from 'path';
import { FacingDirection, ShimejiState } from '../types';

interface ManifestSprite {
  id: string;
  originalPath: string;
}

interface ManifestFrame {
  spriteId: string;
  durationMs: number;
}

interface ManifestAnimation {
  name: string;
  frames: ManifestFrame[];
  loop: 'LOOP' | 'ONESHOT';
}

interface ShimejiManifest {
  sprites: ManifestSprite[];
  animations: Record<string, ManifestAnimation>;
}

export interface ResolvedSpriteFrame {
  key: string;
  filePath: string;
  flipX: boolean;
}

/**
 * Loads frame-by-frame WebP sprite animations from a shimeji.org manifest.json
 * and resolves the active frame for any (state, facing, elapsedMs).
 */
export class ManifestSpriteSet {
  private readonly spriteById = new Map<string, string>();
  private readonly animations: Record<string, ManifestAnimation>;

  constructor(private readonly baseDir: string) {
    const raw = fs.readFileSync(path.join(baseDir, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(raw) as ShimejiManifest;
    for (const s of manifest.sprites) {
      this.spriteById.set(s.id, path.join(baseDir, s.originalPath));
    }
    this.animations = manifest.animations;
  }

  /** Returns all unique sprite keys and file paths for preloading in Webview. */
  public getAllSpriteEntries(): Map<string, string> {
    const map = new Map<string, string>();
    for (const [id, filePath] of this.spriteById.entries()) {
      map.set(id, filePath);
    }
    return map;
  }

  public resolveFrame(
    state: ShimejiState,
    facing: FacingDirection,
    elapsedMs: number
  ): ResolvedSpriteFrame | undefined {
    const animName = this.mapStateToAnimation(state, facing);
    const anim = this.animations[animName] ?? this.animations['stand'];
    if (!anim || anim.frames.length === 0) {
      return undefined;
    }

    const totalMs = anim.frames.reduce((sum, f) => sum + f.durationMs, 0);
    let t = totalMs > 0 ? elapsedMs : 0;
    if (anim.loop === 'LOOP' && totalMs > 0) {
      t = t % totalMs;
    } else if (t >= totalMs) {
      t = Math.max(0, totalMs - 1);
    }

    let chosen = anim.frames[0];
    for (const frame of anim.frames) {
      if (t < frame.durationMs) {
        chosen = frame;
        break;
      }
      t -= frame.durationMs;
    }

    const filePath = this.spriteById.get(chosen.spriteId);
    if (!filePath) {
      return undefined;
    }

    // Shimeji-ee / shimeji.org sprites face left by default; flip horizontally for right.
    const flipX = facing === 'right';
    return {
      key: chosen.spriteId,
      filePath,
      flipX,
    };
  }

  private mapStateToAnimation(state: ShimejiState, facing: FacingDirection): string {
    switch (state) {
      case 'walk':
        return facing === 'left' ? 'walk_left' : 'walk_right';
      case 'crawl':
        return this.animations['custom_move'] ? 'custom_move' : 'walk_left';
      case 'climb_wall':
        return facing === 'left' ? 'climb_left' : 'climb_right';
      case 'climb_ceiling':
        return facing === 'left' ? 'climb_ceiling_left' : 'climb_ceiling_right';
      case 'jump':
        return this.animations['bounce'] ? 'bounce' : 'fall';
      case 'fall':
        return 'fall';
      case 'drag':
        return this.animations['drag'] ? 'drag' : 'fall';
      case 'sit':
        return 'stand';
      case 'sleep':
        return this.animations['custom_move_2'] ? 'custom_move_2' : 'stand';
      case 'idle':
      default:
        return this.animations['idle'] ? 'idle' : 'stand';
    }
  }
}
