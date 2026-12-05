import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { guarded } from '@/app/routeChunks';
import { PageSettingsModal } from '@/features/settings/PageSettingsModal';
import { MiningTaxSettingsForm } from '@/features/settings/MiningTaxSettingsForm';
import type { PayeeRecord } from '@/db';
import type { BookCorporation, PayeeOwed } from '@/features/miningTax/PayeeManagerDialog';
import type { PayeeRunningAccount } from '@/engine/miningTax/payeeRunningAccount';
import type { NamedCorporation } from '@/engine/miningTax/payeeCorporation';
import type { TrackedCharacter } from '@/features/miningTax/snapshot';
import { TypeOverridesDialog } from '@/features/miningTax/TypeOverridesDialog';

const PayeeManagerDialog = lazy(() =>
  guarded(() => import('@/features/miningTax/PayeeManagerDialog')).then((m) => ({
    default: m.PayeeManagerDialog,
  }))
);

const NO_PAYEES_BY_CHARACTER: ReadonlyMap<number, PayeeRecord[]> = new Map();

interface TaxPageDialogsProps {
  oreTagsOpen: boolean;
  onCloseOreTags: () => void;
  settingsOpen: boolean;
  onCloseSettings: () => void;
  onAutoContinueChange: (next: boolean) => void;
  payeeManagerCharacterId: number | null;
  onClosePayeeManager: () => void;
  characters: TrackedCharacter[];
  payeesByCharacter: ReadonlyMap<number, PayeeRecord[]> | undefined;
  owedByPayee: ReadonlyMap<string, PayeeOwed>;
  entriesByPayee: ReadonlyMap<string, number>;
  paymentsByPayee: ReadonlyMap<string, number>;
  systemsByPayee: ReadonlyMap<string, ReadonlySet<number>>;
  systemNames: ReadonlyMap<number, string>;
  bookCorporations: readonly BookCorporation[];
  accountOf?: (payeeId: string) => PayeeRunningAccount | undefined;
  onOpenLedger?: (payeeId: string) => void;
  isArchived?: (payeeId: string) => boolean;
  bookOwnerOf?: (payeeId: string) => NamedCorporation | undefined;
  refresh: () => void;
}

export function TaxPageDialogs({
  oreTagsOpen,
  onCloseOreTags,
  settingsOpen,
  onCloseSettings,
  onAutoContinueChange,
  payeeManagerCharacterId,
  onClosePayeeManager,
  characters,
  payeesByCharacter,
  owedByPayee,
  entriesByPayee,
  paymentsByPayee,
  systemsByPayee,
  systemNames,
  bookCorporations,
  accountOf,
  onOpenLedger,
  isArchived,
  bookOwnerOf,
  refresh,
}: TaxPageDialogsProps) {
  const { t } = useTranslation();
  return (
    <>
      {oreTagsOpen && (
        <TypeOverridesDialog open={oreTagsOpen} onClose={onCloseOreTags} onChanged={refresh} />
      )}

      <PageSettingsModal
        open={settingsOpen}
        onClose={onCloseSettings}
        pageName={t('miningTax.title')}
        section="miningTax"
      >
        <MiningTaxSettingsForm onAutoContinueChange={onAutoContinueChange} />
      </PageSettingsModal>

      {payeeManagerCharacterId !== null && (
        <Suspense fallback={null}>
          <PayeeManagerDialog
            open={payeeManagerCharacterId !== null}
            onClose={onClosePayeeManager}
            characters={characters}
            payeesByCharacter={payeesByCharacter ?? NO_PAYEES_BY_CHARACTER}
            initialCharacterId={payeeManagerCharacterId}
            onChanged={refresh}
            owedByPayee={owedByPayee}
            entriesByPayee={entriesByPayee}
            paymentsByPayee={paymentsByPayee}
            systemsByPayee={systemsByPayee}
            systemNames={systemNames}
            bookCorporations={bookCorporations}
            {...(accountOf ? { accountOf } : {})}
            {...(onOpenLedger ? { onOpenLedger } : {})}
            {...(isArchived ? { isArchived } : {})}
            {...(bookOwnerOf ? { bookOwnerOf } : {})}
          />
        </Suspense>
      )}
    </>
  );
}
