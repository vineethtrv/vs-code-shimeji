import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { CharacterConfig } from '../types';
import { ManifestSpriteSet } from './manifestLoader';
import { registerCustomCharacter, unregisterCustomCharacter } from './registry';

const IMAGE_EXTENSIONS = new Set(['.png', '.webp', '.gif', '.jpg', '.jpeg']);
const IGNORED_SPRITE_BASENAMES = new Set(['icon', 'banner', 'thumbnail', 'preview']);
const DEFAULT_SPRITE_SIZE = 128;

export interface ImportedPetResult {
  config: CharacterConfig;
  manifestSet: ManifestSpriteSet;
  petDir: string;
}

interface GeneratedManifestSprite {
  id: string;
  originalPath: string;
  width: number;
  height: number;
}

interface GeneratedManifestAnimation {
  name: string;
  loop: 'LOOP' | 'ONESHOT';
  frames: Array<{ spriteId: string; durationMs: number }>;
}

/**
 * Extracts a .zip archive buffer into `destDir` using Node's built-in zlib.
 * Supports Store (method 0) and Deflate (method 8) entries and guards against path traversal.
 */
export function extractZipBuffer(zipBuffer: Buffer, destDir: string): void {
  const eocdSignature = 0x06054b50;
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuffer.length - 65557);
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === eocdSignature) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid .zip file: End of Central Directory record not found.');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const resolvedDest = path.resolve(destDir);
  fs.mkdirSync(resolvedDest, { recursive: true });

  let offset = centralDirOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > zipBuffer.length || zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Invalid .zip file: corrupt Central Directory header.');
    }

    const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const fileNameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);

    const rawName = zipBuffer.toString('utf8', offset + 46, offset + 46 + fileNameLen);
    offset += 46 + fileNameLen + extraLen + commentLen;

    // Skip macOS resource fork metadata and directory entries.
    if (rawName.startsWith('__MACOSX/') || rawName.endsWith('/')) {
      continue;
    }

    const normalizedRel = path.normalize(rawName).replace(/^([/\\])+/, '');
    const targetPath = path.resolve(resolvedDest, normalizedRel);
    if (!targetPath.startsWith(resolvedDest + path.sep)) {
      throw new Error(`Unsafe zip entry path: ${rawName}`);
    }

    if (
      localHeaderOffset + 30 > zipBuffer.length ||
      zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw new Error(`Invalid local file header for ${rawName}`);
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    let fileData: Buffer;
    if (compressionMethod === 0) {
      fileData = compressedData;
    } else if (compressionMethod === 8) {
      fileData = zlib.inflateRawSync(compressedData);
    } else {
      throw new Error(`Unsupported zip compression method (${compressionMethod}) for ${rawName}`);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, fileData);
  }
}

/** Reads intrinsic pixel dimensions from PNG, GIF, or WebP headers when available. */
export function readImageSize(filePath: string): { width: number; height: number } {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(32);
    const bytesRead = fs.readSync(fd, buf, 0, 32, 0);
    fs.closeSync(fd);

    // PNG: 8-byte signature + IHDR width/height at offsets 16 and 20.
    if (bytesRead >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    // GIF: "GIF87a" or "GIF89a" + uint16 LE width/height at offsets 6 and 8.
    if (bytesRead >= 10 && buf.toString('ascii', 0, 3) === 'GIF') {
      return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
    }
    // WebP: RIFF....WEBP + VP8 / VP8L / VP8X chunk.
    if (bytesRead >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (chunk === 'VP8 ') {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
    }
  } catch {
    // Fall back to default Shimeji sprite dimensions.
  }
  return { width: DEFAULT_SPRITE_SIZE, height: DEFAULT_SPRITE_SIZE };
}

function slugifyId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `custom-${base || 'pet'}-${Date.now().toString(36)}`;
}

function createDefaultCharacterConfig(id: string, name: string, tagline: string): CharacterConfig {
  return {
    id,
    name,
    tagline,
    primaryColor: '#A8DADC',
    accentColor: '#457B9D',
    eyeColor: '#1D3557',
    earStyle: 'cat',
    behavior: {
      walkSpeed: 82,
      crawlSpeed: 50,
      climbSpeed: 64,
      jumpVelocity: -360,
      gravity: 780,
      climbWallChance: 0.72,
      climbCeilingChance: 0.62,
      floorWeights: {
        walk: 32,
        crawl: 14,
        jump: 18,
        sit: 16,
        sleep: 10,
        idle: 10,
      },
    },
  };
}

