import { useId } from 'react';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  FieldError,
  IconButton,
  Modal,
  Spinner,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { MarketOrder } from '@/esi/endpoints';
import type { ProductionLossRecord } from '@/db';
import type { SaleLinking } from './useSaleLinking';
import { SourcingInput } from './SourcingInput';
import { formatIsk } from '@/lib/isk';
import { unmaskNumber } from '@/lib/numberMask';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import { DialogFooter } from '@/components/ui/DialogFooter';

export function SoldSplitButton({
  onSold,
  onWatch,
  onContract,
  onManual,
  onLost,
  losses = [],
  onEditLoss,
  onRemoveLoss,
  onEdit,
  onDelete,
  onRefresh,
  refreshing = false,
}: {
  onSold: () => void;
  onWatch: () => void;
  onContract: () => void;
  onManual: () => void;
  onLost: () => void;
  losses?: readonly ProductionLossRecord[];
  onEditLoss?: (loss: ProductionLossRecord) => void;
  onRemoveLoss?: (loss: ProductionLossRecord) => void;
  onEdit?: () => void;
  onDelete: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  return (
    <div className="flex items-center gap-1.5 sm:justify-end">
      <div className="flex">
        <Button size="sm" className="rounded-r-none" onClick={onSold}>
          {t('industry.soldButton')}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              size="sm"
              icon={<Icon.Expanded />}
              label={t('industry.moreSaleOptions')}
              className="-ml-px rounded-l-none border-l-0"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onContract}>{t('industry.linkContract')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onWatch}>{t('industry.watchOpenOrder')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onManual}>{t('industry.manualSale')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={onLost}>{t('industry.markAsLostMenu')}</DropdownMenuItem>
            {losses.map((loss) => {
              const named = losses.length > 1;
              const detail = {
                count: loss.quantity,
                date: formatDateOnly(new Date(loss.lostAt), timeZone),
              };
              return [
                <DropdownMenuItem key={`${loss.id}:edit`} onSelect={() => onEditLoss?.(loss)}>
                  {named ? t('industry.editLossNamed', detail) : t('industry.editLoss')}
                </DropdownMenuItem>,
                <DropdownMenuItem key={`${loss.id}:remove`} onSelect={() => onRemoveLoss?.(loss)}>
                  {named ? t('industry.removeLossNamedMenu', detail) : t('industry.removeLossMenu')}
                </DropdownMenuItem>,
              ];
            })}
            <DropdownMenuSeparator />
            {onEdit && (
              <DropdownMenuItem onSelect={onEdit}>
                {t('industry.editProductionRunMenu')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-danger data-[highlighted]:text-danger"
            >
              {t('industry.deleteProductionRunMenu')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {onRefresh && (
        <IconButton
          size="sm"
          icon={<Icon.Refresh />}
          label={t('industry.refresh')}
          onClick={onRefresh}
          busy={refreshing}
        />
      )}
    </div>
  );
}

interface SaleOfferRow {
  key: number;
  quantity: number;
  unitPrice: number;
  at: string;
  onLink: () => void;
  secondary?: { label: string; onClick: () => void };
}

function SaleOfferList({
  rows,
  emptyTitle,
  note,
  heading,
}: {
  rows: SaleOfferRow[];
  emptyTitle?: string;
  note?: string;
  heading?: string;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  return (
    <div className="space-y-2">
      {note && <p className="text-[0.6875rem] text-text-dim">{note}</p>}
      {rows.length === 0 ? (
        emptyTitle && <EmptyState title={emptyTitle} className="py-4" />
      ) : (
        <ul className="space-y-1">
          {heading && <li className={eyebrowClassName}>{heading}</li>}
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]"
            >
              <span>
                {t('industry.linkedSaleRow', {
                  quantity: row.quantity,
                  price: formatIsk(row.unitPrice),
                })}
                {' — '}
                {formatIsk(row.quantity * row.unitPrice)}
                {' — '}
                {formatDateOnly(new Date(row.at), timeZone)}
              </span>
              <span className="flex items-center gap-1.5">
                {row.secondary && (
                  <Button size="sm" onClick={row.secondary.onClick}>
                    {row.secondary.label}
                  </Button>
                )}
                <Button size="sm" onClick={row.onLink}>
                  {t('industry.link')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SalePicker({ sale, runId }: { sale: SaleLinking; runId: string }) {
  const { t } = useTranslation();
  if (sale.saleCandidates.length === 0 && sale.ignoredCandidates.length === 0) {
    return <EmptyState title={t('industry.noPastSalesToLink')} className="py-4" />;
  }
  return (
    <div className="space-y-3">
      <SaleOfferList
        rows={sale.saleCandidates.map((txn) => ({
          key: txn.transaction_id,
          quantity: txn.quantity,
          unitPrice: txn.unit_price,
          at: txn.date,
          onLink: () => void sale.linkPastSale(runId, txn),
          secondary: { label: t('industry.ignoreSale'), onClick: () => void sale.ignoreSale(txn) },
        }))}
      />
      <SaleOfferList
        heading={t('industry.ignoredSales')}
        rows={sale.ignoredCandidates.map(({ marker, txn }) => ({
          key: txn.transaction_id,
          quantity: marker.quantity,
          unitPrice: marker.unitPrice,
          at: txn.date,
          onLink: () => void sale.linkIgnoredSale(runId, marker),
          secondary: {
            label: t('industry.restoreSale'),
            onClick: () => void sale.restoreSale(marker),
          },
        }))}
      />
    </div>
  );
}

function WatchPicker({
  candidates,
  onWatch,
}: {
  candidates: MarketOrder[];
  onWatch: (order: MarketOrder) => void;
}) {
  const { t } = useTranslation();
  if (candidates.length === 0) {
    return <EmptyState title={t('industry.noOpenOrdersToWatch')} className="py-4" />;
  }
  return (
    <ul className="space-y-1">
      {candidates.map((order) => (
        <li
          key={order.order_id}
          className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]"
        >
          <span>
            {t('industry.watchedOrderRow', {
              filled: 0,
              total: order.volume_remain,
              price: formatIsk(order.price),
              status: t('industry.watchedOrderOpen'),
            })}
          </span>
          <Button size="sm" onClick={() => onWatch(order)}>
            {t('industry.watch')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function SaleLinkingModals({ sale }: { sale: SaleLinking }) {
  const { t } = useTranslation();
  const quantityErrorId = useId();
  const unitPriceErrorId = useId();
  return (
    <>
      <Modal
        open={sale.picker !== null}
        onClose={sale.closePicker}
        title={t('industry.soldButton')}
      >
        {sale.picker &&
          (sale.pickerLoading ? (
            <div className="flex justify-center py-6">
              <Spinner size="sm" label={t('common.loading')} />
            </div>
          ) : sale.picker.kind === 'sale' ? (
            <SalePicker sale={sale} runId={sale.picker.runId} />
          ) : sale.picker.kind === 'contract' ? (
            <SaleOfferList
              emptyTitle={t('industry.noContractsToLink')}
              note={sale.contractLoad.incomplete ? t('industry.contractsIncomplete') : undefined}
              rows={sale.contractLoad.offers.map((offer) => ({
                key: offer.contractId,
                quantity: offer.quantity,
                unitPrice: offer.unitPrice,
                at: offer.soldAt,
                onLink: () => void sale.linkContract(sale.picker!.runId, offer),
              }))}
            />
          ) : (
            <WatchPicker
              candidates={sale.watchCandidates}
              onWatch={(order) => void sale.watchOpenOrder(sale.picker!.runId, order)}
            />
          ))}
      </Modal>

      <Modal
        open={sale.manualSale !== null}
        onClose={sale.closeManualSale}
        title={t('industry.manualSale')}
      >
        <div className="space-y-4">
          <p className="text-[0.6875rem] text-text-dim">{t('industry.manualSaleHint')}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs">
              {t('industry.quantity')}
              <SourcingInput
                value={unmaskNumber(sale.manualSale?.form.quantity ?? '')}
                label={t('industry.quantity')}
                inputMode="numeric"
                widthClassName="w-full"
                invalid={sale.manualSale?.errors.quantity}
                describedBy={sale.manualSale?.errors.quantity ? quantityErrorId : undefined}
                parse={(raw) => unmaskNumber(raw)}
                onCommit={(value) =>
                  sale.setManualSaleForm((f) => ({
                    ...f,
                    quantity: value === undefined ? '' : String(value),
                  }))
                }
              />
              {sale.manualSale?.errors.quantity && (
                <FieldError id={quantityErrorId}>
                  {t('industry.manualSaleQuantityError')}
                </FieldError>
              )}
            </label>
            <label className="flex flex-col gap-1 text-xs">
              {t('industry.unitPrice')}
              <SourcingInput
                value={unmaskNumber(sale.manualSale?.form.unitPrice ?? '')}
                label={t('industry.unitPrice')}
                inputMode="numeric"
                widthClassName="w-full"
                invalid={sale.manualSale?.errors.unitPrice}
                describedBy={sale.manualSale?.errors.unitPrice ? unitPriceErrorId : undefined}
                parse={(raw) => unmaskNumber(raw)}
                onCommit={(value) =>
                  sale.setManualSaleForm((f) => ({
                    ...f,
                    unitPrice: value === undefined ? '' : String(value),
                  }))
                }
              />
              {sale.manualSale?.errors.unitPrice && (
                <FieldError id={unitPriceErrorId}>
                  {t('industry.manualSaleUnitPriceError')}
                </FieldError>
              )}
            </label>
          </div>
          <Button
            variant="primary"
            onClick={() => void sale.saveManualSale()}
            className="w-full justify-center"
          >
            {t('industry.saveProductionRun')}
          </Button>
        </div>
      </Modal>

      <Modal
        open={sale.deletingRunId !== null}
        onClose={sale.cancelDeleteRun}
        title={t('industry.deleteProductionRun')}
      >
        <p className="text-xs text-text-dim">{t('industry.deleteProductionRunConfirm')}</p>
        <DialogFooter className="mt-3">
          <Button onClick={sale.cancelDeleteRun}>{t('industry.cancel')}</Button>
          <Button variant="danger" onClick={() => void sale.deleteRun()}>
            {t('industry.deleteProductionRun')}
          </Button>
        </DialogFooter>
      </Modal>
    </>
  );
}
