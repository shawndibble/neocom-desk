import { useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { IconButton, SlideOver } from '@/components/ui';
import { DrawerResizeHandle } from '@/components/ui/DrawerResizeHandle';
import * as Icon from '@/components/ui/icons';
import { useDrawerResize } from '@/components/ui/useDrawerResize';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { PlaceLink } from '@/features/entities/EntityLink';
import { cx } from '@/lib/cx';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import { PANEL_SECTIONS } from './registry';
import { SIDE_PANEL_WIDTH } from './sidePanelWidth';
import { SystemMoreMenu } from './SystemMoreMenu';
import type { PanelSectionProps } from './types';
import { useStarMap } from '../starMapContext';

const SHEET_MIN_PX = 120;
const SHEET_INITIAL_PX = 280;
const SHEET_STEP_PX = 24;
const SHEET_MAX_FRACTION = 0.8;
const MAP_LEFT_VISIBLE_PX = 48;

const PLACEMENT_CLASS = {
  map: 'absolute bottom-0 z-10',
  page: 'fixed bottom-[var(--bottom-action-clearance)] z-30 md:bottom-0 md:pb-[env(safe-area-inset-bottom)]',
} as const;

interface PanelProps extends Omit<PanelSectionProps, 'system'> {
  system: MapSystem | null;
  onClose: () => void;
  sections?: readonly ComponentType<PanelSectionProps>[];
}

function SystemSubtitle({ system, model }: { system: MapSystem; model: StarMapModel }) {
  return (
    <>
      <SecurityStatus security={system.security} /> {model.regionName(system.regionId)} ·{' '}
      {model.constellationName(system.constellationId)}
    </>
  );
}

function SystemPanelBody({
  sections = PANEL_SECTIONS,
  ...props
}: PanelSectionProps & { sections?: readonly ComponentType<PanelSectionProps>[] }) {
  return (
    <div className="space-y-4">
      {sections.map((Section, i) => (
        <Section key={i} {...props} />
      ))}
    </div>
  );
}

export function SystemSlideOver({ system, onClose, sections, ...rest }: PanelProps) {
  const { model } = rest;
  return (
    <SlideOver
      open={system !== null}
      onClose={onClose}
      title={system && <PlaceLink id={system.id}>{system.name}</PlaceLink>}
      subtitle={system && <SystemSubtitle system={system} model={model} />}
      actions={system && !sections && <SystemMoreMenu key={system.id} system={system} />}
      closeOnBack={false}
      contentKey={system?.id}
      maxWidthClassName={SIDE_PANEL_WIDTH}
    >
      {system && <SystemPanelBody system={system} sections={sections} {...rest} />}
    </SlideOver>
  );
}

interface DrawerProps extends PanelProps {
  placement?: keyof typeof PLACEMENT_CLASS;
}

export function SystemDrawer({
  system,
  onClose,
  sections,
  placement = 'map',
  ...rest
}: DrawerProps) {
  const { t } = useTranslation();
  const { model } = rest;
  const { setBottomCover } = useStarMap();
  const sheetRef = useRef<HTMLElement>(null);
  const open = system !== null;
  const [mapPx, setMapPx] = useState<number | null>(null);
  useObservedMeasure(
    () => {
      const parent = placement === 'map' ? sheetRef.current?.offsetParent : null;
      return parent ? [parent] : null;
    },
    () => setMapPx(sheetRef.current?.offsetParent?.clientHeight ?? null),
    [placement, open],
    { layout: true }
  );
  const resize = useDrawerResize({
    min: SHEET_MIN_PX,
    initial: SHEET_INITIAL_PX,
    step: SHEET_STEP_PX,
    maxFraction: SHEET_MAX_FRACTION,
    maxPx: mapPx === null ? undefined : mapPx - MAP_LEFT_VISIBLE_PX,
    onDismiss: onClose,
    enabled: system !== null,
  });
  const settled = !resize.dragging;
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (!open || !el) return;
    setBottomCover({ el, settled: true });
    return () => setBottomCover(null);
  }, [open, setBottomCover]);
  useLayoutEffect(() => {
    const el = sheetRef.current;
    if (open && el) setBottomCover({ el, settled });
  }, [open, settled, setBottomCover]);
  if (!system) return null;
  return (
    <section
      ref={sheetRef}
      aria-label={system.name}
      style={resize.style}
      className={cx(
        'inset-x-0 flex flex-col rounded-t-md border-t border-line bg-panel shadow-2xl',
        PLACEMENT_CLASS[placement]
      )}
    >
      <DrawerResizeHandle
        resize={resize}
        label={t('travel.starMap.resizePanel')}
        className="rounded-t-md"
      />
      <div
        {...resize.dragProps}
        className="flex shrink-0 touch-none items-start justify-between gap-2 px-4 pb-3"
      >
        <div>
          <h2 className="text-base font-semibold">
            <PlaceLink id={system.id}>{system.name}</PlaceLink>
          </h2>
          <p className="text-xs text-text-dim">
            <SystemSubtitle system={system} model={model} />
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!sections && <SystemMoreMenu key={system.id} system={system} />}
          <IconButton size="md" icon={<Icon.Close />} label={t('common.close')} onClick={onClose} />
        </div>
      </div>
      <div key={system.id} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <SystemPanelBody system={system} sections={sections} {...rest} />
      </div>
    </section>
  );
}