/** Unwraps single-folder wrappers (common in zip archives) to find the actual pet root. */
function unwrapSingleRoot(dir: string): string {
  let current = dir;
  for (let depth = 0; depth < 3; depth++) {
    if (fs.existsSync(path.join(current, 'manifest.json'))) {
      return current;
    }
    const entries = fs.readdirSync(current, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
    const hasImages = entries.some((e) => e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()));
    if (hasImages) {
      return current;
    }
    const subdirs = entries.filter((e) => e.isDirectory() && e.name !== '__MACOSX');
    if (subdirs.length === 1 && entries.length === 1) {
      current = path.join(current, subdirs[0].name);
      continue;
    }
    break;
  }
  return current;
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX') {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function collectImagesRecursive(dir: string, out: string[], depth = 0): void {
  if (depth > 4 || !fs.existsSync(dir)) {
    return;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectImagesRecursive(full, out, depth + 1);
    } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
}

function filterNonSpriteMetadata(files: string[]): string[] {
  const filtered = files.filter((filePath) => {
    const base = path.basename(filePath, path.extname(filePath)).toLowerCase();
    return !IGNORED_SPRITE_BASENAMES.has(base);
  });
  return filtered.length > 0 ? filtered : files;
}

function findSpriteFiles(rootDir: string): string[] {
  const candidates = [
    path.join(rootDir, 'sprites'),
    path.join(rootDir, 'img'),
    path.join(rootDir, 'images'),
    path.join(rootDir, 'assets'),
    rootDir,
  ];
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) {
      continue;
    }
    const files = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => path.join(dir, e.name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (files.length > 0) {
      return filterNonSpriteMetadata(files);
    }
  }

  const recursive: string[] = [];
  collectImagesRecursive(rootDir, recursive);
  return filterNonSpriteMetadata(
    recursive.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  );
}

function isValidShimejiManifest(manifestPath: string): boolean {
  if (!fs.existsSync(manifestPath)) {
    return false;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      sprites?: unknown;
      animations?: unknown;
    };
    return (
      Array.isArray(parsed?.sprites) &&
      parsed.sprites.length > 0 &&
      Boolean(parsed?.animations && typeof parsed.animations === 'object')
    );
  } catch {
    return false;
  }
}

function buildGeneratedManifest(spriteFiles: string[], destSpritesDir: string): string {
  fs.mkdirSync(destSpritesDir, { recursive: true });

  const sprites: GeneratedManifestSprite[] = [];
  const availableIds = new Set<string>();

  for (const srcFile of spriteFiles) {
    const fileName = path.basename(srcFile);
    const destFile = path.join(destSpritesDir, fileName);
    fs.copyFileSync(srcFile, destFile);

    const id = path.basename(fileName, path.extname(fileName)).toLowerCase();
    const dims = readImageSize(destFile);
    sprites.push({
      id,
      originalPath: `sprites/${fileName}`,
      width: dims.width,
      height: dims.height,
    });
    availableIds.add(id);
  }

  const fallbackId = sprites[0].id;
  const pick = (preferred: string[]): string[] => {
    const matched = preferred.filter((id) => availableIds.has(id));
    return matched.length > 0 ? matched : [fallbackId];
  };

  const makeAnim = (
    name: string,
    loop: 'LOOP' | 'ONESHOT',
    ids: string[],
    durationMs: number
  ): GeneratedManifestAnimation => ({
    name,
    loop,
    frames: ids.map((spriteId) => ({ spriteId, durationMs })),
  });

  const walkIds = pick(['shime1', 'shime2', 'shime1', 'shime3']);
  const creepIds = pick(['shime20', 'shime21']);
  const climbIds = pick(['shime12', 'shime13', 'shime14', 'shime13']);
  const ceilingIds = pick(['shime23', 'shime24', 'shime25', 'shime24']);
  const dragIds = pick(['shime5', 'shime6', 'shime7', 'shime8', 'shime9', 'shime10']);
  const sitIds = pick(['shime11']);
  const sleepIds = pick(['shime26', 'shime29']);
  const idleIds = pick(['shime1', 'shime15', 'shime16', 'shime17']);

  // If the folder doesn't use shimeN naming, cycle through up to 4 sprites for walk.
  const genericWalk = !availableIds.has('shime1')
    ? sprites.slice(0, Math.min(4, sprites.length)).map((s) => s.id)
    : walkIds;

  const animations: Record<string, GeneratedManifestAnimation> = {
    stand: makeAnim('stand', 'ONESHOT', [pick(['shime1'])[0]], 1500),
    idle: makeAnim('idle', 'LOOP', idleIds, 400),
    walk_left: makeAnim('walk_left', 'LOOP', genericWalk, 140),
    walk_right: makeAnim('walk_right', 'LOOP', genericWalk, 140),
    creep_left: makeAnim('creep_left', 'LOOP', creepIds, 220),
    creep_right: makeAnim('creep_right', 'LOOP', creepIds, 220),
    climb_left: makeAnim('climb_left', 'LOOP', climbIds, 180),
    climb_right: makeAnim('climb_right', 'LOOP', climbIds, 180),
    climb_ceiling_left: makeAnim('climb_ceiling_left', 'LOOP', ceilingIds, 180),
    climb_ceiling_right: makeAnim('climb_ceiling_right', 'LOOP', ceilingIds, 180),
    jump_left: makeAnim('jump_left', 'LOOP', pick(['shime22']), 200),
    jump_right: makeAnim('jump_right', 'LOOP', pick(['shime22']), 200),
    fall: makeAnim('fall', 'LOOP', pick(['shime4']), 200),
    drag: makeAnim('drag', 'LOOP', dragIds, 120),
    sit_left: makeAnim('sit_left', 'ONESHOT', sitIds, 2000),
    sit_right: makeAnim('sit_right', 'ONESHOT', sitIds, 2000),
    sprawl_left: makeAnim('sprawl_left', 'LOOP', sleepIds, 600),
    sprawl_right: makeAnim('sprawl_right', 'LOOP', sleepIds, 600),
  };

  const primarySprite = sprites.find((s) => s.id === 'shime1') ?? sprites[0];

  return JSON.stringify(
    {
      spriteWidth: primarySprite.width,
      spriteHeight: primarySprite.height,
      sprites,
      animations,
    },
    null,
    2
  );
}

