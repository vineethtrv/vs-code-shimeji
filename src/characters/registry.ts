import { CharacterConfig } from '../types';

/** Built-in cute Shimeji characters, each with its own personality and physics. */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  'mochi-cat': {
    id: 'mochi-cat',
    name: 'Mochi Cat (Pusheen)',
    tagline: 'Cozy 46-sprite Pusheen cat from shimeji.org/u/202h98lz (walks, crawls, climbs walls & ceilings, sits, and naps).',
    primaryColor: '#D8CFC4',
    accentColor: '#9E9388',
    eyeColor: '#2D2A32',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 70,
      crawlSpeed: 44,
      climbSpeed: 56,
      jumpVelocity: -340,
      gravity: 760,
      climbWallChance: 0.7,
      climbCeilingChance: 0.6,
      floorWeights: {
        walk: 28,
        crawl: 16,
        jump: 14,
        sit: 18,
        sleep: 14,
        idle: 10,
      },
    },
  },
  'chibi-ghost': {
    id: 'chibi-ghost',
    name: 'Chibi Ghost',
    tagline: 'Floaty little spirit with low gravity and a fondness for ceilings.',
    primaryColor: '#E8F1FF',
    accentColor: '#A5C8FF',
    eyeColor: '#2B2D42',
    earStyle: 'ghost',
    behavior: {
      walkSpeed: 64,
      crawlSpeed: 50,
      climbSpeed: 76,
      jumpVelocity: -290,
      gravity: 420,
      climbWallChance: 0.8,
      climbCeilingChance: 0.8,
      floorWeights: {
        walk: 28,
        crawl: 18,
        jump: 24,
        sit: 10,
        sleep: 8,
        idle: 12,
      },
    },
  },
  'code-bunny': {
    id: 'code-bunny',
    name: 'Code Bunny',
    tagline: 'Bouncy pastel bunny that hops across your workspace.',
    primaryColor: '#FFE5EC',
    accentColor: '#FF8FAB',
    eyeColor: '#3A2E39',
    earStyle: 'bunny',
    behavior: {
      walkSpeed: 84,
      crawlSpeed: 46,
      climbSpeed: 60,
      jumpVelocity: -440,
      gravity: 800,
      climbWallChance: 0.55,
      climbCeilingChance: 0.45,
      floorWeights: {
        walk: 24,
        crawl: 8,
        jump: 36,
        sit: 14,
        sleep: 8,
        idle: 10,
      },
    },
  },
};

const CUSTOM_CHARACTERS = new Map<string, CharacterConfig>();

export function registerCustomCharacter(config: CharacterConfig): void {
  CUSTOM_CHARACTERS.set(config.id, config);
}

export function unregisterCustomCharacter(characterId: string): void {
  CUSTOM_CHARACTERS.delete(characterId);
}

export function isCustomCharacter(characterId: string): boolean {
  return CUSTOM_CHARACTERS.has(characterId);
}

export function getCustomCharacters(): CharacterConfig[] {
  return Array.from(CUSTOM_CHARACTERS.values());
}

export function getCharacter(characterId: string): CharacterConfig {
  return (
    CHARACTER_REGISTRY[characterId] ??
    CUSTOM_CHARACTERS.get(characterId) ??
    CHARACTER_REGISTRY['mochi-cat']
  );
}

export function getAllCharacters(): CharacterConfig[] {
  return [...Object.values(CHARACTER_REGISTRY), ...CUSTOM_CHARACTERS.values()];
}
