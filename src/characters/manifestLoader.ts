import * as fs from 'fs';
import * as path from 'path';
import { FacingDirection, ShimejiState } from '../types';

interface ManifestSprite {
  id: string;
  originalPath: string;
  width?: number;
  height?: number;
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
  spriteWidth?: number;
  spriteHeight?: number;
  sprites: ManifestSprite[];
  animations: Record<string, ManifestAnimation>;
}

export interface ResolvedSpriteFrame {
  key: string;
  filePath: string;
  flipX: boolean;
  width?: number;
  height?: number;
}

interface StoredSpriteEntry {
  filePath: string;
  width?: number;
  height?: number;
}

/**
 * Loads frame-by-frame WebP sprite animations from a shimeji.org manifest.json
 * and resolves the active frame for any (state, facing, elapsedMs).
 */
export class ManifestSpriteSet {
  private readonly spriteById = new Map<string, StoredSpriteEntry>();
  private readonly animations: Record<string, ManifestAnimation>;
  private readonly intrinsicSize: number;

  constructor(baseDir: string) {
    const raw = fs.readFileSync(path.join(baseDir, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(raw) as Partial<ShimejiManifest>;
    const sprites = Array.isArray(manifest.sprites) ? manifest.sprites : [];
    const primarySprite = sprites.find((s) => s?.id === 'shime1') ?? sprites[0];
    this.intrinsicSize = manifest.spriteWidth ?? primarySprite?.width ?? 512;
    for (const s of sprites) {
      if (s && typeof s.id === 'string' && typeof s.originalPath === 'string') {
        this.spriteById.set(s.id, {
          filePath: path.join(baseDir, s.originalPath),
          width: s.width,
          height: s.height,
        });
      }
    }
    this.animations =
      manifest.animations && typeof manifest.animations === 'object' ? manifest.animations : {};
  }

  public getIntrinsicSize(): number {
    return this.intrinsicSize;
  }

  /** Returns all unique sprite keys and file paths for preloading in Webview. */
  public getAllSpriteEntries(): Map<string, string> {
    const map = new Map<string, string>();
    for (const [id, entry] of this.spriteById.entries()) {
      map.set(id, entry.filePath);
    }
    return map;
  }

  public resolveFrame(
    state: ShimejiState,
    facing: FacingDirection,
    elapsedMs: number
  ): ResolvedSpriteFrame | undefined {
    const animName = this.mapStateToAnimation(state, facing);
    const anim =
      this.animations[animName] ??
      this.animations['stand_left'] ??
      this.animations['stand'];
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

    const entry = this.spriteById.get(chosen.spriteId);
    if (!entry) {
      return undefined;
    }

    // Shimeji-ee / shimeji.org sprites face left by default; flip horizontally for right.
    const flipX = facing === 'right';
    return {
      key: chosen.spriteId,
      filePath: entry.filePath,
      flipX,
      width: entry.width,
      height: entry.height,
    };
  }

  private mapStateToAnimation(state: ShimejiState, facing: FacingDirection): string {
    const dir = facing === 'left' ? 'left' : 'right';
    switch (state) {
      case 'walk':
        return `walk_${dir}`;
      case 'crawl':
        return this.animations[`creep_${dir}`]
          ? `creep_${dir}`
          : this.animations[`crawl_${dir}`]
            ? `crawl_${dir}`
            : this.animations['motion_1']
              ? 'motion_1'
              : this.animations['custom_move']
                ? 'custom_move'
                : `walk_${dir}`;
      case 'climb_wall':
        return `climb_${dir}`;
      case 'climb_ceiling':
        return `climb_ceiling_${dir}`;
      case 'jump':
        return this.animations[`jump_${dir}`]
          ? `jump_${dir}`
          : this.animations['bounce']
            ? 'bounce'
            : 'fall';
      case 'fall':
        return 'fall';
      case 'drag':
        return this.animations['drag'] ? 'drag' : 'fall';
      case 'sit':
        return this.animations[`sit_dangle_${dir}`]
          ? `sit_dangle_${dir}`
          : this.animations['sits_down']
            ? 'sits_down'
            : this.animations['eat']
              ? 'eat'
              : this.animations[`sit_${dir}`]
                ? `sit_${dir}`
                : this.animations['sit']
                  ? 'sit'
                  : 'stand';
      case 'sleep':
        return this.animations[`sprawl_${dir}`]
          ? `sprawl_${dir}`
          : this.animations['lays_down_and_sleeps']
            ? 'lays_down_and_sleeps'
            : this.animations['motion_2']
              ? 'motion_2'
              : this.animations['custom_move_2']
                ? 'custom_move_2'
                : this.animations['sleep']
                  ? 'sleep'
                  : 'stand';
      case 'idle':
      default:
        return this.animations[`wink_${dir}`]
          ? `wink_${dir}`
          : this.animations['idle']
            ? 'idle'
            : this.animations[`stand_${dir}`]
              ? `stand_${dir}`
              : 'stand';
    }
  }
}
