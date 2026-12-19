import type { ReactNode } from 'react';
import type { MakeMethod, MakeOrBuy } from '@/engine/industry/makeOrBuy';
import type { MaterialsGraph } from './materialsGraph';
import type { SkillGateMarkerProps } from './SkillGateMarker';
import type { EditId } from './useEditedCell';
import type { MaterialTableRow } from './subBuildPlan';

export interface MaterialsRoot {
  typeID: number;
  name: string;
  runs: number;
  seconds: number;
  total: number;
  method: MakeMethod;
}

export interface MaterialsLayoutData {
  graph: MaterialsGraph;
  root: MaterialsRoot;
  methodFor: (typeID: number) => MakeMethod | undefined;
}

export type KitSkillGate = Pick<
  SkillGateMarkerProps,
  'verdict' | 'nameForSkill' | 'nameForCharacter'
>;

export interface MaterialsLayoutKit extends MaterialsLayoutData {
  nameFor: (typeID: number) => string;
  rowFor: (typeID: number) => MaterialTableRow | undefined;
  advice: (typeID: number) => MakeOrBuy | undefined;
  skillGate: (typeID: number) => KitSkillGate | undefined;
  canToggle: (typeID: number) => boolean;
  swap: (typeID: number, built: boolean, onSwap?: () => void) => ReactNode;
  haveCell: (row: MaterialTableRow, instance?: EditId) => ReactNode;
  priceCell: (row: MaterialTableRow, instance?: EditId) => ReactNode;
  action: (row: MaterialTableRow) => ReactNode;
}
