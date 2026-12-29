import { CharacterConfig } from '../types';

/** Built-in cute Shimeji characters, each with its own personality and physics. */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  'mochi-cat': {
    id: 'mochi-cat',
    name: 'Mochi Cat',
    tagline: 'Curious calico kitty that loves climbing walls and taking cozy naps.',
    primaryColor: '#FFF5EB',
    accentColor: '#FFB085',
    eyeColor: '#2D2A32',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 72,
      crawlSpeed: 42,
      climbSpeed: 58,
      jumpVelocity: -340,
      gravity: 780,
      climbWallChance: 0.65,
      climbCeilingChance: 0.55,
      floorWeights: {
        walk: 30,
        crawl: 12,
        jump: 14,
        sit: 20,
        sleep: 14,
        idle: 10,
      },
    },
  },
  'pixel-shiba': {
    id: 'pixel-shiba',
    name: 'Pixel Shiba',
    tagline: 'Energetic pup that zooms around, jumps high, and rarely sits still.',
    primaryColor: '#F4A261',
    accentColor: '#FFF3E0',
    eyeColor: '#1F1A17',
    earStyle: 'shiba',
    behavior: {
      walkSpeed: 105,
      crawlSpeed: 58,
      climbSpeed: 70,
      jumpVelocity: -410,
      gravity: 820,
      climbWallChance: 0.5,
      climbCeilingChance: 0.35,
      floorWeights: {
        walk: 40,
        crawl: 10,
        jump: 28,
        sit: 10,
        sleep: 4,
        idle: 8,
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

export function getCharacter(characterId: string): CharacterConfig {
  return CHARACTER_REGISTRY[characterId] ?? CHARACTER_REGISTRY['mochi-cat'];
}

export function getAllCharacters(): CharacterConfig[] {
  return Object.values(CHARACTER_REGISTRY);
}
