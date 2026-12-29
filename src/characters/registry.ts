import { CharacterConfig } from '../types';

/** Built-in cute Shimeji characters, each with its own personality and physics. */
export const CHARACTER_REGISTRY: Record<string, CharacterConfig> = {
  'mochi-cat': {
    id: 'mochi-cat',
    name: 'Mochi Cat',
    tagline: 'Animated cat from shimeji.org/u/6rdebnsw (walks, creeps, climbs walls & ceilings, jumps, dangles, and sprawls).',
    primaryColor: '#FFF5EB',
    accentColor: '#FFB085',
    eyeColor: '#2D2A32',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 82,
      crawlSpeed: 38,
      climbSpeed: 62,
      jumpVelocity: -370,
      gravity: 760,
      climbWallChance: 0.75,
      climbCeilingChance: 0.7,
      floorWeights: {
        walk: 30,
        crawl: 18,
        jump: 20,
        sit: 14,
        sleep: 10,
        idle: 8,
      },
    },
  },
  'guinea-pig': {
    id: 'guinea-pig',
    name: 'Guinea Pig',
    tagline: 'Cute 98-sprite guinea pig from shimeji.org/u/8nypnnhi (scurries, snacks, popcorn-hops, climbs, and naps).',
    primaryColor: '#F5D0A9',
    accentColor: '#C68B59',
    eyeColor: '#2B2118',
    earStyle: 'shiba',
    behavior: {
      walkSpeed: 74,
      crawlSpeed: 54,
      climbSpeed: 52,
      jumpVelocity: -310,
      gravity: 780,
      climbWallChance: 0.55,
      climbCeilingChance: 0.45,
      floorWeights: {
        walk: 30,
        crawl: 18,
        jump: 14,
        sit: 18,
        sleep: 10,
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
