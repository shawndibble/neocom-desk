import { useRef, useState } from 'react';
import { db, type ProductionOrderWatchRecord, type ProductionSaleLinkRecord } from '@/db';
import { deleteProductionSaleLinks, scheduleSync } from '@/sync';
import { loadWalletTransactionsHistory } from '@/features/character/wallet';
import { loadOrders } from '@/features/character/orders';
import { loadSoldContractOffers } from './soldContractLoader';
import type { SoldContractOffer } from '@/engine/industry/soldContracts';
import type { SoldContractLoad } from './soldContractLoader';
import type { MarketOrder, WalletTransaction } from '@/esi/endpoints';
import { unmaskNumber } from '@/lib/numberMask';
import { useRunDelete } from './useRunDelete';

export type SaleLinkingPickerKind = 'sale' | 'watch' | 'contract';

interface PickerState {
  runId: string;
  productTypeID: number;
  kind: SaleLinkingPickerKind;
}

export interface ManualSaleForm {
  quantity: string;
  unitPrice: string;
}

const EMPTY_MANUAL_FORM: ManualSaleForm = { quantity: '', unitPrice: '' };

export interface ManualSaleErrors {
  quantity: boolean;
  unitPrice: boolean;
}

const NO_CONTRACTS: SoldContractLoad = { offers: [], incomplete: false };

const NO_MANUAL_ERRORS: ManualSaleErrors = { quantity: false, unitPrice: false };

interface ManualSaleState {
  runId: string;
  form: ManualSaleForm;
  errors: ManualSaleErrors;
}

