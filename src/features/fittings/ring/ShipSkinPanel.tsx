import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { IconButton, Radio, SlideOver } from '@/components/ui';
import { DividedList } from '@/components/ui/DividedList';
import { selectedRowClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { DrawerResizeHandle } from '@/components/ui/DrawerResizeHandle';
import { usePortalContainer } from '@/components/ui/portalContainer';
import { Close } from '@/components/ui/icons';
import { useDrawerResize } from '@/components/ui/useDrawerResize';
import { cx } from '@/lib/cx';
import { useIsPhone } from '@/lib/useIsPhone';
import { useOverlayHistory } from '@/lib/useOverlayHistory';

const DRAWER_CLASS = {
  page: 'fixed bottom-[var(--bottom-action-clearance)] z-30',
  view: 'absolute bottom-0 z-10 pb-[env(safe-area-inset-bottom)]',
} as const;

interface ShipSkinPanelProps {
  open: boolean;
  onClose: () => void;
  name: string;
  skins: readonly SkinChoice[];
  current: number | null;
  onPick: (materialSetId: number | null) => void;
  placement: keyof typeof DRAWER_CLASS;
}

export function ShipSkinPanel({ open, onClose, name, placement, ...list }: ShipSkinPanelProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const title = t('fittings.ring.shipSkin');
  if (phone)
    return (
      <SkinDrawer open={open} onClose={onClose} title={title} name={name} placement={placement}>
        <SkinList {...list} />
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
      <SkinList {...list} />
    </SlideOver>
  );
}

function SkinList({
  skins,
  current,
  onPick,
}: Pick<ShipSkinPanelProps, 'skins' | 'current' | 'onPick'>) {
  const { t } = useTranslation();
  const group = useId();
  const rows = [
    { key: 'default', id: null, label: t('fittings.ring.defaultSkin') },
    ...skins.map((skin) => ({ key: skin.skinId, id: skin.materialSetId, label: skin.name })),
  ];
  return (
    <DividedList as="ul" role="radiogroup" aria-label={t('fittings.ring.shipSkin')}>
      {rows.map(({ key, id, label }) => {
        const on = id === current;
        return (
          <li key={key}>
            <label
              className={cx(
                'flex cursor-pointer items-center gap-2 border-l-2 border-transparent px-2 py-1.5 text-sm',
                tappableRowClassName,
                on && selectedRowClassName
              )}
            >
              <Radio name={group} checked={on} onChange={() => onPick(id)} />
              <span className="dt-primary min-w-0 flex-1 truncate">{label}</span>
            </label>
          </li>
        );
      })}
    </DividedList>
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
