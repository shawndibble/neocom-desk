import { cx } from '@/lib/cx';

export type LandingTone = 'plain' | 'panel' | 'space';

export type LandingShip = 'hulk' | 'orca' | 'venture' | 'megathron';

export type LandingShipPlacement = { ship: LandingShip; side: 'left' | 'right' };

const SHIP_CLASS: Record<LandingShipPlacement['side'], string> = {
  left: 'lp-ship-left',
  right: 'lp-ship-right',
};

export function LandingBackdrop({
  tone,
  ship,
  eager = false,
}: {
  tone: LandingTone;
  ship?: LandingShipPlacement;
  eager?: boolean;
}) {
  return (
    <>
      {tone !== 'plain' && (
        <div aria-hidden="true" className={cx('lp-layer', `lp-layer-${tone}`)} />
      )}
      {ship && (
        <img
          src={`/landing/${ship.ship}.webp`}
          alt=""
          aria-hidden="true"
          width={512}
          height={512}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding={eager ? undefined : 'async'}
          className={cx('lp-ship', SHIP_CLASS[ship.side])}
        />
      )}
    </>
  );
}
