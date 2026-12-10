import { defineAttachment, defineResourcePack, type AttachmentDefinition } from '@mofli/core';
import angel_wingsData from './angel-wings.json' with { type: 'json' };
import antennaData from './antenna.json' with { type: 'json' };
import band_aidData from './band-aid.json' with { type: 'json' };
import beanieData from './beanie.json' with { type: 'json' };
import bear_earsData from './bear-ears.json' with { type: 'json' };
import bell_collarData from './bell-collar.json' with { type: 'json' };
import belly_patchData from './belly-patch.json' with { type: 'json' };
import beretData from './beret.json' with { type: 'json' };
import bowData from './bow.json' with { type: 'json' };
import bunny_earsData from './bunny-ears.json' with { type: 'json' };
import calico_coatData from './calico-coat.json' with { type: 'json' };
import capData from './cap.json' with { type: 'json' };
import cape_collarData from './cape-collar.json' with { type: 'json' };
import cat_earsData from './cat-ears.json' with { type: 'json' };
import cheek_blushData from './cheek-blush.json' with { type: 'json' };
import chef_hatData from './chef-hat.json' with { type: 'json' };
import crownData from './crown.json' with { type: 'json' };
import devil_hornsData from './devil-horns.json' with { type: 'json' };
import eye_patchData from './eye-patch.json' with { type: 'json' };
import face_maskData from './face-mask.json' with { type: 'json' };
import floppy_earsData from './floppy-ears.json' with { type: 'json' };
import forehead_crescentData from './forehead-crescent.json' with { type: 'json' };
import forehead_starData from './forehead-star.json' with { type: 'json' };
import fox_earsData from './fox-ears.json' with { type: 'json' };
import haloData from './halo.json' with { type: 'json' };
import hatData from './hat.json' with { type: 'json' };
import headband_bowData from './headband-bow.json' with { type: 'json' };
import headbandData from './headband.json' with { type: 'json' };
import headphonesData from './headphones.json' with { type: 'json' };
import heart_glassesData from './heart-glasses.json' with { type: 'json' };
import leaf_whistleData from './leaf-whistle.json' with { type: 'json' };
import monocleData from './monocle.json' with { type: 'json' };
import music_notesData from './music-notes.json' with { type: 'json' };
import mustacheData from './mustache.json' with { type: 'json' };
import necktieData from './necktie.json' with { type: 'json' };
import ombre_coatData from './ombre-coat.json' with { type: 'json' };
import orbit_heartsData from './orbit-hearts.json' with { type: 'json' };
import orbit_starsData from './orbit-stars.json' with { type: 'json' };
import pacifierData from './pacifier.json' with { type: 'json' };
import panda_faceData from './panda-face.json' with { type: 'json' };
import pearl_necklaceData from './pearl-necklace.json' with { type: 'json' };
import round_glassesData from './round-glasses.json' with { type: 'json' };
import scarfData from './scarf.json' with { type: 'json' };
import sleep_maskData from './sleep-mask.json' with { type: 'json' };
import soft_blushData from './soft-blush.json' with { type: 'json' };
import sproutData from './sprout.json' with { type: 'json' };
import square_glassesData from './square-glasses.json' with { type: 'json' };
import star_glassesData from './star-glasses.json' with { type: 'json' };
import straw_hatData from './straw-hat.json' with { type: 'json' };
import sunglassesData from './sunglasses.json' with { type: 'json' };
import tabby_stripesData from './tabby-stripes.json' with { type: 'json' };
import whiskersData from './whiskers.json' with { type: 'json' };
import witch_hatData from './witch-hat.json' with { type: 'json' };

const catalog = {
  belly_patch: belly_patchData,
  calico_coat: calico_coatData,
  panda_face: panda_faceData,
  tabby_stripes: tabby_stripesData,
  ombre_coat: ombre_coatData,
  hat: hatData,
  beret: beretData,
  crown: crownData,
  halo: haloData,
  sprout: sproutData,
  witch_hat: witch_hatData,
  beanie: beanieData,
  cap: capData,
  chef_hat: chef_hatData,
  straw_hat: straw_hatData,
  headband_bow: headband_bowData,
  antenna: antennaData,
  cat_ears: cat_earsData,
  bunny_ears: bunny_earsData,
  bear_ears: bear_earsData,
  floppy_ears: floppy_earsData,
  fox_ears: fox_earsData,
  devil_horns: devil_hornsData,
  angel_wings: angel_wingsData,
  headphones: headphonesData,
  forehead_star: forehead_starData,
  forehead_crescent: forehead_crescentData,
  sleep_mask: sleep_maskData,
  headband: headbandData,
  square_glasses: square_glassesData,
  round_glasses: round_glassesData,
  sunglasses: sunglassesData,
  monocle: monocleData,
  star_glasses: star_glassesData,
  heart_glasses: heart_glassesData,
  eye_patch: eye_patchData,
  cheek_blush: cheek_blushData,
  soft_blush: soft_blushData,
  band_aid: band_aidData,
  whiskers: whiskersData,
  mustache: mustacheData,
  pacifier: pacifierData,
  leaf_whistle: leaf_whistleData,
  face_mask: face_maskData,
  bow: bowData,
  necktie: necktieData,
  scarf: scarfData,
  bell_collar: bell_collarData,
  cape_collar: cape_collarData,
  pearl_necklace: pearl_necklaceData,
  orbit_stars: orbit_starsData,
  music_notes: music_notesData,
  orbit_hearts: orbit_heartsData,
};

export const definitions = Object.values(catalog);
const loaded = Object.fromEntries(Object.entries(catalog).map(([key, { name, ...definition }]) => [
  key, { name, attachment: defineAttachment(definition as unknown as AttachmentDefinition) },
])) as { [K in keyof typeof catalog]: { name: string; attachment: ReturnType<typeof defineAttachment> } };

export const parts = Object.values(loaded);
const instances = Object.fromEntries(Object.entries(loaded).map(([key, part]) => [key, part.attachment])) as {
  [K in keyof typeof catalog]: ReturnType<typeof defineAttachment>;
};
export const {
  belly_patch,
  calico_coat,
  panda_face,
  tabby_stripes,
  ombre_coat,
  hat,
  beret,
  crown,
  halo,
  sprout,
  witch_hat,
  beanie,
  cap,
  chef_hat,
  straw_hat,
  headband_bow,
  antenna,
  cat_ears,
  bunny_ears,
  bear_ears,
  floppy_ears,
  fox_ears,
  devil_horns,
  angel_wings,
  headphones,
  forehead_star,
  forehead_crescent,
  sleep_mask,
  headband,
  square_glasses,
  round_glasses,
  sunglasses,
  monocle,
  star_glasses,
  heart_glasses,
  eye_patch,
  cheek_blush,
  soft_blush,
  band_aid,
  whiskers,
  mustache,
  pacifier,
  leaf_whistle,
  face_mask,
  bow,
  necktie,
  scarf,
  bell_collar,
  cape_collar,
  pearl_necklace,
  orbit_stars,
  music_notes,
  orbit_hearts,
} = instances;

export const accessoryPack = defineResourcePack({ id: 'mofli.accessories', version: 1, attachments: parts });
export default accessoryPack;
