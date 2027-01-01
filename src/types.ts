/** All autonomous animation/movement states a Shimeji can enter. */
export type ShimejiState =
  | 'idle'
  | 'walk'
  | 'crawl'
  | 'climb_wall'
  | 'climb_ceiling'
  | 'jump'
  | 'fall'
  | 'sit'
  | 'sleep'
  | 'drag';

export type FacingDirection = 'left' | 'right';

export type PetAction =
  | 'walk_left'
  | 'walk_right'
  | 'creep_left'
  | 'creep_right'
  | 'jump'
  | 'idle'
  | 'sit'
  | 'stand';

export type RenderMode = 'both' | 'editor' | 'panel';

/** Per-character behavior weights and physics tuning. */
export interface BehaviorProfile {
  /** Horizontal walk speed in px/sec. */
  walkSpeed: number;
  /** Horizontal crawl speed in px/sec. */
  crawlSpeed: number;
  /** Vertical/ceiling climb speed in px/sec. */
  climbSpeed: number;
  /** Upward jump velocity (negative Y) in px/sec. */
  jumpVelocity: number;
  /** Downward gravity acceleration in px/sec^2. */
  gravity: number;
  /** Probability [0..1] of grabbing and climbing a wall on horizontal collision. */
  climbWallChance: number;
  /** Probability [0..1] of crawling along the ceiling when reaching top while climbing. */
  climbCeilingChance: number;
  /** Relative weights when choosing an autonomous floor action. */
  floorWeights: {
    walk: number;
    crawl: number;
    jump: number;
    sit: number;
    sleep: number;
    idle: number;
  };
}

/** Definition of a selectable Shimeji character. */
export interface CharacterConfig {
  id: string;
  name: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  eyeColor: string;
  earStyle: 'cat' | 'shiba' | 'ghost' | 'bunny';
  behavior: BehaviorProfile;
}

/** Serializable snapshot of a live Shimeji instance for renderers. */
export interface ShimejiSnapshot {
  id: string;
  characterId: string;
  x: number;
  y: number;
  /** Normalized horizontal position [0..1] between left (0) and right (1) walls. */
  nx: number;
  /** Normalized vertical position [0..1] between ceiling (0) and floor (1). */
  ny: number;
  width: number;
  height: number;
  state: ShimejiState;
  facing: FacingDirection;
  isDragged: boolean;
  /** Elapsed time in the current state (ms) for multi-frame sprite animations. */
  stateElapsedMs: number;
}

/** Bounding box of the surface/viewport where Shimejis move. */
export interface PlayBounds {
  width: number;
  height: number;
}
