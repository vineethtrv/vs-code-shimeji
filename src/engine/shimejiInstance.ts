import { getCharacter } from '../characters/registry';
import {
  CharacterConfig,
  FacingDirection,
  PetAction,
  PlayBounds,
  ShimejiSnapshot,
  ShimejiState,
} from '../types';

/** Autonomous physics & AI state machine for a single Shimeji pet. */
export class ShimejiInstance {
  public readonly id: string;
  public readonly character: CharacterConfig;

  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public width: number;
  public height: number;
  public state: ShimejiState = 'fall';
  public facing: FacingDirection = 'right';
  public isDragged = false;

  private stateTimer = 0;
  private stateElapsedMs = 0;
  private climbWallSide: 'left' | 'right' = 'right';

  constructor(
    id: string,
    characterId: string,
    size: number,
    bounds: PlayBounds,
    rng: () => number = Math.random
  ) {
    this.id = id;
    this.character = getCharacter(characterId);
    this.width = size;
    this.height = size;
    const maxX = Math.max(0, bounds.width - size);
    this.x = Math.floor(rng() * (maxX + 1));
    this.y = 0;
    this.facing = rng() < 0.5 ? 'left' : 'right';
    this.stateTimer = 1.5;
  }

  /** Update pet size while keeping it clamped inside current bounds. */
  public setSize(size: number, bounds: PlayBounds): void {
    const oldBottom = this.y + this.height;
    this.width = size;
    this.height = size;
    this.y = oldBottom - size;
    this.clampToBounds(bounds);
  }

  public startDrag(): void {
    this.isDragged = true;
    this.vx = 0;
    this.vy = 0;
    this.state = 'drag';
    this.stateElapsedMs = 0;
  }

  public moveDrag(x: number, y: number, bounds: PlayBounds): void {
    if (!this.isDragged) {
      return;
    }
    this.x = x - this.width / 2;
    this.y = y - this.height / 2;
    this.clampToBounds(bounds);
  }

  public endDrag(vx: number, vy: number): void {
    this.isDragged = false;
    this.vx = Math.max(-500, Math.min(500, vx));
    this.vy = Math.max(-500, Math.min(500, vy));
    this.state = 'fall';
    this.stateTimer = 2;
  }

  /** Force the pet into a specific user-triggered action from the context menu. */
  public triggerAction(action: PetAction, bounds: PlayBounds): void {
    const maxY = Math.max(0, bounds.height - this.height);
    this.isDragged = false;
    this.stateElapsedMs = 0;

    switch (action) {
      case 'walk_left':
        this.y = maxY;
        this.facing = 'left';
        this.state = 'walk';
        this.stateTimer = 3.5;
        break;
      case 'walk_right':
        this.y = maxY;
        this.facing = 'right';
        this.state = 'walk';
        this.stateTimer = 3.5;
        break;
      case 'creep_left':
        this.y = maxY;
        this.facing = 'left';
        this.state = 'crawl';
        this.stateTimer = 3.5;
        break;
      case 'creep_right':
        this.y = maxY;
        this.facing = 'right';
        this.state = 'crawl';
        this.stateTimer = 3.5;
        break;
      case 'jump':
        this.vy = this.character.behavior.jumpVelocity;
        this.vx =
          (this.facing === 'right' ? 1 : -1) *
          this.character.behavior.walkSpeed *
          0.8;
        this.state = 'jump';
        this.stateTimer = 2;
        break;
      case 'sit':
        this.y = maxY;
        this.vx = 0;
        this.vy = 0;
        this.state = 'sit';
        this.stateTimer = 4;
        break;
      case 'stand':
      case 'idle':
      default:
        this.y = maxY;
        this.vx = 0;
        this.vy = 0;
        this.state = 'idle';
        this.stateTimer = 3;
        break;
    }
  }

