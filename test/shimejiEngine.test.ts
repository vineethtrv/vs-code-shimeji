import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import test from 'node:test';
import * as zlib from 'node:zlib';
import {
  deleteCustomPet,
  importLocalPetFromDirectory,
  importLocalPetFromZip,
  loadSavedCustomPets,
  readPetNameFromDirectory,
  readPetNameFromZip,
} from '../src/characters/localPetImporter.ts';
import { ManifestSpriteSet } from '../src/characters/manifestLoader.ts';
import { getAllCharacters, getCharacter, isCustomCharacter } from '../src/characters/registry.ts';
import { buildCharacterSvg } from '../src/characters/spriteGenerator.ts';
import { ShimejiInstance } from '../src/engine/shimejiInstance.ts';
import { ShimejiManager } from '../src/engine/shimejiManager.ts';

test('character registry provides multiple distinct characters with unique behaviors', () => {
  const chars = getAllCharacters();
  assert.ok(chars.length >= 4, 'Expected at least 4 built-in characters');

  const cat = getCharacter('mochi-cat');
  const puppy = getCharacter('puppy');
  const ghost = getCharacter('chibi-ghost');

  assert.notEqual(cat.behavior.walkSpeed, puppy.behavior.walkSpeed);
  assert.ok(ghost.behavior.gravity < puppy.behavior.gravity, 'Ghost should have lower gravity');
});

test('shimeji instance falls to floor, walks, climbs wall, and climbs ceiling', () => {
  const bounds = { width: 300, height: 200 };
  // Deterministic RNG that always picks high climb probability & walk
  const pet = new ShimejiInstance('pet-1', 'mochi-cat', 48, bounds, () => 0.1);
  assert.equal(pet.state, 'fall');

  // Tick until pet lands on floor (maxY = 200 - 48 = 152)
  for (let i = 0; i < 60; i++) {
    pet.tick(0.033, bounds, () => 0.1);
  }
  assert.equal(Math.round(pet.y), 152);

  // Force walk to right wall and hit it with rng=0.1 (< climbWallChance 0.65)
  pet.state = 'walk';
  pet.facing = 'right';
  pet.x = 250;
  pet.tick(0.1, bounds, () => 0.1);
  assert.equal(pet.state, 'climb_wall');

  // Climb from mid-wall to top (y=0) and transition to ceiling climb (rng=0.1 < climbCeilingChance 0.55)
  pet.y = 50;
  for (let i = 0; i < 40; i++) {
    pet.tick(0.05, bounds, () => 0.1);
    if (pet.state === 'climb_ceiling') {
      break;
    }
  }
  assert.equal(pet.state, 'climb_ceiling');
  assert.equal(pet.y, 0);
});

test('shimeji manager supports multiple pets and live resizing', () => {
  const manager = new ShimejiManager(48, { width: 400, height: 300 });
  manager.addPet('mochi-cat');
  manager.addPet('puppy');
  manager.addPet('chibi-ghost');
  manager.addPet('code-bunny');

  assert.equal(manager.getCount(), 4);

  manager.setSize(96);
  const snapshots = manager.getSnapshots();
  assert.equal(snapshots.length, 4);
  for (const s of snapshots) {
    assert.equal(s.width, 96);
    assert.equal(s.height, 96);
    assert.ok(s.x >= 0 && s.x <= 400 - 96);
    assert.ok(s.y >= 0 && s.y <= 300 - 96);
  }

  manager.removeLastPet();
  assert.equal(manager.getCount(), 3);

  manager.clearPets();
  assert.equal(manager.getCount(), 0);
});

test('sprite generator builds valid SVG for character states and facings', () => {
  const bunny = getCharacter('code-bunny');
  const svgLeft = buildCharacterSvg(bunny, 'jump', 'left');
  const svgCeiling = buildCharacterSvg(bunny, 'climb_ceiling', 'right');

  assert.ok(svgLeft.startsWith('<svg'));
  assert.ok(svgLeft.includes('scale(-1, 1)'));
  assert.ok(svgCeiling.includes('scale(1, -1)'));
});