interface SequenceManifest {
  name?: string;
  description?: string;
  animationSchema?: {
    path?: string;
  };
  sprites?: {
    type?: string;
    basePath?: string;
    filePattern?: string;
    spriteCount?: number;
    size?: [number, number];
  };
}

interface LegacyAnimationFile {
  animations?: Array<{
    key?: string;
    loop?: string;
    frames?: Array<{
      sprite?: number;
      durationTicks?: number;
    }>;
  }>;
}

function readManifestMetadata(rootDir: string): { name?: string; description?: string } {
  const manifestPath = path.join(rootDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return {};
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SequenceManifest;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : undefined,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim()
          : undefined,
    };
  } catch {
    return {};
  }
}

/** Reads the pet `name` from a local folder's `manifest.json`, if present. */
export function readPetNameFromDirectory(dirPath: string): string | undefined {
  try {
    return readManifestMetadata(unwrapSingleRoot(dirPath)).name;
  } catch {
    return undefined;
  }
}

/** Reads the pet `name` from a `.zip` archive's `manifest.json` without leaving temp files. */
export function readPetNameFromZip(zipPath: string): string | undefined {
  try {
    const zipBuffer = fs.readFileSync(zipPath);
    const eocdSignature = 0x06054b50;
    let eocdOffset = -1;
    const minOffset = Math.max(0, zipBuffer.length - 65557);
    for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
      if (zipBuffer.readUInt32LE(i) === eocdSignature) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      return undefined;
    }
    const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
    let offset = zipBuffer.readUInt32LE(eocdOffset + 16);
    for (let i = 0; i < totalEntries; i++) {
      if (offset + 46 > zipBuffer.length || zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
        break;
      }
      const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
      const compressedSize = zipBuffer.readUInt32LE(offset + 20);
      const fileNameLen = zipBuffer.readUInt16LE(offset + 28);
      const extraLen = zipBuffer.readUInt16LE(offset + 30);
      const commentLen = zipBuffer.readUInt16LE(offset + 32);
      const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);
      const rawName = zipBuffer.toString('utf8', offset + 46, offset + 46 + fileNameLen);
      offset += 46 + fileNameLen + extraLen + commentLen;

      if (rawName.startsWith('__MACOSX/') || path.posix.basename(rawName) !== 'manifest.json') {
        continue;
      }
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
      const raw =
        compressionMethod === 0
          ? compressedData
          : compressionMethod === 8
            ? zlib.inflateRawSync(compressedData)
            : undefined;
      if (!raw) {
        continue;
      }
      const parsed = JSON.parse(raw.toString('utf8')) as SequenceManifest;
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        return parsed.name.trim();
      }
    }
  } catch {
    // Fall back to zip filename.
  }
  return undefined;
}

