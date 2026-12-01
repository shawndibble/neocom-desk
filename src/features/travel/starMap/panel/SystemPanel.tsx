import { useTranslation } from 'react-i18next';
import { IconButton, SlideOver } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { securityStatusColor, shownSecurity } from '@/engine/securityStatus';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { PANEL_SECTIONS } from './registry';

interface PanelProps {
  system: MapSystem | null;
  model: StarMapModel;
  onClose: () => void;
}

function SystemSubtitle({ system, model }: { system: MapSystem; model: StarMapModel }) {
  return (
    <>
      <span
        className="font-semibold tabular-nums"
        style={{ color: securityStatusColor(system.security) }}
      >
        {shownSecurity(system.security).toFixed(1)}
      </span>{' '}
      {model.regionName(system.regionId)} · {model.constellationName(system.constellationId)}
    </>
  );
}

function SystemPanelBody({ system, model }: { system: MapSystem; model: StarMapModel }) {
  return (
    <div className="space-y-4">
      {PANEL_SECTIONS.map((Section, i) => (
        <Section key={i} system={system} model={model} />
      ))}
    </div>
  );
}

export function SystemSlideOver({ system, model, onClose }: PanelProps) {
  return (
    <SlideOver
      open={system !== null}
      onClose={onClose}
      title={system?.name ?? ''}
      subtitle={system && <SystemSubtitle system={system} model={model} />}
      closeOnBack={false}
      contentKey={system?.id}
    >
      {system && <SystemPanelBody system={system} model={model} />}
    </SlideOver>
  );
}

export function SystemDrawer({ system, model, onClose }: PanelProps) {
  const { t } = useTranslation();
  if (!system) return null;
  return (
    <section
      aria-label={system.name}
      className="absolute inset-x-0 bottom-0 z-10 h-1/2 overflow-y-auto overscroll-contain rounded-t-md border-t border-line bg-panel px-4 pt-3 pb-4 shadow-2xl"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{system.name}</h2>
          <p className="text-xs text-text-dim">
            <SystemSubtitle system={system} model={model} />
          </p>
        </div>
        <IconButton size="md" icon={<Icon.Close />} label={t('common.close')} onClick={onClose} />
      </div>
      <SystemPanelBody system={system} model={model} />
    </section>
  );
}
