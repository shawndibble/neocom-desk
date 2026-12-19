import { useCallback, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import { useTranslation } from 'react-i18next';
import { useOnline } from '@/stores/network';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import {
  Button,
  EmptyState,
  LiveStatus,
  Spinner,
  StatChip,
  StatChips,
  Tooltip,
  TypeIcon,
} from '@/components/ui';
import { ShareShell } from '@/features/share/ShareShell';
import { writeToClipboard } from '@/lib/clipboard';
import { typeNameOr } from '@/lib/typeNameOr';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { fittingEditLocation } from '@/features/fittings/fittingRoutes';
import {
  resolveFittingShareView,
  type ResolveFittingShareViewResult,
} from '@/features/fittings/resolveFittingShareView';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { FittingModuleList } from '@/features/fittings/FittingModuleList';
import { FittingRing } from '@/features/fittings/FittingRing';
import { FittingStatsSections } from '@/features/fittings/FittingStatsSections';
import { useTargetProfiles } from '@/features/fittings/targetProfiles';
import { useFittingHardpoints } from '@/features/fittings/useFittingHardpoints';
import { useFittingEvaluation } from '@/features/fittings/useFittingEvaluation';
import { resolvedTypeNames, useResolvedTypeNames } from '@/features/fittings/resolvedTypeNames';
import { fittingToEft } from '@/engine/fittings/eftExport';
import { useMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import type { Fitting, PilotProfile } from '@/engine/fittings/types';
import { loadTypes } from '@/sde/loadSde';

type LoadState =
  | { status: 'loading' }
  | { status: 'invalid' }
  | { status: 'unsupported-version' }
  | { status: 'failed' }
  | { status: 'ready'; fitting: Fitting; profile: PilotProfile };

const COPIED_MS = 2000;

type TypeName = (typeId: number) => string;

export function FittingShared() {
  const [searchParams] = useSearchParams();
  const code = searchParams.get('f') ?? '';
  const fitText = searchParams.get('fit') ?? '';
  if (code === '' && fitText !== '') return <FittingTextRedirect text={fitText} />;
  return <FittingShareView code={code} />;
}

function FittingTextRedirect({ text }: { text: string }) {
  const { t } = useTranslation();
  const resolve = useCallback(
    () =>
      import('@/features/fittings/fittingShareCodeFromText').then((m) =>
        m.fittingShareCodeFromText(text)
      ),
    [text]
  );
  const load = useKeyedLoad(text, resolve);
  const [focusRef, , holdFocus] = useRetryFocus<HTMLDivElement>(
    load.status === 'failed' ? 'failed' : 'busy',
    text
  );
  if (load.status === 'ready') {
    if (load.data === null) return <FittingShareView code="" />;
    return <Navigate to={{ search: `?${new URLSearchParams({ f: load.data })}` }} replace />;
  }
  return (
    <ShareShell title={t('fittingShare.title')} wide>
      <div ref={focusRef} tabIndex={-1} className="focus:outline-none">
        {load.status === 'failed' ? (
          <FittingLoadFailed
            onRetry={() => {
              holdFocus();
              load.retry();
            }}
          />
        ) : (
          <FittingLoading />
        )}
      </div>
    </ShareShell>
  );
}

function FittingLoading() {
  const { t } = useTranslation();
  return (
    <div className="flex justify-center py-10">
      <Spinner label={t('common.loading')} />
    </div>
  );
}

function FittingLoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const online = useOnline();
  return (
    <EmptyState
      title={t('fittingShare.loadFailedTitle')}
      hint={t(online ? 'fittingShare.loadFailedHint' : 'fittingShare.loadFailedOffline')}
      action={<Button onClick={onRetry}>{t('common.retry')}</Button>}
      className="py-10"
    />
  );
}

function loadStateOf(code: string, resolved: AsyncLoad<ResolveFittingShareViewResult>): LoadState {
  if (code === '') return { status: 'invalid' };
  if (resolved.status === 'failed') return { status: 'failed' };
  if (resolved.status !== 'ready') return { status: 'loading' };
  const result = resolved.data;
  return result.ok
    ? { status: 'ready', fitting: result.fitting, profile: result.profile }
    : { status: result.reason };
}

export function FittingShareView({ code, expiresAt }: { code: string; expiresAt?: number }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const characterCount = useCharacterCountOrLoading();
  useResolvedTypeNames();

  const mutaplasmids = useMutaplasmidLookup();
  const [copied, setCopied] = useState(false);
  const [copyCount, setCopyCount] = useState(0);
  const targetProfiles = useTargetProfiles();
  const [copyFailed, setCopyFailed] = useState(false);

  const resolveCode = useCallback(() => resolveFittingShareView(code), [code]);
  const resolved = useKeyedLoad(characterCount === 0 && code !== '' ? code : null, resolveCode);
  const state = loadStateOf(code, resolved);

  const failed = state.status === 'failed';
  const [focusRef, , holdFocus] = useRetryFocus<HTMLDivElement>(failed ? 'failed' : 'busy', code);

  const readyFitting = state.status === 'ready' ? state.fitting : null;
  const readyProfile = state.status === 'ready' ? state.profile : null;

  const {
    stats,
    statsProgress,
    statsError,
    retry,
    price,
    damageProfiles,
    compareWeather,
    statsWeatherTypeId,
  } = useFittingEvaluation({
    fitting: readyFitting,
    profile: readyProfile,
    implantBasis: 'fitting',
  });
  const hardpoints = useFittingHardpoints(readyFitting);

  const typesLoad = useKeyedLoad(readyFitting === null ? null : 'types', loadTypes);
  const types = typesLoad.data;
  const typeName = useMemo<TypeName | null>(
    () =>
      types === undefined
        ? null
        : (typeId) =>
            typeNameOr(t, types[String(typeId)]?.name ?? resolvedTypeNames().get(typeId), typeId),
    [types, t]
  );
  const shipGroupId =
    readyFitting === null ? undefined : types?.[String(readyFitting.shipTypeId)]?.groupID;

  if (characterCount === undefined) {
    return (
      <ShareShell title={t('fittingShare.title')} wide>
        <FittingLoading />
      </ShareShell>
    );
  }
  if (characterCount > 0) {
    return <Navigate to={fittingEditLocation(code)} replace />;
  }

  const editLocation = fittingEditLocation(code);
  const openInApp = { path: `${editLocation.pathname}${editLocation.search}` };

  async function copyEft() {
    if (state.status !== 'ready' || typeName === null) return;
    setCopyCount((count) => count + 1);
    try {
      await writeToClipboard(
        fittingToEft(state.fitting, typeName, { attributeName: mutaplasmids?.attributeName })
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopyFailed(true);
      window.setTimeout(() => setCopyFailed(false), COPIED_MS);
    }
  }

  return (
    <ShareShell
      title={t('fittingShare.title')}
      openInApp={openInApp}
      wide
      notice={state.status === 'ready' ? t('fittingShare.banner') : undefined}
      lead={
        state.status === 'ready' ? (
          <div className="flex items-center gap-3">
            <TypeIcon typeId={state.fitting.shipTypeId} size={64} className="size-12 shrink-0" />
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold">
                {typeName?.(state.fitting.shipTypeId) ?? ''}
              </h2>
              {typeName !== null &&
                state.fitting.name !== '' &&
                state.fitting.name !== typeName(state.fitting.shipTypeId) && (
                  <p className="truncate text-sm text-text-dim">{state.fitting.name}</p>
                )}
            </div>
          </div>
        ) : undefined
      }
      footer={
        expiresAt === undefined ? undefined : (
          <StatChips>
            <StatChip
              label={t('fittingShare.expiresLabel')}
              value={formatDateOnly(new Date(expiresAt), timeZone)}
            />
          </StatChips>
        )
      }
      actions={
        state.status === 'ready' ? (
          <>
            <LiveStatus announceKey={copyCount}>
              {copied ? t('fittingShare.copied') : copyFailed ? t('fittingShare.copyFailed') : null}
            </LiveStatus>
            <Tooltip content={typeName === null ? t('common.loading') : null}>
              <Button
                size="sm"
                variant="primary"
                onClick={() => void copyEft()}
                aria-disabled={typeName === null || undefined}
              >
                {copied
                  ? t('fittingShare.copied')
                  : copyFailed
                    ? t('fittingShare.copyFailed')
                    : t('fittingShare.copyEft')}
              </Button>
            </Tooltip>
          </>
        ) : undefined
      }
    >
      <div ref={focusRef} tabIndex={-1} className="focus:outline-none">
        {state.status === 'loading' && <FittingLoading />}

        {state.status === 'failed' && (
          <FittingLoadFailed
            onRetry={() => {
              holdFocus();
              resolved.retry();
            }}
          />
        )}
      </div>

      {(state.status === 'invalid' || state.status === 'unsupported-version') && (
        <EmptyState
          title={t('fittingShare.invalidTitle')}
          hint={t('fittingShare.invalidHint')}
          className="py-10"
        />
      )}

      {state.status === 'ready' && (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <div className="flex min-w-0 flex-col gap-4 lg:w-[30rem] lg:shrink-0">
              <FittingRing
                fitting={state.fitting}
                stats={stats}
                moduleResults={stats?.modules ?? null}
                hardpointsUsed={hardpoints.used}
                hardpointKindOf={hardpoints.kindOf}
                typeName={typeName ?? ((typeId) => `#${typeId}`)}
              />
              {typeName !== null && (
                <FittingModuleList
                  fitting={state.fitting}
                  typeName={typeName}
                  title={t('fittingShare.moduleListTitle')}
                />
              )}
            </div>
            <div className="min-w-0 lg:min-w-80 lg:flex-1">
              <FittingStatsSections
                abyssal={{
                  hullGroupId: shipGroupId,
                  compare: compareWeather,
                  cargo: state.fitting.cargo,
                }}
                statsWeatherTypeId={statsWeatherTypeId}
                stats={stats}
                statsProgress={statsProgress}
                statsError={statsError}
                onRetry={retry}
                price={price}
                typeName={typeName ?? ((typeId) => `#${typeId}`)}
                damageProfiles={damageProfiles}
                targetProfiles={targetProfiles}
              />
            </div>
          </div>
        </>
      )}
    </ShareShell>
  );
}
