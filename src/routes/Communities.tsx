import { useEffect, useRef, useState } from 'react';
import { InlineError } from '@/components/ui/InlineError';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { rememberCommunityAdmin } from '@/features/communities/communityAlertEntries';
import { rememberCommunityWatch } from '@/features/communities/requestBadge';
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  RowCaret,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  CachedNotice,
  NeedsConnection,
} from '@/components/ui';
import {
  focusRingClassName,
  rowInteractiveClassName,
  selectedRowClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { db } from '@/db';
import { CommunityDetail } from '@/features/communities/CommunityDetail';
import { Pill } from '@/components/ui/Pill';
import { communityInitials } from '@/features/communities/communityInitials';
import { INVITES_TAB_PARAM, MINE_VIEW_PARAM } from '@/features/communities/communityTabs';
import { ALL_COMMUNITIES_PARAM } from '@/features/communities/communityUrl';
import { CreateCommunityDialog } from '@/features/communities/CreateCommunityDialog';
import {
  isCommunityAdmin,
  loadMyCommunities,
  type CommunitySummary,
} from '@/features/communities/communityStore';
import { loadWithSnapshot, pruneCommunitySnapshots } from '@/features/communities/communityCache';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useReconnectCount } from '@/stores/network';

const ALL = '__all';

