import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PetEngine, composeAttachments, headMountCapabilities, PetRegistry } from '@mofli/core';
import { bloubRig } from '@mofli/grove/rigs/bloub';
import { doughSkin } from '@mofli/grove/skins/mofli-dough';
import { stoneSkin } from '@mofli/grove/skins/mofli-stone';
import { beanSkin } from '@mofli/grove/skins/mofli-bean';
import { bloubSkin } from '@mofli/grove/skins/bloub';
import { hat, bow, parts as groveParts } from '@mofli/grove/accessories';
import {
  grovePack,
  characterPresets,
  createCharacterPetConfig,
  generateCharacterPetConfig,
  monochromePresets,
  createMonochromePetConfig,
  generateMonochromeAttachments,
  generateMonochromePetConfig,
} from '@mofli/grove';
import { extraParts } from '../apps/studio/accessories.js';

const parts = [hat, bow, ...extraParts.map((p) => p.attachment)];

test('2D accessory catalog exposes fifty-three accessories across nine semantic mounts including stackable surface patterns', () => {
  assert.equal(parts.length, 53);
  assert.equal(groveParts.length, 53);
  assert.ok('body.pattern' in headMountCapabilities);
  assert.ok('head.sides' in headMountCapabilities);
  assert.ok('head.forehead' in headMountCapabilities);
  assert.ok('head.eyes' in headMountCapabilities);
  assert.ok('head.cheeks' in headMountCapabilities);
  assert.ok('head.mouth' in headMountCapabilities);
  assert.ok('character.orbit' in headMountCapabilities);
  assert.equal(parts.filter((a) => a.mount === 'body.pattern').length, 5);
  assert.equal(parts.filter((a) => a.mount === 'head.crown').length, 12);
  assert.equal(parts.filter((a) => a.mount === 'head.sides').length, 8);
  assert.equal(parts.filter((a) => a.mount === 'head.forehead').length, 4);
  assert.equal(parts.filter((a) => a.mount === 'head.eyes').length, 7);
  assert.equal(parts.filter((a) => a.mount === 'head.cheeks').length, 4);
  assert.equal(parts.filter((a) => a.mount === 'head.mouth').length, 4);
  assert.equal(parts.filter((a) => a.mount === 'head.lower.front').length, 6);
  assert.equal(parts.filter((a) => a.mount === 'character.orbit').length, 3);
  assert.equal(parts.filter((a) => a.slot === 'body.surface').length, 7);
  for (const id of ['hat', 'beret', 'crown', 'halo', 'witch-hat', 'beanie', 'cap', 'chef-hat', 'straw-hat', 'headband-bow']) {
    const part = parts.find((a) => a.id === id);
    assert.ok(part?.parameters?.hoverHeight, `${id} exposes hoverHeight`);
    assert.ok(part.parameters.hoverHeight.default >= 0.1, `${id} floats with subtle breathing clearance by default`);
  }
});

test('monochrome accessories resolve strictly to ink/paper and surface patterns resolve to valid face-masked hex colors', () => {
  const hexRe = /^#[0-9a-f]{6}$/i;
  for (const skin of [doughSkin, stoneSkin, beanSkin, bloubSkin]) {
    const allowed = new Set([
      'none',
      skin.colors.body.toLowerCase(),
      (skin.colors.paper ?? '#f9f9f6').toLowerCase(),
    ]);
    for (let state = 0; state < 14; state++) {
      const engine = new PetEngine(bloubRig, skin, { pose: { state } });
      for (const time of [0, 0.75, 2]) {
        for (const part of parts) {
          for (const size of [0.6, 1.4]) {
            const frame = composeAttachments(
              engine.sample(time),
              [{ id: part.id, attachment: part, parameters: part.parameters?.size ? { size } : {} }],
              time,
            );
            assert.ok(!/NaN|Infinity/.test(JSON.stringify(frame)), `${skin.id}/${state}/${part.id}`);
            const ids = frame.shapes.map((s) => s.id);
            assert.equal(new Set(ids).size, ids.length);
            const isPattern = part.slot === 'body.surface';
            for (const s of frame.shapes.filter((sh) => sh.id.startsWith('attachment-'))) {
              if (isPattern) {
                assert.equal(s.mask, 'face-mask', `${part.id} uses face-mask`);
                assert.equal(s.transform, undefined, `${part.id} stays in scene space for face-mask alignment`);
                if (s.attrs.fill !== undefined && s.attrs.fill !== 'none')
                  assert.match(String(s.attrs.fill), hexRe, `${part.id} fill=${s.attrs.fill}`);
              } else {
                if (s.attrs.fill !== undefined)
                  assert.ok(allowed.has(String(s.attrs.fill).toLowerCase()), `${part.id} fill=${s.attrs.fill}`);
                if (s.attrs.stroke !== undefined)
                  assert.ok(allowed.has(String(s.attrs.stroke).toLowerCase()), `${part.id} stroke=${s.attrs.stroke}`);
              }
            }
          }
        }
      }
    }
  }
});

