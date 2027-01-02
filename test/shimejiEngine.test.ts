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
  assert.ok(chars.length >= 3, 'Expected at least 3 built-in characters');

  const cat = getCharacter('mochi-cat');
  const bunny = getCharacter('code-bunny');
  const ghost = getCharacter('chibi-ghost');

  assert.notEqual(cat.behavior.walkSpeed, bunny.behavior.walkSpeed);
  assert.ok(ghost.behavior.gravity < bunny.behavior.gravity, 'Ghost should have lower gravity');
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

test('localPetImporter imports sequence manifest.json + animation.json folder and zip using manifest name', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-seq-test-'));
  try {
    const packDir = path.join(tmpRoot, 'shimeji-pet');
    const spritesDir = path.join(packDir, 'sprites');
    const storageDir = path.join(tmpRoot, 'storage');
    fs.mkdirSync(spritesDir, { recursive: true });

    const manifestObj = {
      schemaVersion: 1,
      name: 'Pierrot',
      description: 'Sequence pack',
      animationSchema: { path: 'animation.json' },
      sprites: { type: 'SEQUENCE', basePath: 'sprites/', filePattern: '%04d.png', spriteCount: 2, size: [512, 512] },
    };
    const animObj = {
      animations: [
        { key: 'stand', loop: 'ONESHOT', frames: [{ sprite: 0, durationTicks: 10 }] },
        { key: 'walk_left', loop: 'LOOP', frames: [{ sprite: 0, durationTicks: 4 }, { sprite: 1, durationTicks: 4 }] },
        { key: 'walk_right', loop: 'LOOP', frames: [{ sprite: 0, durationTicks: 4 }, { sprite: 1, durationTicks: 4 }] },
      ],
    };

    const manifestBuf = Buffer.from(JSON.stringify(manifestObj));
    const animBuf = Buffer.from(JSON.stringify(animObj));
    const png0 = createFakePng(512, 512);
    const png1 = createFakePng(512, 512);

    fs.writeFileSync(path.join(packDir, 'manifest.json'), manifestBuf);
    fs.writeFileSync(path.join(packDir, 'animation.json'), animBuf);
    fs.writeFileSync(path.join(spritesDir, '0000.png'), png0);
    fs.writeFileSync(path.join(spritesDir, '0001.png'), png1);

    const zipPath = path.join(tmpRoot, 'shimeji-pet.zip');
    fs.writeFileSync(zipPath, buildTestZip([
      { name: 'shimeji-pet/manifest.json', data: manifestBuf, deflate: true },
      { name: 'shimeji-pet/animation.json', data: animBuf, deflate: true },
      { name: 'shimeji-pet/sprites/0000.png', data: png0, deflate: false },
      { name: 'shimeji-pet/sprites/0001.png', data: png1, deflate: false },
    ]));

    assert.equal(readPetNameFromDirectory(packDir), 'Pierrot');
    assert.equal(readPetNameFromZip(zipPath), 'Pierrot');

    const fromFolder = importLocalPetFromDirectory(packDir, storageDir);
    assert.equal(fromFolder.config.name, 'Pierrot');
    assert.equal(fromFolder.manifestSet.getIntrinsicSize(), 512);
    assert.equal(fromFolder.manifestSet.getAllSpriteEntries().size, 2);
    assert.ok(fromFolder.manifestSet.resolveFrame('walk', 'left', 0)?.filePath.endsWith('0000.png'));

    const fromZip = importLocalPetFromZip(zipPath, storageDir);
    assert.equal(fromZip.config.name, 'Pierrot');
    assert.equal(fromZip.manifestSet.getAllSpriteEntries().size, 2);
    assert.ok(fromZip.manifestSet.resolveFrame('walk', 'right', 0)?.flipX);

    deleteCustomPet(storageDir, fromFolder.config.id);
    deleteCustomPet(storageDir, fromZip.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('shimeji manager exports and restores active pets with individual sizes', () => {
  const manager1 = new ShimejiManager(64, { width: 500, height: 400 });
  const cat = manager1.addPet('mochi-cat', 48);
  const ghost = manager1.addPet('chibi-ghost', 96);
  manager1.setPetSize(cat.id, 52);
  assert.equal(ghost.width, 96);

  const saved = manager1.getSavedStates();
  assert.deepEqual(saved, [
    { characterId: 'mochi-cat', size: 52 },
    { characterId: 'chibi-ghost', size: 96 },
  ]);

  const manager2 = new ShimejiManager(64, { width: 500, height: 400 });
  for (const item of saved) {
    manager2.addPet(item.characterId, item.size);
  }
  assert.deepEqual(manager2.getSavedStates(), saved);
  assert.equal(manager2.removePetByIndex(0), true);
  assert.deepEqual(manager2.getSavedStates(), [{ characterId: 'chibi-ghost', size: 96 }]);
});

test('localPetImporter ignores 16x16 icon.png so shimeN sprites keep 128x128 intrinsic size', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shimeji-icon-skip-'));
  try {
    const storageDir = path.join(tmpRoot, 'storage');
    const zipPath = path.join(tmpRoot, 'Spider.zip');
    fs.writeFileSync(
      zipPath,
      buildTestZip([
        { name: 'Shimeji_Spiderman/img/icon.png', data: createFakePng(16, 16), deflate: true },
        { name: 'Shimeji_Spiderman/img/shime1.png', data: createFakePng(128, 128), deflate: true },
        { name: 'Shimeji_Spiderman/img/shime2.png', data: createFakePng(128, 128), deflate: true },
      ])
    );

    const imported = importLocalPetFromZip(zipPath, storageDir);
    assert.equal(imported.manifestSet.getIntrinsicSize(), 128);
    const frame = imported.manifestSet.resolveFrame('walk', 'left', 0);
    assert.equal(frame?.key, 'shime1');
    assert.equal(frame?.width, 128);
    assert.equal(frame?.height, 128);

    deleteCustomPet(storageDir, imported.config.id);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