export function Communities() {
  const { t } = useTranslation();
  const hydrated = useActiveCharacter((s) => s.hydrated);
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const character = useLiveQuery(
    () => (characterId === null ? undefined : db.characters.get(characterId)),
    [characterId]
  );
  const [params, setParams] = useSearchParams();
  const [loaded, setLoaded] = useState<{
    characterId: number;
    list: CommunitySummary[];
    cached: boolean;
  } | null>(null);
  const communities = loaded && loaded.characterId === characterId ? loaded.list : null;
  const cached = loaded?.characterId === characterId && loaded.cached;
  const [failedFor, setFailedFor] = useState<number | null>(null);
  const failed = failedFor === characterId;
  const [creating, setCreating] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const scrollToDetail = useRef(false);

  const [reload, setReload] = useState(0);
  const refresh = () => setReload((n) => n + 1);
  const reconnects = useReconnectCount();

  useEffect(() => {
    if (characterId === null) return;
    let cancelled = false;
    (async () => {
      try {
        const { value: list, cached } = await loadWithSnapshot({
          characterId,
          kind: 'list',
          live: () => loadMyCommunities(characterId),
        });
        if (!cached) {
          void rememberCommunityAdmin(characterId, list).catch(() => {});
          void rememberCommunityWatch(characterId, list).catch(() => {});
          void pruneCommunitySnapshots(
            characterId,
            list.map((community) => community.id)
          );
        }
        if (cancelled) return;
        setLoaded({ characterId, list, cached });
        setFailedFor(null);
      } catch {
        if (!cancelled) setFailedFor(characterId);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [characterId, reload, reconnects]);

  const openId = params.get('community');
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (!scrollToDetail.current) return;
    scrollToDetail.current = false;
    detailRef.current?.scrollIntoView?.({
      block: 'start',
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [openId, reduced]);

  const legacyInvites = params.get('tab') === INVITES_TAB_PARAM;
  const shownId = openId ?? (communities?.length === 1 ? communities[0].id : null);
  const openShown = communities?.some((community) => community.id === shownId) ?? false;
  useEffect(() => {
    if (!legacyInvites || !openShown) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('tab');
        return next;
      },
      { replace: true }
    );
  }, [legacyInvites, openShown, setParams]);

  if (!hydrated) return <Spinner label={t('communities.loading')} />;
  if (characterId === null) return <Navigate to="/characters" replace />;

  const soleId = communities?.length === 1 ? communities[0].id : null;
  const selectedId = params.get('community') ?? soleId;
  const selected = communities?.find((community) => community.id === selectedId) ?? null;
  const tabParam = params.get('tab');
  const initialSharing = params.get('view') === MINE_VIEW_PARAM;
  const open = (id: string | null) =>
    setParams({ community: id ?? ALL_COMMUNITIES_PARAM }, { replace: true });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={t('communities.title')}
        actions={
          <NeedsConnection>
            <Button
              variant={communities?.length === 0 ? 'primary' : 'ghost'}
              aria-label={t('communities.createLabel')}
              onClick={() => setCreating(true)}
            >
              {t('communities.create')}
            </Button>
          </NeedsConnection>
        }
      />
      {!selected && <p className="text-xs text-text-dim">{t('communities.intro')}</p>}

      {cached && (
        <div className="flex flex-wrap items-center gap-2">
          <CachedNotice fetchedAt={null} />
          <Button size="sm" onClick={refresh}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {failed && selected && <InlineError>{t('communities.loadFailed')}</InlineError>}
      {selected && communities ? (
        communities.length === 1 ? (
          <Button size="sm" variant="ghost" className="self-start" onClick={() => open(null)}>
            {t('communities.allCommunities')}
          </Button>
        ) : (
          <Select
            value={selected.id}
            onValueChange={(id) => {
              open(id === ALL ? null : id);
              scrollToDetail.current = id !== ALL && id !== selected.id;
            }}
          >
            <SelectTrigger aria-label={t('communities.switch')} className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {communities.map((community) => (
                <SelectItem key={community.id} value={community.id}>
                  {community.name}
                </SelectItem>
              ))}
              <SelectItem value={ALL}>{t('communities.allCommunities')}</SelectItem>
            </SelectContent>
          </Select>
        )
      ) : (
        <Panel title={t('communities.yourCommunities')}>
          {failed ? (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="min-w-0 flex-1 text-xs text-danger">
                {t('communities.loadFailed')}
              </p>
              <Button size="sm" onClick={refresh}>
                {t('common.retry')}
              </Button>
            </div>
          ) : communities === null ? (
            <Spinner label={t('communities.loading')} />
          ) : communities.length === 0 ? (
            <EmptyState title={t('communities.empty')} hint={t('communities.emptyHint')} />
          ) : (
            <ul className="divide-y divide-line">
              {communities.map((community) => (
                <li key={community.id}>
                  <button
                    type="button"
                    className={`group flex w-full items-center gap-2.5 px-1 py-1.5 text-left text-xs ${community.id === selected?.id ? selectedRowClassName : rowInteractiveClassName} ${tappableRowClassName} ${focusRingClassName} focus-visible:-outline-offset-2`}
                    aria-current={community.id === selected?.id ? 'true' : undefined}
                    onClick={() => {
                      scrollToDetail.current = community.id !== selected?.id;
                      open(community.id);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-8 shrink-0 place-items-center rounded-xs border border-line bg-panel-2 text-[0.6875rem] font-semibold text-text-dim"
                    >
                      {communityInitials(community.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{community.name}</span>
                      <span className="block text-text-dim">
                        {t('communities.memberCount', { count: community.memberCount })}
                      </span>
                    </span>
                    {isCommunityAdmin(community, characterId) && (
                      <Pill className="shrink-0">{t('communities.adminBadge')}</Pill>
                    )}
                    <RowCaret />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {selected && (
        <div ref={detailRef} className="scroll-mt-4">
          <CommunityDetail
            key={`${characterId}:${selected.id}`}
            community={selected}
            initialSharing={initialSharing}
            initialPanel={tabParam === INVITES_TAB_PARAM ? 'invites' : undefined}
            characterId={characterId}
            onChanged={() => refresh()}
            onPatch={(patch) =>
              setLoaded(
                (prev) =>
                  prev && {
                    ...prev,
                    list: prev.list.map((community) =>
                      community.id === selected.id ? { ...community, ...patch } : community
                    ),
                  }
              )
            }
            onGone={() => {
              open(null);
              refresh();
            }}
          />
        </div>
      )}

      <CreateCommunityDialog
        open={creating}
        characterId={characterId}
        characterName={character?.name ?? ''}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          open(id);
          refresh();
        }}
      />
    </div>
  );
}
