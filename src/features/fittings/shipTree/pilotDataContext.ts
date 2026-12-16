import { createContext, useContext } from 'react';

export const PilotDataContext = createContext(true);

export function useHasPilotData(): boolean {
  return useContext(PilotDataContext);
}
