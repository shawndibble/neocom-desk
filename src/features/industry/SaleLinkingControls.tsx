import { useId } from 'react';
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
import type { MarketOrder, WalletTransaction } from '@/esi/endpoints';
import type { SoldContractOffer } from '@/engine/industry/soldContracts';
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

function SalePicker({
  candidates,
  onLink,
}: {
  candidates: WalletTransaction[];
  onLink: (txn: WalletTransaction) => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  if (candidates.length === 0) {
    return <EmptyState title={t('industry.noPastSalesToLink')} className="py-4" />;
  }
  return (
    <ul className="space-y-1">
      {candidates.map((txn) => (
        <li
          key={txn.transaction_id}
          className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]"
        >
          <span>
            {t('industry.linkedSaleRow', {
              quantity: txn.quantity,
              price: formatIsk(txn.unit_price),
            })}
            {' — '}
            {formatIsk(txn.quantity * txn.unit_price)}
            {' — '}
            {formatDateOnly(new Date(txn.date), timeZone)}
          </span>
          <Button size="sm" onClick={() => onLink(txn)}>
            {t('industry.link')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

function ContractPicker({
  offers,
  onLink,
}: {
  offers: SoldContractOffer[];
  onLink: (offer: SoldContractOffer) => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  if (offers.length === 0) {
    return <EmptyState title={t('industry.noContractsToLink')} className="py-4" />;
  }
  return (
    <ul className="space-y-1">
      {offers.map((offer) => (
        <li
          key={offer.contractId}
          className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]"
        >
          <span>
            {t('industry.linkedSaleRow', {
              quantity: offer.quantity,
              price: formatIsk(offer.unitPrice),
            })}
            {' — '}
            {formatIsk(offer.quantity * offer.unitPrice)}
            {' — '}
            {formatDateOnly(new Date(offer.soldAt), timeZone)}
          </span>
          <Button size="sm" onClick={() => onLink(offer)}>
            {t('industry.link')}
          </Button>
        </li>
      ))}
    </ul>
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
            <SalePicker
              candidates={sale.saleCandidates}
              onLink={(txn) => void sale.linkPastSale(sale.picker!.runId, txn)}
            />
          ) : sale.picker.kind === 'contract' ? (
            <ContractPicker
              offers={sale.contractOffers}
              onLink={(offer) => void sale.linkContract(sale.picker!.runId, offer)}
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