test('nine-part composition stacks coat pattern, forehead crescent, soft blush, and accessories cleanly', () => {
  const registry = new PetRegistry().registerRig(bloubRig);
  parts.forEach((a) => registry.registerAttachment(a));
  const chosen = ['belly-patch', 'cat-ears', 'hat', 'forehead-crescent', 'monocle', 'soft-blush', 'mustache', 'bow', 'orbit-stars'];
  const config = registry.export(
    new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } }),
    chosen.map((id) => ({ id, type: id, version: 1 })),
  );
  const pet = registry.create(JSON.parse(JSON.stringify(config)));
  assert.equal(pet.exportConfig().attachments.length, 9);
  const sample = pet.sample(1, true);
  assert.ok(sample.shapes.some((s) => s.id.startsWith('attachment-belly-patch-') && s.mask === 'face-mask'));
  assert.ok(sample.shapes.some((s) => s.id.startsWith('attachment-forehead-crescent-') && s.mask === 'face-mask'));
  assert.ok(sample.shapes.some((s) => s.id.startsWith('attachment-soft-blush-') && s.mask === 'face-mask'));
  assert.throws(
    () =>
      registry.resolve({
        ...config,
        attachments: [...config.attachments, { id: 'other-coat', type: 'panda-face', version: 1 }],
      }),
    /occupied/,
  );
  assert.throws(
    () =>
      registry.resolve({
        ...config,
        attachments: [...config.attachments, { id: 'other-ears', type: 'bunny-ears', version: 1 }],
      }),
    /occupied/,
  );
  assert.throws(
    () =>
      registry.resolve({
        ...config,
        attachments: [...config.attachments, { id: 'other', type: 'square-glasses', version: 1 }],
      }),
    /occupied/,
  );
});

test('eye mount tracks exact eye positions and side mounts track bodyWidth/bodyHeight changes', () => {
  const glasses = parts.find((p) => p.id === 'square-glasses');
  const sampleBridge = (eyeSpacing) => {
    const engine = new PetEngine(bloubRig, doughSkin, {
      rigConfig: { eyeSpacing },
      pose: { state: 0, expression: 0 },
    });
    const frame = engine.sample(1, true);
    const composed = composeAttachments(frame, [{ id: 'g', attachment: glasses }], 1);
    return composed.shapes.find((s) => s.id === 'attachment-g-bridge').attrs.d;
  };
  assert.notEqual(sampleBridge(15), sampleBridge(28));
  for (const skin of [doughSkin, stoneSkin, bloubSkin]) {
    const frame = new PetEngine(bloubRig, skin, { pose: { state: 0 } }).sample(1, true);
    const mask = frame.resources.find((r) => r.id === 'face-mask');
    const eyes = mask.shapes.filter((s) => s.id.startsWith('eye-'));
    const left = frame.mounts['head.eyes'].members.left.volume.origin;
    const right = frame.mounts['head.eyes'].members.right.volume.origin;
    assert.ok(Math.hypot(left.x - eyes[0].transform[4], left.y - eyes[0].transform[5]) < 0.05);
    assert.ok(Math.hypot(right.x - eyes[1].transform[4], right.y - eyes[1].transform[5]) < 0.05);
  }
  const narrow = new PetEngine(bloubRig, doughSkin, { rigConfig: { bodyWidth: 0.8 }, pose: { state: 0 } }).sample(1, true);
  const wide = new PetEngine(bloubRig, doughSkin, { rigConfig: { bodyWidth: 1.25 }, pose: { state: 0 } }).sample(1, true);
  assert.ok(wide.mounts['head.sides'].members.right.volume.origin.x > narrow.mounts['head.sides'].members.right.volume.origin.x + 8);
  const short = new PetEngine(bloubRig, doughSkin, { rigConfig: { bodyHeight: 0.8 }, pose: { state: 0 } }).sample(1, true);
  const tall = new PetEngine(bloubRig, doughSkin, { rigConfig: { bodyHeight: 1.25 }, pose: { state: 0 } }).sample(1, true);
  assert.ok(tall.mounts['head.crown'].volume.origin.y < short.mounts['head.crown'].volume.origin.y - 20);
});

test('group members and curved surface samples follow the head basis', () => {
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0 } });
  const a = engine.sample(1, true).mounts;
  engine.setRigConfig({ ...engine.getRigConfig(), faceYaw: 18 }, 1);
  const b = engine.sample(2, true).mounts;
  assert.notDeepEqual(a['head.sides'].members.left.matrix, b['head.sides'].members.left.matrix);
  assert.notDeepEqual(a['head.cheeks'].members.right.matrix, b['head.cheeks'].members.right.matrix);
  assert.notDeepEqual(a['head.eyes'].members.right.matrix, b['head.eyes'].members.right.matrix);
  const probe = {
    id: 'probe',
    mount: 'head.cheeks',
    slot: 'head.overlay',
    volume: true,
    sample(ctx) {
      assert.notDeepEqual(ctx.surface([0.12, 0.05], 'left'), ctx.project([0.12, 0.05, 0], 'left'));
      assert.throws(() => ctx.project([0, 0, 0], 'missing'), /Unknown mount member/);
      return [];
    },
  };
  composeAttachments(engine.sample(2), [{ id: 'probe', attachment: probe }]);
});

