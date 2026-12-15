import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { Disclosure, IconButton, Radio, SlideOver, Spinner } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { selectedRowClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { DrawerResizeHandle } from '@/components/ui/DrawerResizeHandle';
import { usePortalContainer } from '@/components/ui/portalContainer';
import { Close } from '@/components/ui/icons';
import { useDrawerResize } from '@/components/ui/useDrawerResize';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import { useOverlayHistory } from '@/lib/useOverlayHistory';
import { SHIP_BACKGROUNDS, type ShipBackground } from './shipBackground';
import { useAppearanceFold } from './useAppearanceFold';

const DRAWER_CLASS = {
  page: 'fixed bottom-[var(--bottom-action-clearance)] z-30',
  view: 'absolute bottom-0 z-10 pb-[env(safe-area-inset-bottom)]',
} as const;

interface AppearanceBackground {
  current: ShipBackground;
  onPick: (background: ShipBackground) => void;
}

interface ShipAppearancePanelProps {
  open: boolean;
  onClose: () => void;
  name: string;
  skins: readonly SkinChoice[];
  current: number | null;
  onPick: (materialSetId: number | null) => void;
  wearing: boolean;
  background?: AppearanceBackground;
  placement: keyof typeof DRAWER_CLASS;
}

export function ShipAppearancePanel({
  open,
  onClose,
  name,
  placement,
  background,
  ...list
}: ShipAppearancePanelProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const title = t(background ? 'fittings.ring.appearance' : 'fittings.ring.shipSkin');
  const body = <AppearanceBody {...list} background={background} />;
  if (phone)
    return (
      <SkinDrawer open={open} onClose={onClose} title={title} name={name} placement={placement}>
        {body}
      </SkinDrawer>
    );
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={title}
      subtitle={name}
      className={placement === 'view' ? 'md:top-[calc(2.75rem+1px)]' : undefined}
    >
      {body}
    </SlideOver>
  );
}

function AppearanceBody({
  skins,
  current,
  onPick,
  wearing,
  background,
}: Omit<ShipAppearancePanelProps, 'open' | 'onClose' | 'name' | 'placement'>) {
  const { t } = useTranslation();
  const backgroundFold = useAppearanceFold('background');
  const skinFold = useAppearanceFold('skin');
  const skinList = skins.length > 0 && (
    <SkinList skins={skins} current={current} onPick={onPick} wearing={wearing} />
  );
  if (!background) return skinList;
  const skinName = skins.find((skin) => skin.materialSetId === current)?.name;
  return (
    <div className="space-y-2">
      <Disclosure
        label={t('fittings.ring.background')}
        trailing={t(`fittings.ring.backgrounds.${background.current}`)}
        expanded={!backgroundFold.folded}
        onToggle={backgroundFold.toggle}
      >
        <BackgroundList current={background.current} onPick={background.onPick} />
      </Disclosure>
      {skinList && (
        <Disclosure
          label={t('fittings.ring.shipSkin')}
          trailing={skinName ?? t('fittings.ring.defaultSkin')}
          expanded={!skinFold.folded}
          onToggle={skinFold.toggle}
        >
          {skinList}
        </Disclosure>
      )}
    </div>
  );
}

interface ChoiceRow<T> {
  key: string | number;
  id: T;
  label: string;
}

function ChoiceList<T>({
  rows,
  current,
  onPick,
  label,
  disabled = false,
}: {
  rows: readonly ChoiceRow<T>[];
  current: T;
  onPick: (id: T) => void;
  label: string;
  disabled?: boolean;
}) {
  const group = useId();
  return (
    <DividedList as="ul" role="radiogroup" aria-label={label} aria-busy={disabled || undefined}>
      {rows.map(({ key, id, label: text }) => {
        const on = id === current;
        return (
          <li key={key}>
            <label
              className={cx(
                'flex items-center gap-2 border-l-2 border-transparent px-2 py-1.5 text-sm',
                disabled ? 'cursor-default' : 'cursor-pointer',
                tappableRowClassName,
                on && selectedRowClassName
              )}
            >
              <Radio name={group} checked={on} disabled={disabled} onChange={() => onPick(id)} />
              <span className="dt-primary min-w-0 flex-1 truncate">{text}</span>
            </label>
          </li>
        );
      })}
    </DividedList>
  );
}

function BackgroundList({
  current,
  onPick,
}: {
  current: ShipBackground;
  onPick: (background: ShipBackground) => void;
}) {
  const { t } = useTranslation();
  const rows = SHIP_BACKGROUNDS.map((id) => ({
    key: id,
    id,
    label: t(`fittings.ring.backgrounds.${id}`),
  }));
  return (
    <ChoiceList
      rows={rows}
      current={current}
      onPick={onPick}
      label={t('fittings.ring.background')}
    />
  );
}

function SkinList({
  skins,
  current,
  onPick,
  wearing,
}: Pick<ShipAppearancePanelProps, 'skins' | 'current' | 'onPick' | 'wearing'>) {
  const { t } = useTranslation();
  const rows = [
    { key: 'default', id: null, label: t('fittings.ring.defaultSkin') },
    ...skins.map((skin) => ({ key: skin.skinId, id: skin.materialSetId, label: skin.name })),
  ];
  return (
    <div className="relative">
      <ChoiceList
        rows={rows}
        current={current}
        onPick={onPick}
        label={t('fittings.ring.shipSkin')}
        disabled={wearing}
      />
      {wearing && (
        <div className="absolute inset-0 bg-panel/70">
          <div className="sticky top-24 flex justify-center">
            <Spinner size="md" showLabel label={t('common.loadingEllipsis')} />
          </div>
        </div>
      )}
    </div>
  );
}

function SkinDrawer({
  open,
  onClose,
  title,
  name,
  placement,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  name: string;
  placement: keyof typeof DRAWER_CLASS;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const container = usePortalContainer();
  useOverlayHistory(open, onClose);
  const resize = useDrawerResize({
    min: 120,
    initial: 280,
    step: 24,
    maxFraction: 0.6,
    onDismiss: onClose,
    enabled: open,
  });
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const drawer = (
    <section
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      style={resize.style}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      className={cx(
        'motion-rise-full inset-x-0 flex flex-col rounded-t-md border-t border-line bg-panel shadow-2xl outline-none',
        DRAWER_CLASS[placement]
      )}
    >
      <DrawerResizeHandle
        resize={resize}
        label={t('fittings.ring.resizeSkins')}
        className="rounded-t-md"
      />
      <div
        {...resize.dragProps}
        className="flex shrink-0 touch-none items-center justify-between gap-2 px-3 pb-2"
      >
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-text-dim">{name}</p>
        </div>
        <IconButton icon={<Close />} label={t('common.close')} onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">{children}</div>
    </section>
  );
  return placement === 'page' ? createPortal(drawer, container ?? document.body) : drawer;
}
