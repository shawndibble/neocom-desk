import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, FieldError, InfoTooltip, IskInput, TextInput } from '@/components/ui';
import { Field, Fields } from '@/components/ui/Fields';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { ME_MAX, TE_MAX } from '@/engine/industry/efficiency';
import type { MaterialSourcing } from '@/engine/industry/types';
import { unmaskNumber } from '@/lib/numberMask';

interface AcquisitionManualFormProps {
  sourcing: MaterialSourcing | undefined;
  onTouched: () => void;
  onApply: (patch: MaterialSourcing) => void;
}

export function AcquisitionManualForm({
  sourcing,
  onTouched,
  onApply,
}: AcquisitionManualFormProps) {
  const { t } = useTranslation();
  const override = sourcing?.acquisitionTierOverride;
  const [me, setMe] = useState(String(override?.me ?? 0));
  const [te, setTe] = useState(String(override?.te ?? 0));
  const [price, setPrice] = useState(
    sourcing?.overridePrice === undefined ? '' : String(sourcing.overridePrice)
  );
  const [meError, setMeError] = useState(false);
  const [teError, setTeError] = useState(false);
  const errorId = useId();
  const meId = useId();
  const teId = useId();
  const priceId = useId();

  function apply() {
    const meValue = unmaskNumber(me);
    const teValue = unmaskNumber(te);
    const meOk = meValue !== undefined && Number.isInteger(meValue) && meValue <= ME_MAX;
    const teOk = teValue !== undefined && Number.isInteger(teValue) && teValue <= TE_MAX;
    if (!meOk || !teOk) {
      setMeError(!meOk);
      setTeError(!teOk);
      return;
    }
    onApply({
      acquisitionTierOverride: { me: meValue, te: teValue },
      overridePrice: unmaskNumber(price),
    });
  }

  return (
    <section className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2" onInput={onTouched}>
        <h3 className={`${eyebrowClassName} flex basis-full items-center gap-1 md:basis-auto`}>
          {t('industry.bpAcqManualHeading')}
          <InfoTooltip
            label={t('industry.bpAcqManualHeading')}
            content={t('industry.blueprintAcquisitionManualHint')}
          />
        </h3>
        <Fields>
          <Field label={t('industry.blueprintAcquisitionManualMe')} htmlFor={meId}>
            <TextInput
              id={meId}
              size="sm"
              className="w-14"
              inputMode="numeric"
              value={me}
              aria-invalid={meError}
              aria-describedby={meError ? errorId : undefined}
              onChange={(e) => {
                setMe(e.target.value);
                setMeError(false);
              }}
            />
          </Field>
        </Fields>
        <Fields>
          <Field label={t('industry.blueprintAcquisitionManualTe')} htmlFor={teId}>
            <TextInput
              id={teId}
              size="sm"
              className="w-14"
              inputMode="numeric"
              value={te}
              aria-invalid={teError}
              aria-describedby={teError ? errorId : undefined}
              onChange={(e) => {
                setTe(e.target.value);
                setTeError(false);
              }}
            />
          </Field>
        </Fields>
        <Fields>
          <Field label={t('industry.blueprintAcquisitionManualPrice')} htmlFor={priceId}>
            <IskInput id={priceId} size="sm" className="w-28" value={price} onChange={setPrice} />
          </Field>
        </Fields>
        <Button size="sm" onClick={apply}>
          {t('industry.bpAcqManualUse')}
        </Button>
      </div>
      {(meError || teError) && (
        <FieldError id={errorId}>
          {[
            meError && t('industry.blueprintAcquisitionManualMeError', { max: ME_MAX }),
            teError && t('industry.blueprintAcquisitionManualTeError', { max: TE_MAX }),
          ]
            .filter(Boolean)
            .join(' ')}
        </FieldError>
      )}
    </section>
  );
}
