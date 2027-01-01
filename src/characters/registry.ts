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
  'spiderman': {
    id: 'spiderman',
    name: 'Spider-Man',
    tagline: 'Agile wall-crawler from shimeji.org/u/8lvnztxu (loves climbing walls & ceilings, leaping, and swinging).',
    primaryColor: '#E63946',
    accentColor: '#1D3557',
    eyeColor: '#FFFFFF',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 96,
      crawlSpeed: 64,
      climbSpeed: 82,
      jumpVelocity: -420,
      gravity: 780,
      climbWallChance: 0.9,
      climbCeilingChance: 0.85,
      floorWeights: {
        walk: 32,
        crawl: 16,
        jump: 26,
        sit: 12,
        sleep: 4,
        idle: 10,
      },
    },
  },
  'puppy': {
    id: 'puppy',
    name: 'Puppy',
    tagline: 'Playful 71-sprite puppy from shimeji.org/u/6rkkxj1h (zooms, bounces, climbs, and wags).',
    primaryColor: '#E9C46A',
    accentColor: '#F4A261',
    eyeColor: '#264653',
    earStyle: 'shiba',
    behavior: {
      walkSpeed: 92,
      crawlSpeed: 56,
      climbSpeed: 68,
      jumpVelocity: -390,
      gravity: 800,
      climbWallChance: 0.65,
      climbCeilingChance: 0.5,
      floorWeights: {
        walk: 36,
        crawl: 12,
        jump: 24,
        sit: 12,
        sleep: 6,
        idle: 10,
      },
    },
  },
  'mascot': {
    id: 'mascot',
    name: 'Capybara',
    tagline: 'Chill 102-sprite capybara from shimeji.org/u/bfqgav07 (walks, climbs, bounces, sits, and naps).',
    primaryColor: '#FFD166',
    accentColor: '#06D6A0',
    eyeColor: '#073B4C',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 76,
      crawlSpeed: 50,
      climbSpeed: 62,
      jumpVelocity: -350,
      gravity: 760,
      climbWallChance: 0.68,
      climbCeilingChance: 0.58,
      floorWeights: {
        walk: 30,
        crawl: 12,
        jump: 18,
        sit: 16,
        sleep: 14,
        idle: 10,
      },
    },
  },
  'pikachu': {
    id: 'pikachu',
    name: 'Pikachu',
    tagline: 'Energetic 46-sprite Pikachu from shimeji.org/u/2aqrfyit (zips around, leaps, climbs walls & ceilings, and naps).',
    primaryColor: '#FFD60A',
    accentColor: '#EF233C',
    eyeColor: '#1B1B1E',
    earStyle: 'bunny',
    behavior: {
      walkSpeed: 98,
      crawlSpeed: 54,
      climbSpeed: 68,
      jumpVelocity: -410,
      gravity: 800,
      climbWallChance: 0.7,
      climbCeilingChance: 0.55,
      floorWeights: {
        walk: 34,
        crawl: 12,
        jump: 26,
        sit: 12,
        sleep: 6,
        idle: 10,
      },
    },
  },
  'deadpool': {
    id: 'deadpool',
    name: 'Deadpool',
    tagline: 'Chaotic 46-sprite Deadpool from shimeji.org/u/9br5quvu (walks, creeps, climbs walls & ceilings, leaps, and lounges).',
    primaryColor: '#D62828',
    accentColor: '#1D1E22',
    eyeColor: '#FFFFFF',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 94,
      crawlSpeed: 58,
      climbSpeed: 74,
      jumpVelocity: -400,
      gravity: 780,
      climbWallChance: 0.78,
      climbCeilingChance: 0.7,
      floorWeights: {
        walk: 32,
        crawl: 16,
        jump: 24,
        sit: 12,
        sleep: 6,
        idle: 10,
      },
    },
  },
  'yuri': {
    id: 'yuri',
    name: 'Yuri',
    tagline: 'Graceful 70-sprite Yuri from shimeji.org/u/182lniqd (walks, creeps, climbs, dangles, and relaxes).',
    primaryColor: '#6D597A',
    accentColor: '#B56576',
    eyeColor: '#352245',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 68,
      crawlSpeed: 40,
      climbSpeed: 56,
      jumpVelocity: -340,
      gravity: 760,
      climbWallChance: 0.65,
      climbCeilingChance: 0.55,
      floorWeights: {
        walk: 28,
        crawl: 12,
        jump: 14,
        sit: 20,
        sleep: 12,
        idle: 14,
      },
    },
  },
  'nezuko': {
    id: 'nezuko',
    name: 'Nezuko',
    tagline: 'Agile 70-sprite Nezuko from shimeji.org/u/7gb3ediv (runs, creeps, climbs walls & ceilings, and naps).',
    primaryColor: '#FFAFCC',
    accentColor: '#2B2D42',
    eyeColor: '#FF5D8F',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 88,
      crawlSpeed: 54,
      climbSpeed: 70,
      jumpVelocity: -380,
      gravity: 780,
      climbWallChance: 0.75,
      climbCeilingChance: 0.68,
      floorWeights: {
        walk: 32,
        crawl: 16,
        jump: 20,
        sit: 12,
        sleep: 12,
        idle: 8,
      },
    },
  },
  'sonic': {
    id: 'sonic',
    name: 'Sonic',
    tagline: 'Super-fast 46-sprite Sonic from shimeji.org/u/38tev24b (zooms, leaps high, and climbs walls).',
    primaryColor: '#0077B6',
    accentColor: '#FFD166',
    eyeColor: '#023E8A',
    earStyle: 'shiba',
    behavior: {
      walkSpeed: 135,
      crawlSpeed: 72,
      climbSpeed: 84,
      jumpVelocity: -430,
      gravity: 820,
      climbWallChance: 0.72,
      climbCeilingChance: 0.6,
      floorWeights: {
        walk: 42,
        crawl: 10,
        jump: 28,
        sit: 8,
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