test('animated monochrome pieces move deterministically while anchoring their pivots', () => {
  const engine = new PetEngine(bloubRig, doughSkin, { pose: { state: 0, expression: -1 } });
  const frame = engine.sample(1, true);
  for (const id of [
    'halo',
    'sprout',
    'headband-bow',
    'antenna',
    'bunny-ears',
    'floppy-ears',
    'angel-wings',
    'monocle',
    'pacifier',
    'leaf-whistle',
    'necktie',
    'scarf',
    'bell-collar',
    'orbit-stars',
    'music-notes',
    'orbit-hearts',
  ]) {
    const part = parts.find((p) => p.id === id);
    const sample = (time) =>
      composeAttachments(frame, [{ id, attachment: part }], time).shapes.filter((s) =>
        s.id.startsWith('attachment-'),
      );
    assert.notDeepEqual(sample(0.25), sample(1), `${id} moves without moving the host`);
    assert.deepEqual(sample(1), sample(1), `${id} animation is deterministic`);
  }
  const monocle = parts.find((p) => p.id === 'monocle');
  const chainStart = (t) =>
    composeAttachments(frame, [{ id: 'm', attachment: monocle }], t)
      .shapes.find((s) => s.id === 'attachment-m-chain')
      .attrs.d.split(' L')[0];
  assert.equal(chainStart(0), chainStart(1.2), 'monocle chain stays locked to rim clasp pivot');
});

test('character presets and seeded randomizer include curated colors and materials and produce valid distinct PetConfigs', () => {
  const registry = new PetRegistry().registerPacks(grovePack);
  assert.equal(monochromePresets, characterPresets);
  assert.ok(characterPresets.length >= 8);
  const presetColors = new Set();
  const presetMaterials = new Set();
  for (const preset of characterPresets) {
    assert.match(preset.colors?.body ?? '', /^#[0-9a-f]{6}$/i, `${preset.id} defines a valid body color`);
    assert.ok(preset.variants?.material, `${preset.id} defines a surface material`);
    const config = createCharacterPetConfig(preset);
    assert.equal(config.skin.colors.body, preset.colors.body);
    assert.equal(config.skin.variants?.material, preset.variants.material);
    assert.deepEqual(config.pose, { state: 0, expression: -1 });
    presetColors.add(config.skin.colors.body);
    presetMaterials.add(config.skin.variants.material);
    const pet = registry.create(config);
    assert.ok(pet.sample(1).shapes.length > 0);
  }
  assert.ok(presetColors.size >= 6, 'presets cover diverse curated body colors');
  assert.ok(presetMaterials.size >= 5, 'presets cover diverse surface materials');
  assert.deepEqual(createMonochromePetConfig(characterPresets[0]), createCharacterPetConfig(characterPresets[0]));
  const a = generateMonochromeAttachments({ seed: 42 });
  const b = generateMonochromeAttachments({ seed: 42 });
  assert.deepEqual(a, b);
  assert.ok(a.length >= 1);
  const c = generateMonochromeAttachments({
    seed: 42,
    excludeSignature: a.map((x) => x.type).join(','),
  });
  assert.notEqual(c.map((x) => x.type).join(','), a.map((x) => x.type).join(','));
  const randColors = new Set();
  const randMaterials = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const generated = generateCharacterPetConfig({ seed });
    assert.deepEqual(generated.pose, { state: 0, expression: -1 });
    assert.match(generated.skin.colors.body ?? '', /^#[0-9a-f]{6}$/i);
    assert.ok(generated.skin.variants?.material);
    randColors.add(generated.skin.colors.body);
    randMaterials.add(generated.skin.variants.material);
    assert.ok(registry.create(generated).sample(1).shapes.length > 0);
  }
  assert.ok(randColors.size >= 3, 'randomizer explores curated body colors');
  assert.ok(randMaterials.size >= 3, 'randomizer explores curated materials');
  assert.deepEqual(generateMonochromePetConfig({ seed: 7 }), generateCharacterPetConfig({ seed: 7 }));
});

test('paired ears have separate tangent planes with different foreshortening on a turn', () => {
  const engine = new PetEngine(bloubRig, doughSkin, { rigConfig: { faceYaw: 18 }, pose: { state: 0, expression: -1 } });
  const { left, right } = engine.sample(1, true).mounts['head.sides'].members;
  assert.notDeepEqual(left.volume.right, right.volume.right);
  assert.ok(Math.abs(Math.hypot(...left.matrix.slice(0, 2)) - Math.hypot(...right.matrix.slice(0, 2))) > 1);
});
