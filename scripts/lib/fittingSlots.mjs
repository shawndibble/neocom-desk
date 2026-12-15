import { DRONE_CATEGORY_ID } from './bakeConstants.mjs';

const SLOT_BY_EFFECT_ID = {
  11: 'low',
  12: 'high',
  13: 'medium',
  2663: 'rig',
  3772: 'subsystem',
};

export function bakeFittingSlots(typeMap, typeDogma, groupCategories) {
  const slots = {};
  for (const { _key, dogmaEffects = [] } of typeDogma) {
    if (!typeMap[_key]) continue;
    const effect = dogmaEffects.find(({ effectID }) => SLOT_BY_EFFECT_ID[effectID]);
    if (effect) slots[_key] = SLOT_BY_EFFECT_ID[effect.effectID];
  }
  for (const [typeId, { groupID }] of Object.entries(typeMap)) {
    if (groupCategories[groupID] === DRONE_CATEGORY_ID) slots[typeId] = 'drone';
  }
  return slots;
}
