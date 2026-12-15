import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, Modal } from '@/components/ui';
import { Download, Fullscreen, ShipSkin, Warp } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { downloadBlob, safeFileName } from '@/lib/download';
import { OutcomeNote } from '@/components/OutcomeNote';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { useIsPhone } from '@/lib/useIsPhone';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import type { ShipView, SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { loadHologram } from './hologramRuntime';
import type { TacticalModeKind } from '@/engine/fittings/tacticalModes';
import type { FittingModule } from '@/engine/fittings/types';
import { MAX_SLOTS_PER_CATEGORY } from '@/engine/fittings/fittingShare';
import { ShipRender } from './Readout';
import { ShipAppearancePanel } from './ShipAppearancePanel';
import { useShipBackground } from './useShipBackground';

type Status = 'loading' | 'shown' | 'failed';

const skinKey = (typeId: number) => `shipSkin.${typeId}`;

function readSkin(typeId: number): number | null {
  const id = Number(readLocal(skinKey(typeId)) ?? NaN);
  return Number.isSafeInteger(id) ? id : null;
}

const CONTROLS_CLASS =
  'flex gap-1 opacity-0 motion-safe:transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100 [@media(hover:none)]:opacity-100';

const highSlotTypes = (modules: readonly FittingModule[]) => {
  const slots: (number | null)[] = [];
  for (const { slot, slotIndex, typeId } of modules)
    if (slot === 'high' && slotIndex < MAX_SLOTS_PER_CATEGORY) slots[slotIndex] = typeId;
  return Array.from(slots, (typeId) => typeId ?? null);
};

const subsystemTypes = (modules: readonly FittingModule[]) =>
  modules.filter(({ slot }) => slot === 'subsystem').map(({ typeId }) => typeId);

export function ShipHologram({
  typeId,
  name,
  compact = false,
  stance,
  modules = [],
}: {
  typeId: number;
  name: string;
  compact?: boolean;
  stance?: TacticalModeKind;
  modules?: readonly FittingModule[];
}) {
  const { t } = useTranslation();
  const holder = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [fullHost, setFullHost] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const shownShip = useRef<ShipView | null>(null);
  const expandedNow = useRef(false);
  const stanceNow = useRef(stance);
  const highSlotsKey = JSON.stringify(highSlotTypes(modules));
  const highSlotsNow = useRef<(number | null)[]>(JSON.parse(highSlotsKey));
  const subsystemsKey = JSON.stringify(subsystemTypes(modules));
  const subsystemsNow = useRef<number[]>(JSON.parse(subsystemsKey));
  const [warp, setWarp] = useState(false);
  const [warpable, setWarpable] = useState<number | null>(null);
  const canWarp = warpable === typeId;
  const [skinChoices, setSkinChoices] = useState<{ typeId: number; list: SkinChoice[] } | null>(
    null
  );
  const skins = skinChoices?.typeId === typeId ? skinChoices.list : [];
  const [picked, setPicked] = useState<{ typeId: number; skin: number | null } | null>(null);
  const wanted = picked?.typeId === typeId ? picked.skin : readSkin(typeId);
  const skin = skins.some((choice) => choice.materialSetId === wanted) ? wanted : null;
  const pickedNow = useRef(picked);
  const [skinOpen, setSkinOpen] = useState(false);
  const [wearing, setWearing] = useState(false);
  const wearRequest = useRef(0);
  const phone = useIsPhone();
  const [seenPhone, setSeenPhone] = useState(phone);
  if (seenPhone !== phone) {
    setSeenPhone(phone);
    setSkinOpen(false);
  }
  const { background, pick: pickBackground, ready: backgroundReady } = useShipBackground(typeId);
  const [pngFailed, setPngFailed] = useState(false);
  const backgroundNow = useRef(background);
  const warpNow = useRef(warp);
  const reducedMotion = usePrefersReducedMotion();
  const animate = useRef(!reducedMotion);
  useEffect(() => {
    animate.current = !reducedMotion;
  }, [reducedMotion]);
  const [status, setStatus] = useState<Status>(
    typeof WebGL2RenderingContext === 'undefined' ? 'failed' : 'loading'
  );
  const unavailable = status === 'failed';
  const open = expanded && !unavailable;

  useEffect(() => {
    stanceNow.current = stance;
    if (stance) shownShip.current?.setStance(stance, animate.current);
  }, [stance]);

  useEffect(() => {
    const slots: (number | null)[] = JSON.parse(highSlotsKey);
    highSlotsNow.current = slots;
    shownShip.current?.setHighSlots(slots);
  }, [highSlotsKey]);

  useEffect(() => {
    const ids: number[] = JSON.parse(subsystemsKey);
    subsystemsNow.current = ids;
    shownShip.current?.setSubsystems(ids);
  }, [subsystemsKey]);

  useEffect(
    () => () => {
      warpNow.current = false;
      setWarp(false);
      setSkinOpen(false);
    },
    [typeId]
  );

  useEffect(() => {
    backgroundNow.current = background;
    shownShip.current?.setBackground(background);
  }, [background]);

  useEffect(() => {
    warpNow.current = warp;
    shownShip.current?.setWarp(warp, animate.current);
  }, [warp]);

  useEffect(() => {
    const host = holder.current;
    if (!host || unavailable || !backgroundReady) return;
    const drawn = document.createElement('canvas');
    drawn.className = 'block h-full w-full cursor-grab active:cursor-grabbing';
    host.append(drawn);
    setCanvas(drawn);
    const controller = new AbortController();
    const { signal } = controller;
    const sentHighSlots = highSlotsNow.current;
    const sentSubsystems = subsystemsNow.current;
    const sentBackground = backgroundNow.current;
    loadHologram()
      .then((hologram) =>
        Promise.all([
          hologram.show(drawn, typeId, {
            signal,
            stance: stanceNow.current,
            warp: warpNow.current,
            highSlots: sentHighSlots,
            subsystems: sentSubsystems,
            animate: animate.current,
            glide: false,
            compact,
            background: sentBackground,
            onLost: () => setStatus('failed'),
            skin: pickedNow.current?.typeId === typeId ? pickedNow.current.skin : readSkin(typeId),
          }),
          hologram.hasWarp(typeId).catch(() => false),
          hologram.skinsFor(typeId).catch(() => []),
        ])
      )
      .then(([shown, hasWarp, list]) => {
        if (signal.aborted) return;
        shownShip.current = shown;
        setWarpable(hasWarp ? typeId : null);
        setSkinChoices({ typeId, list });
        setStatus('shown');
        if (stanceNow.current) shown.setStance(stanceNow.current, false);
        if (warpNow.current) shown.setWarp(true, false);
        if (highSlotsNow.current !== sentHighSlots) shown.setHighSlots(highSlotsNow.current);
        if (subsystemsNow.current !== sentSubsystems) shown.setSubsystems(subsystemsNow.current);
        if (backgroundNow.current !== sentBackground) shown.setBackground(backgroundNow.current);
        if (expandedNow.current) shown.setExpanded(true);
      })
      .catch(() => {
        if (!signal.aborted) setStatus((now) => (now === 'shown' ? now : 'failed'));
      });
    return () => {
      controller.abort();
      shownShip.current = null;
      drawn.remove();
      setCanvas(null);
    };
  }, [typeId, unavailable, compact, backgroundReady]);

  useEffect(() => {
    expandedNow.current = open;
    shownShip.current?.setExpanded(open);
    const home = holder.current;
    if (!canvas || !home) return;
    if (open && fullHost) fullHost.append(canvas);
    else home.append(canvas);
  }, [canvas, open, fullHost]);

  const held = useRef<Animation[]>([]);
  const sweep = (reverse: boolean, done?: () => void) => {
    const home = holder.current?.getBoundingClientRect();
    const dialog = fullHost?.closest('dialog');
    if (!home || !fullHost || !dialog || reducedMotion || typeof dialog.animate !== 'function') {
      done?.();
      return;
    }
    const [cx, cy] = [home.left + home.width / 2, home.top + home.height / 2];
    const at = `at ${cx}px ${cy}px`;
    const from = `circle(${Math.min(home.width, home.height) / 2}px ${at})`;
    const to = `circle(${Math.hypot(window.innerWidth, window.innerHeight)}px ${at})`;
    const full = fullHost.getBoundingClientRect();
    const small = `translate(${cx - full.left - full.width / 2}px, ${cy - full.top - full.height / 2}px) scale(${home.height / full.height})`;
    const timing: KeyframeAnimationOptions = {
      duration: reverse ? 380 : 560,
      easing: reverse ? 'cubic-bezier(0.32, 0.72, 0, 1)' : 'cubic-bezier(0.45, 0, 0.2, 1)',
      fill: reverse ? 'forwards' : 'none',
    };
    held.current.forEach((run) => run.cancel());
    const runs = [
      dialog.animate({ clipPath: reverse ? [to, from] : [from, to] }, timing),
      fullHost.animate({ transform: reverse ? ['none', small] : [small, 'none'] }, timing),
    ];
    held.current = reverse ? runs : [];
    if (done) runs[0].onfinish = done;
  };
  const closing = useRef(false);
  const collapse = () => {
    if (closing.current) return;
    closing.current = true;
    setSkinOpen(false);
    sweep(true, () => {
      closing.current = false;
      setExpanded(false);
    });
  };
  useLayoutEffect(() => {
    if (open && fullHost) sweep(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fullHost]);

  const pickSkin = (materialSetId: number | null) => {
    pickedNow.current = { typeId, skin: materialSetId };
    setPicked(pickedNow.current);
    if (materialSetId === null) removeLocal(skinKey(typeId));
    else writeLocal(skinKey(typeId), String(materialSetId));
    const request = shownShip.current?.setSkin(materialSetId);
    if (!request) return;
    const token = ++wearRequest.current;
    setWearing(true);
    void request.then(() => {
      if (token === wearRequest.current) setWearing(false);
    });
  };

  const savePng = () => {
    setPngFailed(false);
    shownShip.current
      ?.capture()
      .then((blob) => downloadBlob(`${safeFileName(name, 'ship')}.png`, blob))
      .catch(() => setPngFailed(true));
  };

  if (unavailable) return <ShipRender typeId={typeId} />;
  const skinButton = (size: 'sm' | 'md', appearance: boolean) =>
    (appearance || skins.length > 0) && (
      <IconButton
        icon={<ShipSkin />}
        label={t(appearance ? 'fittings.ring.appearance' : 'fittings.ring.shipSkin')}
        size={size}
        aria-haspopup="dialog"
        aria-expanded={skinOpen}
        className="bg-bg/70"
        onClick={() => setSkinOpen(true)}
      />
    );
  const appearanceIn = (placement: 'page' | 'view') => placement === 'view' || phone;
  const skinPanel = (placement: 'page' | 'view') => (
    <ShipAppearancePanel
      open={skinOpen}
      onClose={() => setSkinOpen(false)}
      name={name}
      skins={skins}
      current={skin}
      onPick={pickSkin}
      wearing={wearing}
      background={
        appearanceIn(placement) ? { current: background, onPick: pickBackground } : undefined
      }
      placement={placement}
    />
  );
  const warpButton = (size: 'sm' | 'md') => (
    <IconButton
      icon={<Warp />}
      label={t('fittings.ring.warpShip')}
      pressed={warp}
      size={size}
      className="bg-bg/70"
      onClick={() => setWarp(!warp)}
    />
  );
  const controlsClass = cx(CONTROLS_CLASS, skinOpen && 'opacity-100');
  return (
    <div className="group absolute inset-0">
      <div
        ref={holder}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-150 motion-reduce:transition-none ${status === 'shown' ? 'opacity-100' : 'opacity-0'}`}
      />
      {status === 'shown' && (
        <div
          className={cx(
            'absolute bottom-[6%] left-1/2 -translate-x-1/2 [&_button]:max-h-[10cqw] [&_button]:max-w-[10cqw] [&_svg]:size-[min(1.25rem,3.5cqw)]',
            controlsClass
          )}
        >
          {skinButton('sm', appearanceIn('page'))}
          {canWarp && warpButton('sm')}
          <IconButton
            icon={<Fullscreen />}
            label={t('fittings.ring.expandShip')}
            size="sm"
            aria-haspopup="dialog"
            className="bg-bg/70"
            onClick={() => {
              setSkinOpen(false);
              setExpanded(true);
            }}
          />
        </div>
      )}
      {!open && skinPanel('page')}
      <Modal
        open={open}
        onClose={collapse}
        title={name}
        placement="full"
        titleActions={
          <IconButton
            variant="plain"
            icon={<Download />}
            label={t('fittings.ring.savePng')}
            onClick={savePng}
          />
        }
      >
        <div className="group absolute inset-0">
          <div ref={setFullHost} aria-hidden="true" className="absolute inset-0 bg-bg" />
          {pngFailed && (
            <OutcomeNote
              outcome={{ tone: 'alert', text: t('fittings.ring.savePngFailed') }}
              as="p"
              className="absolute left-3 top-3 rounded-xs bg-bg/70 px-2 py-1"
            />
          )}
          <div
            className={cx(
              'absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2',
              controlsClass
            )}
          >
            {skinButton('md', appearanceIn('view'))}
            {canWarp && warpButton('md')}
          </div>
          {skinPanel('view')}
        </div>
      </Modal>
    </div>
  );
}
