import * as fs from 'fs';
import * as path from 'path';
import { CharacterConfig, FacingDirection, ShimejiState } from '../types';
import { getAllCharacters } from './registry';

const ALL_STATES: ShimejiState[] = [
  'idle',
  'walk',
  'crawl',
  'climb_wall',
  'climb_ceiling',
  'jump',
  'fall',
  'sit',
  'sleep',
];

const FACINGS: FacingDirection[] = ['left', 'right'];

function renderEars(char: CharacterConfig): string {
  switch (char.earStyle) {
    case 'cat':
      return `
        <polygon points="15,28 19,12 28,24" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="18,25 20,16 25,23" fill="${char.accentColor}"/>
        <polygon points="49,28 45,12 36,24" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="46,25 44,16 39,23" fill="${char.accentColor}"/>`;
    case 'shiba':
      return `
        <polygon points="14,28 17,13 27,23" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="17,25 19,17 24,22" fill="${char.accentColor}"/>
        <polygon points="50,28 47,13 37,23" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="47,25 45,17 40,22" fill="${char.accentColor}"/>`;
    case 'bunny':
      return `
        <ellipse cx="23" cy="18" rx="5" ry="12" transform="rotate(-10 23 18)" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
        <ellipse cx="23" cy="18" rx="2.5" ry="8" transform="rotate(-10 23 18)" fill="${char.accentColor}"/>
        <ellipse cx="41" cy="18" rx="5" ry="12" transform="rotate(10 41 18)" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
        <ellipse cx="41" cy="18" rx="2.5" ry="8" transform="rotate(10 41 18)" fill="${char.accentColor}"/>`;
    case 'ghost':
      return `
        <path d="M29,16 Q32,9 36,15" fill="none" stroke="${char.accentColor}" stroke-width="2.5" stroke-linecap="round"/>`;
  }
}

function renderFace(char: CharacterConfig, state: ShimejiState): string {
  if (state === 'sleep') {
    return `
      <path d="M22,36 Q25,39 28,36" fill="none" stroke="${char.eyeColor}" stroke-width="2" stroke-linecap="round"/>
      <path d="M36,36 Q39,39 42,36" fill="none" stroke="${char.eyeColor}" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="21" cy="39" rx="3" ry="1.8" fill="#FF8FAB" opacity="0.7"/>
      <ellipse cx="43" cy="39" rx="3" ry="1.8" fill="#FF8FAB" opacity="0.7"/>
      <text x="46" y="22" font-family="monospace" font-size="9" font-weight="bold" fill="${char.eyeColor}">z
        <animate attributeName="y" values="22;16;22" dur="1.8s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.9;0.2;0.9" dur="1.8s" repeatCount="indefinite"/>
      </text>`;
  }
  if (state === 'jump' || state === 'fall') {
    return `
      <circle cx="25" cy="34" r="2.8" fill="${char.eyeColor}"/>
      <circle cx="26" cy="33" r="1" fill="#FFFFFF"/>
      <circle cx="39" cy="34" r="2.8" fill="${char.eyeColor}"/>
      <circle cx="40" cy="33" r="1" fill="#FFFFFF"/>
      <ellipse cx="32" cy="40" rx="2.5" ry="2.2" fill="#FF758F"/>`;
  }
  return `
    <circle cx="25" cy="35" r="2.6" fill="${char.eyeColor}"/>
    <circle cx="25.8" cy="34" r="0.9" fill="#FFFFFF"/>
    <circle cx="39" cy="35" r="2.6" fill="${char.eyeColor}"/>
    <circle cx="39.8" cy="34" r="0.9" fill="#FFFFFF"/>
    <ellipse cx="20.5" cy="38.5" rx="2.8" ry="1.6" fill="#FF8FAB" opacity="0.65"/>
    <ellipse cx="43.5" cy="38.5" rx="2.8" ry="1.6" fill="#FF8FAB" opacity="0.65"/>
    <path d="M29,39 Q32,42 35,39" fill="none" stroke="${char.eyeColor}" stroke-width="1.8" stroke-linecap="round"/>`;
}

