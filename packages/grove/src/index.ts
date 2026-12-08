import {defineResourcePack} from '@mofli/core';
import {bloubRig} from './rigs/bloub/index.js';
import {bloubSkin} from './skins/bloub/index.js';
import {doughSkin} from './skins/mofli-dough/index.js';
import {beanSkin} from './skins/mofli-bean/index.js';
import {stoneSkin} from './skins/mofli-stone/index.js';
import {parts} from './accessories/index.js';
export {bloubRig,defineBloubSkin} from './rigs/bloub/index.js';
export {bloubSkin,doughSkin,beanSkin,stoneSkin,parts};
export const grovePack=defineResourcePack({id:'mofli.grove',version:1,rigs:[bloubRig],skins:[doughSkin,beanSkin,stoneSkin,bloubSkin],attachments:parts});
export default grovePack;

export { companionActions, companionMotion, type CompanionActionId } from "./rigs/companion-actions.js";
export { monochromePresets, createMonochromePetConfig, generateMonochromeAttachments, generateMonochromePetConfig, type MonochromePreset } from "./presets.js";