  /** Advance physics & autonomous behavior by dt seconds. */
  public tick(dt: number, bounds: PlayBounds, rng: () => number = Math.random): void {
    const clampedDt = Math.min(Math.max(dt, 0.001), 0.1);
    this.stateElapsedMs += clampedDt * 1000;

    if (this.isDragged) {
      return;
    }

    const prevState = this.state;
    const maxX = Math.max(0, bounds.width - this.width);
    const maxY = Math.max(0, bounds.height - this.height);
    const behavior = this.character.behavior;

    this.stateTimer -= clampedDt;

    switch (this.state) {
      case 'idle':
      case 'sit':
      case 'sleep': {
        this.y = maxY;
        this.vx = 0;
        this.vy = 0;
        if (this.stateTimer <= 0) {
          this.pickNextFloorAction(rng);
        }
        break;
      }

      case 'walk':
      case 'crawl': {
        this.y = maxY;
        const speed = this.state === 'crawl' ? behavior.crawlSpeed : behavior.walkSpeed;
        this.vx = this.facing === 'right' ? speed : -speed;
        this.x += this.vx * clampedDt;

        if (this.x <= 0) {
          this.x = 0;
          this.onHitWall('left', rng);
        } else if (this.x >= maxX) {
          this.x = maxX;
          this.onHitWall('right', rng);
        } else if (this.stateTimer <= 0) {
          this.pickNextFloorAction(rng);
        }
        break;
      }

      case 'climb_wall': {
        this.x = this.climbWallSide === 'left' ? 0 : maxX;
        this.facing = this.climbWallSide === 'left' ? 'left' : 'right';
        this.vy = -behavior.climbSpeed;
        this.y += this.vy * clampedDt;

        if (this.y <= 0) {
          this.y = 0;
          if (rng() < behavior.climbCeilingChance) {
            this.state = 'climb_ceiling';
            this.facing = this.climbWallSide === 'left' ? 'right' : 'left';
            this.stateTimer = 2 + rng() * 3;
          } else {
            this.facing = this.climbWallSide === 'left' ? 'right' : 'left';
            this.vx = this.facing === 'right' ? behavior.walkSpeed * 0.6 : -behavior.walkSpeed * 0.6;
            this.vy = 0;
            this.state = 'fall';
          }
        } else if (this.stateTimer <= 0) {
          // Detach from wall and fall gently
          this.facing = this.climbWallSide === 'left' ? 'right' : 'left';
          this.vx = this.facing === 'right' ? 40 : -40;
          this.vy = 0;
          this.state = 'fall';
        }
        break;
      }

      case 'climb_ceiling': {
        this.y = 0;
        const speed = behavior.climbSpeed * 0.85;
        this.vx = this.facing === 'right' ? speed : -speed;
        this.x += this.vx * clampedDt;

        if (this.x <= 0 || this.x >= maxX) {
          this.x = Math.max(0, Math.min(maxX, this.x));
          this.vx = 0;
          this.vy = 0;
          this.state = 'fall';
        } else if (this.stateTimer <= 0) {
          this.vx = 0;
          this.vy = 0;
          this.state = 'fall';
        }
        break;
      }

      case 'jump':
      case 'fall': {
        this.vy += behavior.gravity * clampedDt;
        this.x += this.vx * clampedDt;
        this.y += this.vy * clampedDt;

        if (this.x <= 0) {
          this.x = 0;
          if (rng() < behavior.climbWallChance * 0.6) {
            this.startClimb('left', rng);
            break;
          }
          this.vx = Math.abs(this.vx) * 0.6;
          this.facing = 'right';
        } else if (this.x >= maxX) {
          this.x = maxX;
          if (rng() < behavior.climbWallChance * 0.6) {
            this.startClimb('right', rng);
            break;
          }
          this.vx = -Math.abs(this.vx) * 0.6;
          this.facing = 'left';
        }

        if (this.y <= 0) {
          this.y = 0;
          this.vy = 0;
        }

        if (this.vy > 0 && this.state === 'jump') {
          this.state = 'fall';
        }

        if (this.y >= maxY) {
          this.y = maxY;
          this.vx = 0;
          this.vy = 0;
          this.pickNextFloorAction(rng);
        }
        break;
      }
    }

    if (this.state !== prevState) {
      this.stateElapsedMs = 0;
    }
  }

  public toSnapshot(bounds?: PlayBounds): ShimejiSnapshot {
    const maxX = bounds ? Math.max(0, bounds.width - this.width) : 0;
    const maxY = bounds ? Math.max(0, bounds.height - this.height) : 0;
    const nx = maxX > 0 ? Math.max(0, Math.min(1, this.x / maxX)) : 0;
    const ny = maxY > 0 ? Math.max(0, Math.min(1, this.y / maxY)) : 0;
    return {
      id: this.id,
      characterId: this.character.id,
      x: Math.round(this.x),
      y: Math.round(this.y),
      nx,
      ny,
      width: this.width,
      height: this.height,
      state: this.state,
      facing: this.facing,
      isDragged: this.isDragged,
      stateElapsedMs: Math.round(this.stateElapsedMs),
    };
  }

  private onHitWall(side: 'left' | 'right', rng: () => number): void {
    if (rng() < this.character.behavior.climbWallChance) {
      this.startClimb(side, rng);
    } else {
      this.facing = side === 'left' ? 'right' : 'left';
      this.stateTimer = 1.5 + rng() * 2.5;
    }
  }

  private startClimb(side: 'left' | 'right', rng: () => number): void {
    this.climbWallSide = side;
    this.state = 'climb_wall';
    this.vx = 0;
    this.stateTimer = 1.5 + rng() * 3.0;
  }

  private pickNextFloorAction(rng: () => number): void {
    const weights = this.character.behavior.floorWeights;
    const entries: Array<[ShimejiState, number]> = [
      ['walk', weights.walk],
      ['crawl', weights.crawl],
      ['jump', weights.jump],
      ['sit', weights.sit],
      ['sleep', weights.sleep],
      ['idle', weights.idle],
    ];

    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    let roll = rng() * total;
    let chosen: ShimejiState = 'idle';

    for (const [state, weight] of entries) {
      roll -= weight;
      if (roll <= 0) {
        chosen = state;
        break;
      }
    }

    this.state = chosen;
    if (chosen === 'walk' || chosen === 'crawl') {
      if (rng() < 0.45) {
        this.facing = this.facing === 'left' ? 'right' : 'left';
      }
      this.stateTimer = 2 + rng() * 3.5;
    } else if (chosen === 'jump') {
      if (rng() < 0.5) {
        this.facing = this.facing === 'left' ? 'right' : 'left';
      }
      const speed = this.character.behavior.walkSpeed * (0.7 + rng() * 0.5);
      this.vx = this.facing === 'right' ? speed : -speed;
      this.vy = this.character.behavior.jumpVelocity;
      this.stateTimer = 2;
    } else if (chosen === 'sleep') {
      this.stateTimer = 3 + rng() * 4;
    } else {
      this.stateTimer = 1.2 + rng() * 2.5;
    }
  }

  private clampToBounds(bounds: PlayBounds): void {
    const maxX = Math.max(0, bounds.width - this.width);
    const maxY = Math.max(0, bounds.height - this.height);
    this.x = Math.max(0, Math.min(maxX, this.x));
    this.y = Math.max(0, Math.min(maxY, this.y));
  }
}
