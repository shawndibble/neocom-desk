import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Eyebrow,
  Field,
  FieldError,
  Fields,
  FilterChip,
  NativeSelect,
  TextInput,
} from '@/components/ui';
import {
  BUYBACK_GROUP_KEYS,
  parseRate,
  type BuybackHubId,
  type RateBasis,
} from '@/engine/communities/buyback';
import type { AppraisalCatalogue } from '@/engine/market/appraisalMatch';
import { COMPARED_HUBS } from '@/market/hubs';
import { addType, removeType, toggleGroup, type BuybackDraft } from './buybackDraft';
import { ItemSearchPicker } from './ItemSearchPicker';

export interface BuyerOption {
  characterId: number;
  name: string;
}

export function BuybackFields({
  draft,
  onChange,
  catalogue,
  buyers,
  ownCharacterId,
}: {
  draft: BuybackDraft;
  onChange: (next: BuybackDraft) => void;
  catalogue: AppraisalCatalogue | null;
  buyers: readonly BuyerOption[];
  ownCharacterId: number;
}) {
  const { t } = useTranslation();
  const rateErrorId = useId();
  const rateValid = parseRate(draft.rate) !== null;

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <Eyebrow as="h3">{t('communities.board.buyback.payTitle')}</Eyebrow>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
          <span>{t('communities.board.buyback.payLead')}</span>
          <TextInput
            className="w-20 tabular-nums"
            inputMode="decimal"
            aria-label={t('communities.board.buyback.rate')}
            aria-invalid={!rateValid || undefined}
            aria-describedby={rateValid ? undefined : rateErrorId}
            value={draft.rate}
            onChange={(e) => onChange({ ...draft, rate: e.target.value })}
          />
          <span>{t('communities.board.buyback.payOf')}</span>
          <NativeSelect
            className="w-auto"
            aria-label={t('communities.board.buyback.hub')}
            value={draft.hubId}
            onChange={(e) => onChange({ ...draft, hubId: e.target.value as BuybackHubId })}
          >
            {COMPARED_HUBS.map((hub) => (
              <option key={hub.id} value={hub.id}>
                {hub.systemName}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="w-auto"
            aria-label={t('communities.board.buyback.basis')}
            value={draft.rateBasis}
            onChange={(e) => onChange({ ...draft, rateBasis: e.target.value as RateBasis })}
          >
            <option value="buy">{t('communities.board.buyback.basisWordBuy')}</option>
            <option value="sell">{t('communities.board.buyback.basisWordSell')}</option>
          </NativeSelect>
          <span>{t('communities.board.buyback.payTail')}</span>
        </div>
        {!rateValid && (
          <FieldError id={rateErrorId}>{t('communities.board.buyback.rateInvalid')}</FieldError>
        )}
      </section>
      {buyers.length > 1 && (
        <Fields variant="stacked">
          <Field label={t('communities.board.buyback.buyer')}>
            <NativeSelect
              className="sm:w-1/2"
              value={String(draft.buyerCharacterId ?? ownCharacterId)}
              onChange={(e) => {
                const id = Number(e.target.value);
                onChange({ ...draft, buyerCharacterId: id === ownCharacterId ? null : id });
              }}
            >
              {buyers.map((b) => (
                <option key={b.characterId} value={b.characterId}>
                  {b.name}
                </option>
              ))}
            </NativeSelect>
            <span className="block text-xs text-text-dim">
              {t('communities.board.buyback.buyerHint')}
            </span>
          </Field>
        </Fields>
      )}
      <section className="space-y-2">
        <Eyebrow as="h3">{t('communities.board.buyback.buys')}</Eyebrow>
        <div className="flex flex-wrap gap-2">
          {BUYBACK_GROUP_KEYS.map((group) => (
            <FilterChip
              key={group}
              size="md"
              label={t(`communities.board.buyback.group.${group}`)}
              selected={draft.groups.includes(group)}
              onToggle={() => onChange(toggleGroup(draft, group))}
            />
          ))}
        </div>
        <ItemSearchPicker
          catalogue={catalogue}
          label={t('communities.board.buyback.addLabel')}
          placeholder={t('communities.board.buyback.addPlaceholder')}
          resultsLabel={t('communities.board.compose.results')}
          onPick={(item) => onChange(addType(draft, item))}
        />
        {draft.types.length > 0 && (
          <ul
            aria-label={t('communities.board.buyback.typesLabel')}
            className="divide-y divide-line rounded-xs border border-line"
          >
            {draft.types.map((type) => (
              <li key={type.typeId} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate">{type.name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('communities.board.compose.removeLine', { name: type.name })}
                  onClick={() => onChange(removeType(draft, type.typeId))}
                >
                  {t('communities.board.compose.remove')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
