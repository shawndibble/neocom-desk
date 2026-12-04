import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { SecurityStatus } from '@/components/SecurityStatus';
import { IconButton, SlideOver } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { PlaceLink } from '@/features/entities/EntityLink';
import { PANEL_SECTIONS } from './registry';
import { SIDE_PANEL_WIDTH } from './sidePanelWidth';
import { SystemMoreMenu } from './SystemMoreMenu';
import type { PanelSectionProps } from './types';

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
  if (!system) return null;
  return (
    <section
      key={system.id}
      aria-label={system.name}
      className="absolute inset-x-0 bottom-0 z-10 h-1/2 overflow-y-auto overscroll-contain rounded-t-md border-t border-line bg-panel px-4 pt-3 pb-4 shadow-2xl"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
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
      <SystemPanelBody system={system} sections={sections} {...rest} />
    </section>
  );
}
