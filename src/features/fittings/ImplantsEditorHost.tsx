import type { ImplantBasis } from '@/engine/fittings/implantBasis';
import type { Fitting, FittingImplantSet, PilotProfile } from '@/engine/fittings/types';
import { ImplantSetPicker } from './ImplantSetPicker';
import { useJumpCloneChoices } from './jumpCloneImplantChoices';
import { useImplantsModalUrl } from './useImplantsModalUrl';

interface ImplantsEditorHostProps {
  basis: ImplantBasis;
  canUseCloneBasis: boolean;
  implantSet: FittingImplantSet | undefined;
  onImplantSetChange: (implantSet: FittingImplantSet | undefined) => void;
  fitting?: Fitting;
  profile?: PilotProfile | null;
  characterId?: number | null;
  characterName?: string | undefined;
}

export function ImplantsEditorHost({
  basis,
  canUseCloneBasis,
  implantSet,
  onImplantSetChange,
  fitting,
  profile,
  characterId = null,
  characterName,
}: ImplantsEditorHostProps) {
  const { open, closeModal } = useImplantsModalUrl('implants');
  const cloneChoices = useJumpCloneChoices(open ? characterId : null);
  return (
    <ImplantSetPicker
      open={open}
      onClose={closeModal}
      implantSet={implantSet}
      onChange={onImplantSetChange}
      cloneChoices={cloneChoices}
      {...(characterName ? { cloneOwner: characterName } : {})}
      {...(canUseCloneBasis ? { onUseClone: () => onImplantSetChange(undefined) } : {})}
      {...(fitting && profile ? { finder: { fitting, profile, basis } } : {})}
    />
  );
}
