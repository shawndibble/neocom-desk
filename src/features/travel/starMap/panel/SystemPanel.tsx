import { useEffect, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { IconButton, SlideOver } from '@/components/ui';
import {
  focusRingInsetClassName,
  grabberClassName,
  resizeHandleTouchClassName,
} from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { useDrawerResize } from '@/components/ui/useDrawerResize';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { PlaceLink } from '@/features/entities/EntityLink';
import { PANEL_SECTIONS } from './registry';
import { SIDE_PANEL_WIDTH } from './sidePanelWidth';
import { SystemMoreMenu } from './SystemMoreMenu';
import type { PanelSectionProps } from './types';
import { useStarMap } from '../starMapContext';
import { cx } from '@/lib/cx';

const SHEET_MIN_PX = 120;
const SHEET_INITIAL_PX = 280;
const SHEET_STEP_PX = 24;
const SHEET_MAX_FRACTION = 0.85;
const MAP_LEFT_VISIBLE_PX = 48;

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

export function SystemDrawer({ system, onClose, sections, ...rest }: PanelProps) {
  const { t } = useTranslation();
  const { model } = rest;
  const { height: mapHeight, setBottomCover } = useStarMap();
  const resize = useDrawerResize({
    min: SHEET_MIN_PX,
    initial: SHEET_INITIAL_PX,
    step: SHEET_STEP_PX,
    maxFraction: SHEET_MAX_FRACTION,
    maxPx: mapHeight > 0 ? mapHeight - MAP_LEFT_VISIBLE_PX : Infinity,
    onDismiss: onClose,
    enabled: system !== null,
  });
  const open = system !== null;
  useEffect(() => {
    if (!open) return;
    setBottomCover(resize.height);
    return () => setBottomCover(null);
  }, [open, resize.height, setBottomCover]);
  if (!system) return null;
  return (
    <section
      aria-label={system.name}
      style={resize.style}
      className="absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-md border-t border-line bg-panel shadow-2xl"
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={t('travel.starMap.resizePanel')}
        aria-valuenow={resize.height}
        aria-valuemin={SHEET_MIN_PX}
        aria-valuemax={resize.max}
        tabIndex={0}
        {...resize.dragProps}
        onKeyDown={resize.onKeyDown}
        className={cx(
          'flex h-5 shrink-0 cursor-row-resize touch-none items-center justify-center rounded-t-md',
          focusRingInsetClassName,
          resizeHandleTouchClassName
        )}
      >
        <span aria-hidden="true" className={grabberClassName} />
      </div>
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