function formatSequenceSpriteName(pattern: string, index: number): string {
  const match = pattern.match(/%0?(\d*)d/);
  if (!match) {
    return `${index}${path.extname(pattern) || '.webp'}`;
  }
  const width = match[1] ? Number(match[1]) : 0;
  const padded = String(index).padStart(width, '0');
  return pattern.replace(match[0], padded);
}

/**
 * Converts a `manifest.json` + `animation.json` pack (with `sprites.type === "SEQUENCE"`)
 * into the normalized `ManifestSpriteSet` format inside `petDir`.
 */
function tryConvertAnimationJsonPack(sourceDir: string, petDir: string): boolean {
  const manifestPath = path.join(sourceDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return false;
  }

  let seqManifest: SequenceManifest;
  try {
    seqManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SequenceManifest;
  } catch {
    return false;
  }

  const animRelPath = seqManifest.animationSchema?.path || 'animation.json';
  const animPath = path.join(sourceDir, animRelPath);
  if (!fs.existsSync(animPath)) {
    return false;
  }

  let animData: LegacyAnimationFile;
  try {
    animData = JSON.parse(fs.readFileSync(animPath, 'utf8')) as LegacyAnimationFile;
  } catch {
    return false;
  }

  if (!Array.isArray(animData.animations) || animData.animations.length === 0) {
    return false;
  }

  const basePath = seqManifest.sprites?.basePath || 'sprites/';
  const srcSpritesDir = path.join(sourceDir, basePath);
  if (!fs.existsSync(srcSpritesDir)) {
    return false;
  }

  const destSpritesDir = path.join(petDir, 'sprites');
  copyDirRecursive(srcSpritesDir, destSpritesDir);

  const filePattern = seqManifest.sprites?.filePattern || '%04d.webp';
  const size = seqManifest.sprites?.size;
  const spriteFiles = findSpriteFiles(petDir);
  if (spriteFiles.length === 0) {
    return false;
  }

  const firstDims =
    Array.isArray(size) && size.length === 2 && size[0] > 0 && size[1] > 0
      ? { width: size[0], height: size[1] }
      : readImageSize(spriteFiles[0]);

  const sprites: GeneratedManifestSprite[] = [];
  const fileNameToId = new Map<string, string>();
  for (const filePath of spriteFiles) {
    const fileName = path.basename(filePath);
    const spriteId = path.basename(fileName, path.extname(fileName));
    sprites.push({
      id: spriteId,
      originalPath: `sprites/${fileName}`,
      width: firstDims.width,
      height: firstDims.height,
    });
    fileNameToId.set(fileName, spriteId);
  }

  const animations: Record<string, GeneratedManifestAnimation> = {};
  for (const anim of animData.animations) {
    if (!anim.key || !Array.isArray(anim.frames) || anim.frames.length === 0) {
      continue;
    }
    const frames: Array<{ spriteId: string; durationMs: number }> = [];
    for (const f of anim.frames) {
      if (typeof f.sprite !== 'number') {
        continue;
      }
      const expectedFile = formatSequenceSpriteName(filePattern, f.sprite);
      const spriteId =
        fileNameToId.get(expectedFile) ??
        sprites[f.sprite]?.id;
      if (!spriteId) {
        continue;
      }
      const ticks = typeof f.durationTicks === 'number' && f.durationTicks > 0 ? f.durationTicks : 4;
      frames.push({
        spriteId,
        durationMs: Math.max(16, Math.round(ticks * 40)),
      });
    }
    if (frames.length > 0) {
      animations[anim.key] = {
        name: anim.key,
        loop: anim.loop === 'LOOP' ? 'LOOP' : 'ONESHOT',
        frames,
      };
    }
  }

  if (Object.keys(animations).length === 0) {
    return false;
  }

  fs.writeFileSync(
    path.join(petDir, 'manifest.json'),
    JSON.stringify(
      {
        name: seqManifest.name,
        description: seqManifest.description,
        spriteWidth: firstDims.width,
        spriteHeight: firstDims.height,
        sprites,
        animations,
      },
      null,
      2
    ),
    'utf8'
  );
  return true;
}

