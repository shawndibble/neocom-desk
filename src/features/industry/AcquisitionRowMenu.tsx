import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuItem, RowActionsMenu } from '@/components/ui';
import { OpenInEveMenuItem } from '@/features/openInEve/OpenInEveMenuItem';
import { SetWaypointMenuItem } from '@/features/travel/SetWaypointMenuItem';
import type { AcquisitionRow } from './blueprintAcquisitionRows';

interface AcquisitionRowMenuProps {
  row: AcquisitionRow;
  placeName: string | null;
  systemId: number | null;
  onViewContract: (contractId: number) => void;
  onAskToCopy: (row: AcquisitionRow) => void;
  children: ReactElement;
}

function waypointItems(locationId: number, placeName: string) {
  return (
    <>
      <SetWaypointMenuItem locationId={locationId} placeName={placeName} />
      <SetWaypointMenuItem locationId={locationId} placeName={placeName} mode="add" />
    </>
  );
}

export function AcquisitionRowMenu({
  row,
  placeName,
  systemId,
  onViewContract,
  onAskToCopy,
  children,
}: AcquisitionRowMenuProps) {
  const { t } = useTranslation();
  const name = placeName ?? t('market.unknownStructure');
  const source = row.row;
  let items: ReactElement | null = null;
  if (source.kind === 'contract') {
    items = (
      <>
        <MenuItem onSelect={() => onViewContract(source.contractId)}>
          {t('industry.bpAcqViewContract')}
        </MenuItem>
        <OpenInEveMenuItem kind="contract" id={source.contractId} />
        <SetWaypointMenuItem locationId={source.locationId} placeName={name} />
      </>
    );
  } else if (source.kind === 'market') {
    items = waypointItems(source.locationId, name);
  } else if (source.kind === 'community') {
    const ask = source.askable ? (
      <MenuItem onSelect={() => onAskToCopy(row)}>
        {t('industry.bpAcqAskToCopy', { name: source.memberName })}
      </MenuItem>
    ) : null;
    const travel = systemId === null ? null : waypointItems(systemId, name);
    if (ask || travel)
      items = (
        <>
          {ask}
          {travel}
        </>
      );
  }
  if (items === null) return children;
  return (
    <RowActionsMenu name={name} items={items} linksKeepBrowserMenu>
      {children}
    </RowActionsMenu>
  );
}
