import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuGroup, MenuItem, RowActionsMenu } from '@/components/ui';
import { PlaceRowMenuItems } from '@/features/assets/PlaceRowMenuItems';
import { OpenInEveMenuItem } from '@/features/openInEve/OpenInEveMenuItem';
import type { Translate } from '@/lib/translate';
import type { AcquisitionRow } from './blueprintAcquisitionRows';

interface AcquisitionRowMenuProps {
  row: AcquisitionRow;
  placeName: string | null;
  systemId: number | null;
  onViewContract: (contractId: number) => void;
  onPlanInvention?: (row: AcquisitionRow) => void;
  onCloseAutoFocus: (event: Event) => void;
  children: ReactElement;
}

const PLACE_ACTIONS = ['setWaypoint', 'addWaypoint', 'openInEve'] as const;

function placeItems(placeId: number, placeName: string, t: Translate) {
  return (
    <PlaceRowMenuItems actions={PLACE_ACTIONS} placeId={placeId} placeName={placeName} t={t} />
  );
}

function menuItems(
  row: AcquisitionRow,
  placeName: string,
  systemId: number | null,
  onViewContract: (contractId: number) => void,
  onPlanInvention: ((row: AcquisitionRow) => void) | undefined,
  t: Translate
): ReactElement | null {
  const source = row.row;
  switch (source.kind) {
    case 'invent':
      return onPlanInvention ? (
        <MenuGroup id="primary">
          <MenuItem onSelect={() => onPlanInvention(row)}>
            {t('industry.inventionLinks.planIt')}
          </MenuItem>
        </MenuGroup>
      ) : null;
    case 'contract':
      return (
        <>
          {row.pickable && (
            <MenuGroup id="primary">
              <MenuItem aria-haspopup="dialog" onSelect={() => onViewContract(source.contractId)}>
                {t('industry.bpAcqViewContract')}
              </MenuItem>
            </MenuGroup>
          )}
          <MenuGroup id="game">
            {placeItems(source.locationId, placeName, t)}
            <OpenInEveMenuItem kind="contract" id={source.contractId} specific />
          </MenuGroup>
        </>
      );
    case 'market':
      return <MenuGroup id="game">{placeItems(source.locationId, placeName, t)}</MenuGroup>;
    case 'community':
      return systemId === null ? null : (
        <MenuGroup id="game">{placeItems(systemId, placeName, t)}</MenuGroup>
      );
    default:
      return null;
  }
}

export function AcquisitionRowMenu({
  row,
  placeName,
  systemId,
  onViewContract,
  onPlanInvention,
  onCloseAutoFocus,
  children,
}: AcquisitionRowMenuProps) {
  const { t } = useTranslation();
  const name = placeName ?? t(`industry.bpAcqSource.${row.source}`);
  const items = menuItems(row, name, systemId, onViewContract, onPlanInvention, t);
  if (items === null) return children;
  return (
    <RowActionsMenu
      name={name}
      items={items}
      onCloseAutoFocus={onCloseAutoFocus}
      linksKeepBrowserMenu
    >
      {children}
    </RowActionsMenu>
  );
}