test('manifest sprite loader resolves 46-sprite Pusheen cat animations from shimeji.org/u/202h98lz', () => {
  const catDir = path.join(process.cwd(), 'media', 'characters', 'mochi-cat');
  const set = new ManifestSpriteSet(catDir);
  assert.equal(set.getAllSpriteEntries().size, 46);
  assert.equal(set.getIntrinsicSize(), 128);

  const walkLeft0 = set.resolveFrame('walk', 'left', 0);
  const walkLeftLater = set.resolveFrame('walk', 'left', 180);
  const walkRight = set.resolveFrame('walk', 'right', 0);
  const crawlFrame = set.resolveFrame('crawl', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'left', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const dragFrame = set.resolveFrame('drag', 'left', 0);

  assert.ok(walkLeft0?.filePath.endsWith('.webp'));
  assert.ok(walkLeftLater && walkLeftLater.key !== walkLeft0?.key);
  assert.equal(walkLeft0?.flipX, false);
  assert.equal(walkRight?.flipX, true);
  assert.ok(crawlFrame?.filePath.endsWith('.webp'));
  assert.ok(climbFrame?.filePath.endsWith('.webp'));
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(dragFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves Yuri, Nezuko, and Sonic animations', () => {
  const yuriSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'yuri'));
  assert.equal(yuriSet.getAllSpriteEntries().size, 70);
  assert.equal(yuriSet.getIntrinsicSize(), 512);
  assert.ok(yuriSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(yuriSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));

  const nezukoSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'nezuko'));
  assert.equal(nezukoSet.getAllSpriteEntries().size, 70);
  assert.equal(nezukoSet.getIntrinsicSize(), 512);
  assert.ok(nezukoSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
  assert.ok(nezukoSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));

  const sonicSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'sonic'));
  assert.equal(sonicSet.getAllSpriteEntries().size, 46);
  assert.equal(sonicSet.getIntrinsicSize(), 128);
  assert.ok(sonicSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(sonicSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
});