export function useSaleLinking(
  characterId: number,
  saleLinks: readonly ProductionSaleLinkRecord[],
  orderWatches: readonly ProductionOrderWatchRecord[]
) {
  const [picker, setPicker] = useState<PickerState | null>(null);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[] | null>(null);
  const [openOrders, setOpenOrders] = useState<MarketOrder[] | null>(null);
  const [contractLoad, setContractLoad] = useState<SoldContractLoad>(NO_CONTRACTS);
  const pickerRequest = useRef(0);
  const [manualSale, setManualSale] = useState<ManualSaleState | null>(null);
  const [refreshingRunId, setRefreshingRunId] = useState<string | null>(null);
  const runDelete = useRunDelete();

  const linkedByTransaction = new Map<number, number>();
  for (const link of saleLinks) {
    if (link.transactionId === undefined) continue;
    linkedByTransaction.set(
      link.transactionId,
      (linkedByTransaction.get(link.transactionId) ?? 0) + link.quantity
    );
  }
  const linkedContractIds = new Set(
    saleLinks.flatMap((l) => (l.contractId !== undefined ? [l.contractId] : []))
  );
  const watchedOrderIds = new Set(orderWatches.map((w) => w.orderId));

  async function openPicker(runId: string, productTypeID: number, kind: SaleLinkingPickerKind) {
    const request = ++pickerRequest.current;
    setPicker({ runId, productTypeID, kind });
    setContractLoad(NO_CONTRACTS);
    setPickerLoading(true);
    try {
      if (kind === 'sale') {
        const cached = await loadWalletTransactionsHistory(characterId);
        if (request === pickerRequest.current) setWalletTransactions(cached?.data ?? []);
      } else if (kind === 'contract') {
        const load = await loadSoldContractOffers(characterId, productTypeID, linkedContractIds);
        if (request === pickerRequest.current) setContractLoad(load);
      } else {
        const result = await loadOrders(characterId);
        if (request === pickerRequest.current) setOpenOrders(result.cached?.data ?? []);
      }
    } catch {
      if (request === pickerRequest.current && kind === 'contract') {
        setContractLoad({ offers: [], incomplete: true });
      }
    } finally {
      if (request === pickerRequest.current) setPickerLoading(false);
    }
  }

  function closePicker() {
    setPicker(null);
  }

  function openManualSale(runId: string) {
    setManualSale({ runId, form: EMPTY_MANUAL_FORM, errors: NO_MANUAL_ERRORS });
  }

  function closeManualSale() {
    setManualSale(null);
  }

  function setManualSaleForm(updater: (form: ManualSaleForm) => ManualSaleForm) {
    setManualSale((state) => {
      if (!state) return state;
      const form = updater(state.form);
      const errors = {
        quantity: form.quantity === state.form.quantity ? state.errors.quantity : false,
        unitPrice: form.unitPrice === state.form.unitPrice ? state.errors.unitPrice : false,
      };
      return { ...state, form, errors };
    });
  }

  async function saveManualSale() {
    if (!manualSale) return;
    const quantity = unmaskNumber(manualSale.form.quantity);
    const unitPrice = unmaskNumber(manualSale.form.unitPrice);
    if (!quantity || unitPrice === undefined) {
      setManualSale({
        ...manualSale,
        errors: { quantity: !quantity, unitPrice: unitPrice === undefined },
      });
      return;
    }
    const now = Date.now();
    await db.productionSaleLinks.add({
      id: `${characterId}:manual:${crypto.randomUUID()}`,
      characterId,
      runId: manualSale.runId,
      quantity,
      unitPrice,
      linkedAt: now,
      updatedAt: now,
    });
    scheduleSync(characterId, { collections: ['productionSaleLinks'] });
    setManualSale(null);
  }

  async function linkPastSale(runId: string, txn: WalletTransaction) {
    const now = Date.now();
    try {
      await db.productionSaleLinks.add({
        id: `${characterId}:txn:${txn.transaction_id}`,
        characterId,
        runId,
        transactionId: txn.transaction_id,
        quantity: txn.quantity,
        unitPrice: txn.unit_price,
        linkedAt: now,
        updatedAt: now,
      });
      scheduleSync(characterId, { collections: ['productionSaleLinks'] });
    } catch {}
    closePicker();
  }

  async function ignoreSale(txn: WalletTransaction) {
    const now = Date.now();
    await db.productionSaleLinks.put({
      id: `${characterId}:ignored:txn:${txn.transaction_id}`,
      characterId,
      runId: '',
      transactionId: txn.transaction_id,
      ignored: true,
      quantity: txn.quantity,
      unitPrice: txn.unit_price,
      linkedAt: now,
      updatedAt: now,
    });
    scheduleSync(characterId, { collections: ['productionSaleLinks'] });
  }

  async function restoreSale(marker: ProductionSaleLinkRecord) {
    await deleteProductionSaleLinks(characterId, [marker.id]);
  }

  async function linkIgnoredSale(runId: string, marker: ProductionSaleLinkRecord) {
    const now = Date.now();
    try {
      await db.productionSaleLinks.add({
        id: `${characterId}:txn:${marker.transactionId}:${runId}`,
        characterId,
        runId,
        transactionId: marker.transactionId,
        quantity: marker.quantity,
        unitPrice: marker.unitPrice,
        linkedAt: now,
        updatedAt: now,
      });
      await deleteProductionSaleLinks(characterId, [marker.id]);
      scheduleSync(characterId, { collections: ['productionSaleLinks'] });
    } catch {}
    closePicker();
  }

  async function linkContract(runId: string, offer: SoldContractOffer) {
    const now = Date.now();
    try {
      await db.productionSaleLinks.add({
        id: `${characterId}:contract:${offer.contractId}`,
        characterId,
        runId,
        contractId: offer.contractId,
        quantity: offer.quantity,
        unitPrice: offer.unitPrice,
        linkedAt: now,
        updatedAt: now,
      });
      scheduleSync(characterId, { collections: ['productionSaleLinks'] });
    } catch {}
    closePicker();
  }

  async function watchOpenOrder(runId: string, order: MarketOrder) {
    const now = Date.now();
    try {
      await db.productionOrderWatches.add({
        id: `${characterId}:order:${order.order_id}`,
        characterId,
        runId,
        orderId: order.order_id,
        unitPrice: order.price,
        initialVolumeRemain: order.volume_remain,
        lastKnownVolumeRemain: order.volume_remain,
        closed: false,
        watchedAt: now,
        updatedAt: now,
      });
      scheduleSync(characterId, { collections: ['productionOrderWatches'] });
    } catch {}
    closePicker();
  }

  async function refreshWatches(runId: string) {
    const watchesForRun = orderWatches.filter((w) => w.runId === runId && !w.closed);
    if (watchesForRun.length === 0) return;
    setRefreshingRunId(runId);
    try {
      const result = await loadOrders(characterId);
      const liveOrders = result.cached?.data ?? [];
      const liveById = new Map(liveOrders.map((o) => [o.order_id, o]));
      const now = Date.now();
      await db.productionOrderWatches.bulkPut(
        watchesForRun.map((watch) => {
          const live = liveById.get(watch.orderId);
          return {
            ...watch,
            lastKnownVolumeRemain: live ? live.volume_remain : watch.lastKnownVolumeRemain,
            closed: !live,
            updatedAt: now,
          };
        })
      );
      scheduleSync(characterId, { collections: ['productionOrderWatches'] });
    } finally {
      setRefreshingRunId(null);
    }
  }

  const saleCandidates =
    picker?.kind === 'sale'
      ? (walletTransactions ?? []).flatMap((txn) => {
          const quantity = txn.quantity - (linkedByTransaction.get(txn.transaction_id) ?? 0);
          return !txn.is_buy && txn.type_id === picker.productTypeID && quantity > 0
            ? [{ ...txn, quantity }]
            : [];
        })
      : [];
  const ignoredCandidates =
    picker?.kind === 'sale'
      ? saleLinks.flatMap((marker) => {
          const txn = (walletTransactions ?? []).find(
            (t) => t.transaction_id === marker.transactionId
          );
          return marker.ignored && txn?.type_id === picker.productTypeID ? [{ marker, txn }] : [];
        })
      : [];
  const watchCandidates =
    picker?.kind === 'watch'
      ? (openOrders ?? []).filter(
          (order) =>
            order.is_buy_order !== true &&
            order.type_id === picker.productTypeID &&
            !watchedOrderIds.has(order.order_id)
        )
      : [];

  return {
    picker,
    pickerLoading,
    saleCandidates,
    ignoredCandidates,
    watchCandidates,
    contractLoad,
    manualSale,
    setManualSaleForm,
    refreshingRunId,
    deletingRunId: runDelete.deletingRunId,
    openPicker,
    closePicker,
    openManualSale,
    closeManualSale,
    saveManualSale,
    linkPastSale,
    ignoreSale,
    restoreSale,
    linkIgnoredSale,
    linkContract,
    watchOpenOrder,
    refreshWatches,
    confirmDeleteRun: (runId: string) => runDelete.confirmDeleteRun(characterId, runId),
    cancelDeleteRun: runDelete.cancelDeleteRun,
    deleteRun: runDelete.deleteRun,
  };
}

export type SaleLinking = ReturnType<typeof useSaleLinking>;
