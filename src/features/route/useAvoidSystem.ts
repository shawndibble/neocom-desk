import { addAvoidedSystem, removeAvoidedSystem, useAvoidedSystems } from './avoidedSystems';
import { useAvoidedSystemsEnabled } from './routeRules';

export function useAvoidSystem(systemId: number): { isAvoided: boolean; toggle: () => void } {
  const avoided = useAvoidedSystems((s) => s.value);
  const setAvoided = useAvoidedSystems((s) => s.setValue);
  const avoidOn = useAvoidedSystemsEnabled((s) => s.value);
  const setAvoidOn = useAvoidedSystemsEnabled((s) => s.setValue);
  const isAvoided = avoidOn && avoided.includes(systemId);
  const toggle = () => {
    if (isAvoided) {
      void setAvoided(removeAvoidedSystem(avoided, systemId));
      return;
    }
    void setAvoided(addAvoidedSystem(avoided, systemId));
    if (!avoidOn) void setAvoidOn(true);
  };
  return { isAvoided, toggle };
}