test('localPetImporter falls back to sprite scan when manifest.json has no sprites array', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-nonmanifest-'));
  try {
    const srcDir = path.join(tmpRoot, 'ext-pack');
    const imgDir = path.join(srcDir, 'nested', 'frames');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'manifest.json'),
      JSON.stringify({ manifest_version: 3, name: 'Some Extension' })
    );
    fs.writeFileSync(path.join(imgDir, 'shime1.png'), createFakePng(128, 128));

    const imported = importLocalPetFromDirectory(srcDir, storageDir, 'Ext Pet');
    assert.equal(imported.config.name, 'Ext Pet');
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 1);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('shime1.png'));

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter imports example-download/shimeji-pet folder and zip using manifest.json name and animation.json', () => {
  const exampleDir = path.join(process.cwd(), 'example-download', 'shimeji-pet');
  const exampleZip = path.join(process.cwd(), 'example-download', 'shimeji-pet.zip');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-example-test-'));

  try {
    const storageDir = path.join(tmpRoot, 'storage');

    assert.equal(readPetNameFromDirectory(exampleDir), 'Pierrot');
    assert.equal(readPetNameFromZip(exampleZip), 'Pierrot');

    const fromFolder = importLocalPetFromDirectory(exampleDir, storageDir);
    assert.equal(fromFolder.config.name, 'Pierrot');
    assert.equal(fromFolder.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromFolder.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromFolder.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('crawl', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
    assert.ok(fromFolder.manifestSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('drag', 'left', 0)?.filePath.endsWith('.webp'));

    const fromZip = importLocalPetFromZip(exampleZip, storageDir);
    assert.equal(fromZip.config.name, 'Pierrot');
    assert.equal(fromZip.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromZip.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromZip.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, fromFolder.config.id);
    deleteCustomPet(storageDir, fromZip.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('manifest sprite loader resolves 46-sprite Spider-Man animations from shimeji.org/u/8lvnztxu', () => {
  const spideyDir = path.join(process.cwd(), 'media', 'characters', 'spiderman');
  const set = new ManifestSpriteSet(spideyDir);
  assert.equal(set.getAllSpriteEntries().size, 46);
  assert.equal(set.getIntrinsicSize(), 128);

  const walkFrame = set.resolveFrame('walk', 'left', 0);
  const crawlFrame = set.resolveFrame('crawl', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'right', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const dragFrame = set.resolveFrame('drag', 'left', 0);

  assert.ok(walkFrame?.filePath.endsWith('.webp'));
  assert.ok(crawlFrame?.filePath.endsWith('.webp'));
  assert.equal(climbFrame?.flipX, true);
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(dragFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves Yuri, Nezuko, and Sonic animations', () => {
  const yuriSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'yuri'));
  assert.equal(yuriSet.getAllSpriteEntries().size, 70);
  assert.equal(yuriSet.getIntrinsicSize(), 512);
  assert.ok(yuriSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(yuriSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));

  const nezukoSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'nezuko'));
  assert.equal(nezukoSet.getAllSpriteEntries().size, 70);
  assert.equal(nezukoSet.getIntrinsicSize(), 512);
  assert.ok(nezukoSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
  assert.ok(nezukoSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));

  const sonicSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'sonic'));
  assert.equal(sonicSet.getAllSpriteEntries().size, 46);
  assert.equal(sonicSet.getIntrinsicSize(), 128);
  assert.ok(sonicSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(sonicSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
});



test('localPetImporter falls back to sprite scan when manifest.json has no sprites array', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-nonmanifest-'));
  try {
    const srcDir = path.join(tmpRoot, 'ext-pack');
    const imgDir = path.join(srcDir, 'nested', 'frames');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'manifest.json'),
      JSON.stringify({ manifest_version: 3, name: 'Some Extension' })
    );
    fs.writeFileSync(path.join(imgDir, 'shime1.png'), createFakePng(128, 128));

    const imported = importLocalPetFromDirectory(srcDir, storageDir, 'Ext Pet');
    assert.equal(imported.config.name, 'Ext Pet');
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 1);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('shime1.png'));

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter imports example-download/shimeji-pet folder and zip using manifest.json name and animation.json', () => {
  const exampleDir = path.join(process.cwd(), 'example-download', 'shimeji-pet');
  const exampleZip = path.join(process.cwd(), 'example-download', 'shimeji-pet.zip');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-example-test-'));

  try {
    const storageDir = path.join(tmpRoot, 'storage');

    assert.equal(readPetNameFromDirectory(exampleDir), 'Pierrot');
    assert.equal(readPetNameFromZip(exampleZip), 'Pierrot');

    const fromFolder = importLocalPetFromDirectory(exampleDir, storageDir);
    assert.equal(fromFolder.config.name, 'Pierrot');
    assert.equal(fromFolder.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromFolder.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromFolder.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('crawl', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
    assert.ok(fromFolder.manifestSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('drag', 'left', 0)?.filePath.endsWith('.webp'));

    const fromZip = importLocalPetFromZip(exampleZip, storageDir);
    assert.equal(fromZip.config.name, 'Pierrot');
    assert.equal(fromZip.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromZip.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromZip.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, fromFolder.config.id);
    deleteCustomPet(storageDir, fromZip.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('manifest sprite loader resolves 71-sprite Puppy animations from shimeji.org/u/6rkkxj1h', () => {
  const puppyDir = path.join(process.cwd(), 'media', 'characters', 'puppy');
  const set = new ManifestSpriteSet(puppyDir);
  assert.equal(set.getAllSpriteEntries().size, 71);
  assert.equal(set.getIntrinsicSize(), 512);

  const walkFrame = set.resolveFrame('walk', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'right', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const idleFrame = set.resolveFrame('idle', 'left', 0);
  const dragFrame = set.resolveFrame('drag', 'left', 0);

  assert.ok(walkFrame?.filePath.endsWith('.webp'));
  assert.equal(climbFrame?.flipX, true);
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(idleFrame?.filePath.endsWith('.webp'));
  assert.ok(dragFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves 102-sprite Mascot animations from shimeji.org/u/bfqgav07', () => {
  const mascotDir = path.join(process.cwd(), 'media', 'characters', 'mascot');
  const set = new ManifestSpriteSet(mascotDir);
  assert.equal(set.getAllSpriteEntries().size, 102);
  assert.equal(set.getIntrinsicSize(), 512);

  const walkFrame = set.resolveFrame('walk', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'right', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const sitFrame = set.resolveFrame('sit', 'left', 0);
  const sleepFrame = set.resolveFrame('sleep', 'left', 0);
  const idleFrame = set.resolveFrame('idle', 'left', 0);

  assert.ok(walkFrame?.filePath.endsWith('.webp'));
  assert.equal(climbFrame?.flipX, true);
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(sitFrame?.filePath.endsWith('.webp'));
  assert.ok(sleepFrame?.filePath.endsWith('.webp'));
  assert.ok(idleFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves 46-sprite Pikachu animations from shimeji.org/u/2aqrfyit', () => {
  const pikachuDir = path.join(process.cwd(), 'media', 'characters', 'pikachu');
  const set = new ManifestSpriteSet(pikachuDir);
  assert.equal(set.getAllSpriteEntries().size, 46);
  assert.equal(set.getIntrinsicSize(), 128);

  const walkFrame = set.resolveFrame('walk', 'left', 0);
  const crawlFrame = set.resolveFrame('crawl', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'right', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const dragFrame = set.resolveFrame('drag', 'left', 0);

  assert.ok(walkFrame?.filePath.endsWith('.webp'));
  assert.ok(crawlFrame?.filePath.endsWith('.webp'));
  assert.equal(climbFrame?.flipX, true);
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(dragFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves Yuri, Nezuko, and Sonic animations', () => {
  const yuriSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'yuri'));
  assert.equal(yuriSet.getAllSpriteEntries().size, 70);
  assert.equal(yuriSet.getIntrinsicSize(), 512);
  assert.ok(yuriSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(yuriSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));

  const nezukoSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'nezuko'));
  assert.equal(nezukoSet.getAllSpriteEntries().size, 70);
  assert.equal(nezukoSet.getIntrinsicSize(), 512);
  assert.ok(nezukoSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
  assert.ok(nezukoSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));

  const sonicSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'sonic'));
  assert.equal(sonicSet.getAllSpriteEntries().size, 46);
  assert.equal(sonicSet.getIntrinsicSize(), 128);
  assert.ok(sonicSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(sonicSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
});



test('localPetImporter falls back to sprite scan when manifest.json has no sprites array', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-nonmanifest-'));
  try {
    const srcDir = path.join(tmpRoot, 'ext-pack');
    const imgDir = path.join(srcDir, 'nested', 'frames');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'manifest.json'),
      JSON.stringify({ manifest_version: 3, name: 'Some Extension' })
    );
    fs.writeFileSync(path.join(imgDir, 'shime1.png'), createFakePng(128, 128));

    const imported = importLocalPetFromDirectory(srcDir, storageDir, 'Ext Pet');
    assert.equal(imported.config.name, 'Ext Pet');
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 1);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('shime1.png'));

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter imports example-download/shimeji-pet folder and zip using manifest.json name and animation.json', () => {
  const exampleDir = path.join(process.cwd(), 'example-download', 'shimeji-pet');
  const exampleZip = path.join(process.cwd(), 'example-download', 'shimeji-pet.zip');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-example-test-'));

  try {
    const storageDir = path.join(tmpRoot, 'storage');

    assert.equal(readPetNameFromDirectory(exampleDir), 'Pierrot');
    assert.equal(readPetNameFromZip(exampleZip), 'Pierrot');

    const fromFolder = importLocalPetFromDirectory(exampleDir, storageDir);
    assert.equal(fromFolder.config.name, 'Pierrot');
    assert.equal(fromFolder.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromFolder.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromFolder.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('crawl', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
    assert.ok(fromFolder.manifestSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('drag', 'left', 0)?.filePath.endsWith('.webp'));

    const fromZip = importLocalPetFromZip(exampleZip, storageDir);
    assert.equal(fromZip.config.name, 'Pierrot');
    assert.equal(fromZip.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromZip.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromZip.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, fromFolder.config.id);
    deleteCustomPet(storageDir, fromZip.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('shimeji manager supports context menu actions and cloning', () => {
  const manager = new ShimejiManager(48, { width: 400, height: 300 });
  const pet = manager.addPet('mochi-cat');

  assert.equal(manager.triggerPetAction(pet.id, 'walk_left'), true);
  assert.equal(pet.state, 'walk');
  assert.equal(pet.facing, 'left');

  assert.equal(manager.triggerPetAction(pet.id, 'creep_right'), true);
  assert.equal(pet.state, 'crawl');
  assert.equal(pet.facing, 'right');

  assert.equal(manager.triggerPetAction(pet.id, 'jump'), true);
  assert.equal(pet.state, 'jump');

  assert.equal(manager.triggerPetAction(pet.id, 'sit'), true);
  assert.equal(pet.state, 'sit');

  assert.equal(manager.triggerPetAction(pet.id, 'stand'), true);
  assert.equal(pet.state, 'idle');

  const cloned = manager.clonePet(pet.id);
  assert.ok(cloned);
  assert.equal(cloned.character.id, 'mochi-cat');
  assert.equal(manager.getCount(), 2);

  assert.equal(manager.setPetSize(pet.id, 88), true);
  assert.equal(pet.width, 88);
  assert.equal(cloned.width, 48);
});

test('manifest sprite loader resolves 46-sprite Deadpool animations from shimeji.org/u/9br5quvu', () => {
  const deadpoolDir = path.join(process.cwd(), 'media', 'characters', 'deadpool');
  const set = new ManifestSpriteSet(deadpoolDir);
  assert.equal(set.getAllSpriteEntries().size, 46);
  assert.equal(set.getIntrinsicSize(), 128);

  const walkFrame = set.resolveFrame('walk', 'left', 0);
  const crawlFrame = set.resolveFrame('crawl', 'left', 0);
  const climbFrame = set.resolveFrame('climb_wall', 'right', 0);
  const ceilingFrame = set.resolveFrame('climb_ceiling', 'left', 0);
  const jumpFrame = set.resolveFrame('jump', 'left', 0);
  const dragFrame = set.resolveFrame('drag', 'left', 0);

  assert.ok(walkFrame?.filePath.endsWith('.webp'));
  assert.ok(crawlFrame?.filePath.endsWith('.webp'));
  assert.equal(climbFrame?.flipX, true);
  assert.ok(ceilingFrame?.filePath.endsWith('.webp'));
  assert.ok(jumpFrame?.filePath.endsWith('.webp'));
  assert.ok(dragFrame?.filePath.endsWith('.webp'));
});

test('manifest sprite loader resolves Yuri, Nezuko, and Sonic animations', () => {
  const yuriSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'yuri'));
  assert.equal(yuriSet.getAllSpriteEntries().size, 70);
  assert.equal(yuriSet.getIntrinsicSize(), 512);
  assert.ok(yuriSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(yuriSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));

  const nezukoSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'nezuko'));
  assert.equal(nezukoSet.getAllSpriteEntries().size, 70);
  assert.equal(nezukoSet.getIntrinsicSize(), 512);
  assert.ok(nezukoSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
  assert.ok(nezukoSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));

  const sonicSet = new ManifestSpriteSet(path.join(process.cwd(), 'media', 'characters', 'sonic'));
  assert.equal(sonicSet.getAllSpriteEntries().size, 46);
  assert.equal(sonicSet.getIntrinsicSize(), 128);
  assert.ok(sonicSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
  assert.ok(sonicSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
});

function createFakePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(24);
  buf.writeUInt32BE(0x89504e47, 0);
  buf.writeUInt32BE(0x0d0a1a0a, 4);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function buildTestZip(entries: Array<{ name: string; data: Buffer; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const method = entry.deflate ? 8 : 0;
    const payload = entry.deflate ? zlib.deflateRawSync(entry.data) : entry.data;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, payload);
    centralParts.push(central);
    offset += local.length + payload.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

test('localPetImporter imports classic shimeN folder, persists, and deletes', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-test-'));
  try {
    const srcFolder = path.join(tmpRoot, 'my-fox', 'img');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(srcFolder, { recursive: true });
    for (const n of [1, 2, 3, 4, 11, 12, 22]) {
      fs.writeFileSync(path.join(srcFolder, `shime${n}.png`), createFakePng(128, 128));
    }

    const imported = importLocalPetFromDirectory(path.join(tmpRoot, 'my-fox'), storageDir, 'Fox Pet');
    assert.equal(imported.config.name, 'Fox Pet');
    assert.equal(isCustomCharacter(imported.config.id), true);
    assert.equal(getCharacter(imported.config.id).name, 'Fox Pet');
    assert.equal(imported.manifestSet.getIntrinsicSize(), 128);
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 7);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('shime1.png'));
    assert.ok(imported.manifestSet.resolveFrame('climb_wall', 'right', 0)?.flipX);

    const saved = loadSavedCustomPets(storageDir);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].config.id, imported.config.id);

    assert.equal(deleteCustomPet(storageDir, imported.config.id), true);
    assert.equal(isCustomCharacter(imported.config.id), false);
    assert.equal(loadSavedCustomPets(storageDir).length, 0);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter imports compressed .zip archive', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-zip-test-'));
  try {
    const storageDir = path.join(tmpRoot, 'storage');
    const zipPath = path.join(tmpRoot, 'mini-slime.zip');
    const zipBuf = buildTestZip([
      { name: 'mini-slime/shime1.png', data: createFakePng(96, 96), deflate: true },
      { name: 'mini-slime/shime2.png', data: createFakePng(96, 96), deflate: false },
    ]);
    fs.writeFileSync(zipPath, zipBuf);

    const imported = importLocalPetFromZip(zipPath, storageDir);
    assert.equal(imported.config.name, 'mini-slime');
    assert.equal(imported.manifestSet.getIntrinsicSize(), 96);
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 2);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter falls back to sprite scan when manifest.json has no sprites array', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-nonmanifest-'));
  try {
    const srcDir = path.join(tmpRoot, 'ext-pack');
    const imgDir = path.join(srcDir, 'nested', 'frames');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'manifest.json'),
      JSON.stringify({ manifest_version: 3, name: 'Some Extension' })
    );
    fs.writeFileSync(path.join(imgDir, 'shime1.png'), createFakePng(128, 128));

    const imported = importLocalPetFromDirectory(srcDir, storageDir, 'Ext Pet');
    assert.equal(imported.config.name, 'Ext Pet');
    assert.equal(imported.manifestSet.getAllSpriteEntries().size, 1);
    assert.ok(imported.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('shime1.png'));

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('localPetImporter imports example-download/shimeji-pet folder and zip using manifest.json name and animation.json', () => {
  const exampleDir = path.join(process.cwd(), 'example-download', 'shimeji-pet');
  const exampleZip = path.join(process.cwd(), 'example-download', 'shimeji-pet.zip');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-example-test-'));

  try {
    const storageDir = path.join(tmpRoot, 'storage');

    assert.equal(readPetNameFromDirectory(exampleDir), 'Pierrot');
    assert.equal(readPetNameFromZip(exampleZip), 'Pierrot');

    const fromFolder = importLocalPetFromDirectory(exampleDir, storageDir);
    assert.equal(fromFolder.config.name, 'Pierrot');
    assert.equal(fromFolder.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromFolder.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromFolder.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('crawl', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('climb_wall', 'right', 0)?.flipX);
    assert.ok(fromFolder.manifestSet.resolveFrame('sit', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('sleep', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('jump', 'left', 0)?.filePath.endsWith('.webp'));
    assert.ok(fromFolder.manifestSet.resolveFrame('drag', 'left', 0)?.filePath.endsWith('.webp'));

    const fromZip = importLocalPetFromZip(exampleZip, storageDir);
    assert.equal(fromZip.config.name, 'Pierrot');
    assert.equal(fromZip.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromZip.manifestSet.getAllSpriteEntries().size, 230);
    assert.ok(fromZip.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, fromFolder.config.id);
    deleteCustomPet(storageDir, fromZip.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
