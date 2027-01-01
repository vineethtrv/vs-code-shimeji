import assert from 'node:assert/strict';
import * as path from 'node:path';
import test from 'node:test';
import { ManifestSpriteSet } from '../src/characters/manifestLoader.ts';
import { getAllCharacters, getCharacter } from '../src/characters/registry.ts';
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
