import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, InfoTooltip, Modal, Tooltip } from '@/components/ui';
import { focusRingClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { DividedList } from '@/components/ui/DividedList';
import * as Icon from '@/components/ui/icons';
import { Pill } from '@/components/ui/Pill';
import { appraisalUndercut, type AppraisalItem } from '@/engine/market/appraisal';
import {
  daysToClear,
  type AppraisalSellGroups,
  tradesRarely,
  type ItemSales,
  type SellRoute,
} from '@/engine/market/appraisalSellGroups';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import { AppraisalSellPlanSettings, type SellPlanSettingsValue } from './AppraisalSellPlanSettings';
import type { CopyList, CopyListTexts } from './useAppraisalCopyLists';

const GROUP_ORDER: readonly SellRoute[] = ['refine', 'list', 'sellNow', 'turnIn', 'wait'];

interface CopyTarget {
  key: string;
  list: CopyList;
  text: string;
  trader?: { key: string; label: string; typeIds: readonly number[] };
}

export interface AppraisalSellPlanProps {
  open: boolean;
  onClose: () => void;
  copyLists: CopyListTexts;
  onCopy: (list: CopyList, trader?: string) => Promise<boolean>;
  settings: SellPlanSettingsValue;
  clearOut: boolean;
  onClearOutChange: (next: boolean) => void;
  sales: (typeId: number) => ItemSales | null;
}

const sectionId = (key: SellRoute) => `sell-plan-${key}`;

function copyTargets(key: SellRoute, copyLists: CopyListTexts): CopyTarget[] {
  if (key === 'wait') return [];
  if (key === 'turnIn') {
    return copyLists.traders.map((trader) => ({
      key: `turnIn:${trader.key}`,
      list: 'turnIn',
      text: trader.text,
      trader,
    }));
  }
  return [{ key, list: key, text: copyLists[key].text }];
}

const copiedId = (target: CopyTarget) => `${target.key}\n${target.text}`;

function CopyListButton({
  target,
  primary,
  onCopy,
}: {
  target: CopyTarget;
  primary: boolean;
  onCopy: (target: CopyTarget) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  return (
    <Button
      size="sm"
      variant={primary ? 'primary' : 'ghost'}
      onClick={() => void onCopy(target).then((ok) => flash(ok ? 'copied' : 'failed'))}
    >
      <Icon.CopyToClipboard aria-hidden="true" />
      {copied === 'copied'
        ? t('market.appraisal.sellPlan.copied')
        : copied === 'failed'
          ? t('market.appraisal.sellPlan.copyFailed')
          : t('market.appraisal.sellPlan.copyList')}
    </Button>
  );
}

function netOf(groups: AppraisalSellGroups, items: readonly AppraisalItem[]) {
  return items.reduce((sum, item) => sum + (groups.figures.get(item)?.net ?? 0), 0);
}

function slowHint(item: AppraisalItem, sold: ItemSales | null, t: Translate) {
  const days = daysToClear(item.quantity, sold?.perDay ?? 0);
  if (sold === null || days === null) return t('market.appraisal.sellPlan.slowHintNone');
  if (tradesRarely(sold)) {
    return t('market.appraisal.sellPlan.slowHintRarely', {
      count: sold.daysWithTrades,
      days: sold.days,
    });
  }
  return t('market.appraisal.sellPlan.slowHint', {
    perDay: formatCount(Math.round(sold.perDay)),
    quantity: formatCount(item.quantity),
    days: formatCount(days),
  });
}

function SlowPill({
  item,
  sales,
}: {
  item: AppraisalItem;
  sales: AppraisalSellPlanProps['sales'];
}) {
  const { t } = useTranslation();
  return (
    <Tooltip openOnTap content={slowHint(item, sales(item.typeId), t)}>
      <span tabIndex={0} className={`inline-flex shrink-0 align-middle ${focusRingClassName}`}>
        <Pill outlined>{t('market.appraisal.sellPlan.slowPill')}</Pill>
      </span>
    </Tooltip>
  );
}

function listingNote(
  item: AppraisalItem,
  section: SellRoute,
  groups: AppraisalSellGroups,
  t: Translate
) {
  const gain = groups.figures.get(item)?.gain ?? null;
  if (gain === null) {
    const undercut = appraisalUndercut(item);
    if (undercut === null) return t('market.appraisal.sellPlan.noSellOrders');
    return undercut.atOrBelowBuy ? t('market.appraisal.sellPlan.noRoomAboveBuy') : null;
  }
  const amount = formatIsk(Math.abs(gain));
  if (section === 'list' || section === 'wait') {
    return t('market.appraisal.sellPlan.gain', { amount });
  }
  if (gain < 0) return t('market.appraisal.sellPlan.gainLess', { amount });
  if (groups.cleared.has(item)) return t('market.appraisal.sellPlan.gainNoSlot', { amount });
  return t('market.appraisal.sellPlan.gainBelowMin', { amount });
}

function ItemRows({
  items,
  groups,
  section,
  sales,
}: {
  items: readonly AppraisalItem[];
  groups: AppraisalSellGroups;
  section: SellRoute;
  sales: AppraisalSellPlanProps['sales'];
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  return (
    <DividedList as="ul">
      {items.map((item, index) => {
        const figure = groups.figures.get(item);
        const gain = section === 'turnIn' ? null : listingNote(item, section, groups, t);
        const quantity = `×${formatCount(item.quantity)}`;
        const name = (
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{item.name}</span>
            {groups.slow.has(item) && <SlowPill item={item} sales={sales} />}
          </span>
        );
        const net = (
          <span className="shrink-0 text-right tabular-nums">
            {t('market.appraisal.sellPlan.amount', { amount: formatIsk(figure?.net ?? 0) })}
          </span>
        );
        return phone ? (
          <li
            key={`${item.typeId}-${index}`}
            className="flex items-start gap-3 px-3 py-1.5 text-sm"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              {name}
              <span className="text-xs tabular-nums text-text-dim">
                {gain === null ? quantity : `${quantity} · ${gain}`}
              </span>
            </span>
            {net}
          </li>
        ) : (
          <li
            key={`${item.typeId}-${index}`}
            className="flex items-center gap-3 px-3 py-1.5 text-sm"
          >
            {name}
            <span className="w-20 shrink-0 text-right text-xs tabular-nums text-text-dim">
              {quantity}
            </span>
            {section !== 'turnIn' && (
              <span className="w-56 shrink-0 text-right text-xs tabular-nums text-text-dim">
                {gain}
              </span>
            )}
            <span className="w-32 shrink-0 text-right">{net}</span>
          </li>
        );
      })}
    </DividedList>
  );
}

function CopiedMark() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1 text-xs font-normal text-success">
      <Icon.Done aria-hidden="true" className="size-3.5" />
      {t('market.appraisal.sellPlan.copied')}
    </span>
  );
}

function sectionNotes(
  key: SellRoute,
  items: readonly AppraisalItem[],
  groups: AppraisalSellGroups,
  freeSlots: number | null,
  t: Translate
): string[] {
  const notes = [t(`market.appraisal.sellPlan.how.${key}`)];
  if (key === 'list') {
    notes.push(
      freeSlots === null
        ? t('market.appraisal.sellPlan.fillsNoLimit')
        : t('market.appraisal.sellPlan.fills', { used: items.length, free: freeSlots })
    );
  }
  const slow = items.filter((item) => groups.slow.has(item)).length;
  if (slow > 0 && (key === 'list' || key === 'wait')) {
    notes.push(t('market.appraisal.sellPlan.slow', { count: slow }));
  }
  const moved = items.filter((item) => groups.cleared.has(item)).length;
  if (moved > 0) notes.push(t('market.appraisal.sellPlan.moved', { count: moved }));
  return notes;
}

function SummaryTiles({
  shown,
  groups,
}: {
  shown: readonly { key: SellRoute; items: readonly AppraisalItem[] }[];
  groups: AppraisalSellGroups;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  return (
    <nav aria-label={t('market.appraisal.sellPlan.groupsNav')} className="flex flex-wrap gap-1.5">
      {shown.map(({ key, items }) => (
        <a
          key={key}
          href={`#${sectionId(key)}`}
          onClick={(e) => {
            e.preventDefault();
            document.getElementById(sectionId(key))?.scrollIntoView({ block: 'start' });
          }}
          className={`flex flex-col justify-center rounded-xs border border-line px-2 py-1 text-xs hover:bg-panel-2 ${tappableRowClassName}`}
        >
          <span>
            <span className="text-accent">{t(`market.appraisal.sellPlan.section.${key}`)}</span>
            <span className="tabular-nums text-text-dim"> · {formatCount(items.length)}</span>
          </span>
          {!phone && (
            <span className="tabular-nums">
              {t('market.appraisal.sellPlan.amount', { amount: formatIsk(netOf(groups, items)) })}
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}

export function AppraisalSellPlan({
  open,
  onClose,
  copyLists,
  onCopy,
  settings,
  clearOut,
  onClearOutChange,
  sales,
}: AppraisalSellPlanProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [copied, setCopied] = useState<ReadonlySet<string>>(new Set());
  const groups = copyLists.groups;
  if (groups === null) return null;
  const shown = GROUP_ORDER.map((key) => ({ key, items: groups[key] })).filter(
    ({ items }) => items.length > 0
  );
  const nextKey = shown
    .flatMap(({ key }) => copyTargets(key, copyLists))
    .find((target) => !copied.has(copiedId(target)))?.key;

  async function copy(target: CopyTarget) {
    const ok = await onCopy(target.list, target.trader?.key);
    if (ok) setCopied((prev) => new Set(prev).add(copiedId(target)));
    return ok;
  }

  const copyButton = (target: CopyTarget) => (
    <CopyListButton target={target} primary={target.key === nextKey} onCopy={copy} />
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('market.appraisal.sellPlan.title')}
      placement={phone ? 'sheet-full' : 'wide'}
    >
      <div className="sticky -top-3 z-10 -mx-2 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-2 pt-2 pb-2">
        <SummaryTiles shown={shown} groups={groups} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <AppraisalSellPlanSettings {...settings} />
          <span className="flex items-center gap-1">
            <label className={`flex items-center gap-2 text-xs ${tappableRowClassName}`}>
              <Checkbox checked={clearOut} onChange={(e) => onClearOutChange(e.target.checked)} />
              {t('market.appraisal.sellPlan.sellEverything')}
            </label>
            <InfoTooltip
              label={t('market.appraisal.sellPlan.sellEverything')}
              content={t('market.appraisal.sellPlan.sellEverythingHelp')}
            />
          </span>
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-text-dim">{t('market.appraisal.sellPlan.empty')}</p>
      ) : (
        <div className="flex flex-col gap-6">
          {shown.map(({ key, items }, index) => {
            const targets = copyTargets(key, copyLists);
            const current = targets.some((target) => target.key === nextKey);
            const done =
              targets.length > 0 && targets.every((target) => copied.has(copiedId(target)));
            const titleId = `${sectionId(key)}-title`;
            return (
              <section
                key={key}
                id={sectionId(key)}
                aria-labelledby={titleId}
                className={`flex scroll-mt-28 flex-col gap-2 border-l-2 pl-3 ${current ? 'border-accent' : 'border-transparent'}`}
              >
                <div className="flex items-start gap-2">
                  <h3
                    id={titleId}
                    className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm font-semibold"
                  >
                    {index + 1}. {t(`market.appraisal.sellPlan.section.${key}`)}
                    <span className="text-xs font-normal tabular-nums text-text-dim">
                      {formatCount(items.length)}
                    </span>
                    {done && <CopiedMark />}
                  </h3>
                  {key !== 'turnIn' && targets[0] && (
                    <div className="shrink-0">{copyButton(targets[0])}</div>
                  )}
                </div>
                <div className="text-xs text-text-dim">
                  {sectionNotes(key, items, groups, settings.freeSlots, t).map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
                {key === 'turnIn' ? (
                  targets.map((target) => (
                    <div key={target.key} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="flex flex-1 flex-wrap items-baseline gap-x-2 font-medium">
                          {target.trader?.label}
                          {copied.has(copiedId(target)) && <CopiedMark />}
                        </span>
                        {copyButton(target)}
                      </div>
                      <ItemRows
                        items={items.filter((item) => target.trader?.typeIds.includes(item.typeId))}
                        groups={groups}
                        section="turnIn"
                        sales={sales}
                      />
                    </div>
                  ))
                ) : (
                  <ItemRows items={items} groups={groups} section={key} sales={sales} />
                )}
              </section>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
