import { useState } from 'react';
import {
  appraisalSnapshotPasteText,
  parseAppraisalSnapshot,
} from '@/engine/market/appraisalSnapshot';
import {
  AppraisalShareScreen,
  type AppraisalShareState,
} from '@/features/market/AppraisalShareScreen';
import { appraisalShareViewFromSnapshot } from '@/features/market/appraisalShareData';
import { LiveAppraisalScreen, RepriceControls } from '@/features/market/LiveAppraisalScreen';
import { repriceChoice, type RepriceChoice } from '@/features/market/repriceChoice';
import { sharedAppraisalOpenInApp } from '@/features/market/sharedAppraisalSeed';
import type { StoredShare } from '@/features/share/shareStore';

function appraisalState(share: StoredShare): AppraisalShareState {
  const snapshot = parseAppraisalSnapshot(share.payload);
  if (snapshot === null) return { status: 'invalid' };
  const view = appraisalShareViewFromSnapshot(snapshot);
  return view.ok ? { status: 'ready', view: view.value } : { status: 'invalid' };
}

export function AppraisalSharedView({ share, shareId }: { share: StoredShare; shareId: string }) {
  const state = appraisalState(share);
  const snapshot = parseAppraisalSnapshot(share.payload);
  const [choice, setChoice] = useState<RepriceChoice | null>(null);
  if (state.status !== 'ready' || snapshot === null) {
    return <AppraisalShareScreen state={state} expiresAt={share.expiresAt} />;
  }
  const openInApp = sharedAppraisalOpenInApp(state.view, shareId);
  const stored = repriceChoice(state.view.hub.id, state.view.pricePercent);
  const current = choice ?? stored;
  const unchanged = current.hubId === stored.hubId && current.percentText === stored.percentText;
  if (choice !== null && !unchanged) {
    return (
      <LiveAppraisalScreen
        text={appraisalSnapshotPasteText(snapshot)}
        choice={choice}
        onChange={setChoice}
        openInApp={openInApp}
      />
    );
  }
  return (
    <AppraisalShareScreen
      state={state}
      expiresAt={share.expiresAt}
      openInApp={openInApp}
      controls={<RepriceControls choice={current} onChange={setChoice} />}
    />
  );
}
