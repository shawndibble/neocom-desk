import type { Builder } from './builderKit';
import type { LazyKind } from './kindShapes';
import { ACCOUNT_BUILDERS } from './accountModels';
import { comingUp, sp, training } from './characterBuilders';
import { corpFleetOps, corpFleetRoles, fleetOps } from './fleetModels';
import { KIND_BUILDERS } from './kindModels';
import { trainingAcross } from './trainingAcross';
import { WORLD_BUILDERS } from './worldModels';

export const OVERVIEW_BUILDERS: Readonly<Record<LazyKind, Builder>> = {
  fleetOps,
  corpFleetOps,
  corpFleetRoles,
  ...ACCOUNT_BUILDERS,
  training: (feeds, ctx) => (ctx.scopeAll ? trainingAcross(feeds, ctx) : training(feeds, ctx)),
  sp,
  comingUp: (feeds, ctx) =>
    comingUp(ctx.scopeAll ? { ...feeds, calendar: feeds.calendarAll } : feeds, ctx),
  ...WORLD_BUILDERS,
  ...KIND_BUILDERS,
};
