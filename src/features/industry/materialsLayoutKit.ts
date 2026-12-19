import type { ReactNode } from 'react';
import type { MakeMethod, MakeOrBuy } from '@/engine/industry/makeOrBuy';
import type { MaterialsGraph } from './materialsGraph';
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
  chosen: (typeID: number) => boolean;
}

export interface MaterialsLayoutKit extends MaterialsLayoutData {
  nameFor: (typeID: number) => string;
  rowFor: (typeID: number) => MaterialTableRow | undefined;
  advice: (typeID: number) => MakeOrBuy | undefined;
  canToggle: (typeID: number) => boolean;
  locked: (typeID: number) => boolean;
  toggle: (row: MaterialTableRow) => void;
  haveCell: (row: MaterialTableRow) => ReactNode;
  priceCell: (row: MaterialTableRow) => ReactNode;
  action: (row: MaterialTableRow) => ReactNode;
  showRecipe?: (typeID: number) => void;
}