/**
 * Imports a local Shimeji pet folder into `storageRoot/<petId>/` and registers it.
 * Supports shimeji.org `manifest.json`, `manifest.json` + `animation.json` sequence packs,
 * and classic Shimeji-ee sprite folders.
 */
export function importLocalPetFromDirectory(
  sourceDir: string,
  storageRoot: string,
  customName?: string
): ImportedPetResult {
  const effectiveSource = unwrapSingleRoot(sourceDir);
  const manifestMeta = readManifestMetadata(effectiveSource);
  const displayName =
    (customName ?? manifestMeta.name ?? path.basename(effectiveSource)).trim() || 'Custom Pet';
  const id = slugifyId(displayName);
  const petDir = path.join(storageRoot, id);

  fs.mkdirSync(petDir, { recursive: true });

  const manifestSrc = path.join(effectiveSource, 'manifest.json');
  if (isValidShimejiManifest(manifestSrc)) {
    copyDirRecursive(effectiveSource, petDir);
  } else if (!tryConvertAnimationJsonPack(effectiveSource, petDir)) {
    const spriteFiles = findSpriteFiles(effectiveSource);
    if (spriteFiles.length === 0) {
      fs.rmSync(petDir, { recursive: true, force: true });
      throw new Error(
        'No sprite images (.png, .webp, .gif, .jpg) or manifest.json found in the selected folder.'
      );
    }
    const manifestJson = buildGeneratedManifest(spriteFiles, path.join(petDir, 'sprites'));
    fs.writeFileSync(path.join(petDir, 'manifest.json'), manifestJson, 'utf8');
  }

  const manifestSet = new ManifestSpriteSet(petDir);
  if (manifestSet.getAllSpriteEntries().size === 0) {
    fs.rmSync(petDir, { recursive: true, force: true });
    throw new Error('The pet manifest contains no sprites.');
  }

  const tagline =
    manifestMeta.description ??
    `Local Shimeji pet (${manifestSet.getAllSpriteEntries().size} sprites)`;
  const config = createDefaultCharacterConfig(id, displayName, tagline);
  fs.writeFileSync(path.join(petDir, 'pet.json'), JSON.stringify(config, null, 2), 'utf8');
  registerCustomCharacter(config);

  return { config, manifestSet, petDir };
}

/**
 * Extracts a local `.zip` Shimeji archive into a temporary directory, imports it into
 * `storageRoot`, and registers the resulting character.
 */
export function importLocalPetFromZip(
  zipPath: string,
  storageRoot: string,
  customName?: string
): ImportedPetResult {
  const tempDir = path.join(storageRoot, `.tmp-extract-${Date.now().toString(36)}`);
  try {
    const zipBuffer = fs.readFileSync(zipPath);
    extractZipBuffer(zipBuffer, tempDir);
    const effectiveRoot = unwrapSingleRoot(tempDir);
    const manifestMeta = readManifestMetadata(effectiveRoot);
    const fallbackName = manifestMeta.name ?? path.basename(zipPath, path.extname(zipPath));
    return importLocalPetFromDirectory(tempDir, storageRoot, customName ?? fallbackName);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

/** Loads all previously uploaded local pets from `storageRoot` on startup. */
export function loadSavedCustomPets(storageRoot: string): ImportedPetResult[] {
  if (!fs.existsSync(storageRoot)) {
    return [];
  }
  const loaded: ImportedPetResult[] = [];
  for (const entry of fs.readdirSync(storageRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) {
      continue;
    }
    const petDir = path.join(storageRoot, entry.name);
    const petMetaPath = path.join(petDir, 'pet.json');
    const manifestPath = path.join(petDir, 'manifest.json');
    if (!fs.existsSync(petMetaPath) || !fs.existsSync(manifestPath)) {
      continue;
    }
    try {
      const config = JSON.parse(fs.readFileSync(petMetaPath, 'utf8')) as CharacterConfig;
      const manifestSet = new ManifestSpriteSet(petDir);
      registerCustomCharacter(config);
      loaded.push({ config, manifestSet, petDir });
    } catch {
      // Skip corrupted custom pet directories without blocking extension activation.
    }
  }
  return loaded;
}

/** Deletes a previously uploaded custom pet from disk and unregisters it. */
export function deleteCustomPet(storageRoot: string, petId: string): boolean {
  const petDir = path.join(storageRoot, petId);
  unregisterCustomCharacter(petId);
  if (!fs.existsSync(petDir)) {
    return false;
  }
  fs.rmSync(petDir, { recursive: true, force: true });
  return true;
}
