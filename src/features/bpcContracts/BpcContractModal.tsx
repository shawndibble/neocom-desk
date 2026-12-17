import { formatCount } from '@/lib/formatCount';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CONTRACT_ISK_CENTS_BELOW, formatIskAuto } from '@/lib/isk';
import { PublicContractDetailModal } from '@/features/contracts/PublicContractDetailModal';
import { bpcPerRunCheck } from '@/engine/contracts/bpcPerRunCheck';
import { effectivePrice, iskPerRun, type BpcContractRow } from '@/engine/contracts/bpcSearch';

export interface BpcContractModalProps {
  row: BpcContractRow;
  comparables?: readonly BpcContractRow[];
  characterId: number | null;
  blueprintName: string;
  regionName: string;
  onClose: () => void;
}

export function BpcContractModal({
  row,
  comparables = [],
  characterId,
  blueprintName,
  regionName,
  onClose,
}: BpcContractModalProps) {
  const { t } = useTranslation();

  const priceLabel = row.requestedPlex
    ? row.price > 0
      ? t('bpcContracts.iskPlusPlexPrice', {
          isk: formatIskAuto(row.price, CONTRACT_ISK_CENTS_BELOW),
          plex: formatCount(row.requestedPlex),
        })
      : t('bpcContracts.plexPrice', { plex: formatCount(row.requestedPlex) })
    : row.isAuction
      ? row.buyout !== undefined
        ? t('bpcContracts.buyout', { price: formatIskAuto(row.buyout, CONTRACT_ISK_CENTS_BELOW) })
        : t('bpcContracts.startingBid', {
            price: formatIskAuto(row.price, CONTRACT_ISK_CENTS_BELOW),
          })
      : formatIskAuto(row.price, CONTRACT_ISK_CENTS_BELOW);

  const check = useMemo(() => bpcPerRunCheck(row, comparables), [row, comparables]);
  const perRun = iskPerRun(effectivePrice(row), row.runs, row.quantity, row.isMultiType);
  const searchedTypeIds = useMemo(() => new Set([row.typeId]), [row.typeId]);

  return (
    <PublicContractDetailModal
      title={blueprintName}
      characterId={characterId}
      contractId={row.contractId}
      locationId={row.locationId}
      regionName={regionName}
      dateExpired={row.dateExpired}
      statChips={[
        { label: t('bpcContracts.priceLabel'), value: priceLabel },
        ...(perRun === null
          ? []
          : [
              {
                label: t('bpcContracts.perRunLabel'),
                value: formatIskAuto(perRun, CONTRACT_ISK_CENTS_BELOW),
              },
            ]),
        { label: t('bpcContracts.meTeLabel'), value: `${row.me} / ${row.te}` },
        { label: t('bpcContracts.runsLabel'), value: String(row.runs) },
        { label: t('bpcContracts.qtyLabel'), value: String(row.quantity) },
      ]}
      bpcCheck={check}
      searchedTypeIds={searchedTypeIds}
      onClose={onClose}
    />
  );
}