function renderBodyAndLimbs(char: CharacterConfig, state: ShimejiState): string {
  const isGhost = char.earStyle === 'ghost';

  if (isGhost) {
    // Bottom of ghost sits flush at y=63
    return `
      <path d="M16,36 C16,22 48,22 48,36 L48,63 Q43,58 38,63 Q32,58 26,63 Q21,58 16,63 Z"
        fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2" stroke-linejoin="round"/>`;
  }

  let bodyTransform = '';
  let limbs = '';

  switch (state) {
    case 'crawl':
      // Squished low with paws flush at y=63
      bodyTransform = 'transform="translate(0, 12) scale(1.08, 0.82)"';
      limbs = `
        <ellipse cx="22" cy="60" rx="4.5" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cx" values="20;24;20" dur="0.45s" repeatCount="indefinite"/>
        </ellipse>
        <ellipse cx="42" cy="60" rx="4.5" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cx" values="44;40;44" dur="0.45s" repeatCount="indefinite"/>
        </ellipse>`;
      break;
    case 'sit':
    case 'sleep':
      bodyTransform = 'transform="translate(0, 8)"';
      limbs = `
        <ellipse cx="23" cy="60" rx="4.5" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
        <ellipse cx="41" cy="60" rx="4.5" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>`;
      break;
    case 'walk':
      limbs = `
        <ellipse cx="24" cy="60" rx="4" ry="3.2" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cy" values="60;56;60" dur="0.36s" repeatCount="indefinite"/>
        </ellipse>
        <ellipse cx="40" cy="60" rx="4" ry="3.2" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cy" values="56;60;56" dur="0.36s" repeatCount="indefinite"/>
        </ellipse>`;
      break;
    case 'climb_wall':
    case 'climb_ceiling':
      limbs = `
        <circle cx="15" cy="44" r="3.5" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cy" values="41;48;41" dur="0.4s" repeatCount="indefinite"/>
        </circle>
        <circle cx="49" cy="44" r="3.5" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2">
          <animate attributeName="cy" values="48;41;48" dur="0.4s" repeatCount="indefinite"/>
        </circle>`;
      break;
    case 'jump':
    case 'fall':
      limbs = `
        <ellipse cx="23" cy="58" rx="3.8" ry="4" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
        <ellipse cx="41" cy="58" rx="3.8" ry="4" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>`;
      break;
    default:
      // Idle feet flush at y=63
      limbs = `
        <ellipse cx="25" cy="60" rx="4" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
        <ellipse cx="39" cy="60" rx="4" ry="3" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>`;
      break;
  }

  return `
    ${limbs}
    <g ${bodyTransform}>
      <rect x="15" y="25" width="34" height="33" rx="16" fill="${char.primaryColor}" stroke="${char.eyeColor}" stroke-width="2"/>
      <ellipse cx="32" cy="49" rx="10" ry="7" fill="${char.accentColor}" opacity="0.55"/>
    </g>`;
}

/** Build a self-contained animated SVG string with feet/paws flush against the active border. */
export function buildCharacterSvg(
  char: CharacterConfig,
  state: ShimejiState,
  facing: FacingDirection
): string {
  let orientationTransform = '';

  if (state === 'climb_wall') {
    // Rotate 90deg so feet (y=64) press flush against the left (x=0) or right (x=64) wall!
    orientationTransform =
      facing === 'right' ? 'rotate(-90 32 32)' : 'rotate(90 32 32)';
  } else if (state === 'climb_ceiling') {
    // Flip vertically so feet (y=64) press flush against the top ceiling (y=0)!
    const flipX = facing === 'left' ? 'translate(64, 0) scale(-1, 1) ' : '';
    orientationTransform = `${flipX}translate(0, 64) scale(1, -1)`;
  } else if (facing === 'left') {
    orientationTransform = 'translate(64, 0) scale(-1, 1)';
  }

  const bobAnim =
    state === 'idle' || state === 'walk' || state === 'crawl'
      ? `<animateTransform attributeName="transform" type="translate" values="0,0; 0,-1.5; 0,0" dur="0.7s" repeatCount="indefinite"/>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <g transform="${orientationTransform}">
    <g>
      ${bobAnim}
      ${renderEars(char)}
      ${renderBodyAndLimbs(char, state)}
      ${renderFace(char, state)}
    </g>
  </g>
</svg>`;
}

/** Write all character state SVGs to disk and return a lookup map: `${charId}:${state}:${facing}` -> file path. */
export function ensureSpriteAssets(outputDir: string): Map<string, string> {
  const map = new Map<string, string>();
  fs.mkdirSync(outputDir, { recursive: true });

  for (const char of getAllCharacters()) {
    const charDir = path.join(outputDir, char.id);
    fs.mkdirSync(charDir, { recursive: true });

    for (const state of ALL_STATES) {
      for (const facing of FACINGS) {
        const fileName = `${state}-${facing}.svg`;
        const filePath = path.join(charDir, fileName);
        const svg = buildCharacterSvg(char, state, facing);
        fs.writeFileSync(filePath, svg, 'utf8');
        map.set(`${char.id}:${state}:${facing}`, filePath);
      }
    }
  }

  return map;
}
