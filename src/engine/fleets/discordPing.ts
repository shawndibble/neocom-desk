import { eveTimeOfDay } from '../../lib/eveTime';
import type { Translate } from '../../lib/translate';
import type { FleetOp } from './types';

const ZERO_WIDTH_SPACE = '\u200B';

const plain = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\*_~|`>#\-[\]()<:]/g, (c) => `\\${c}`)
    .replace(/@/g, `@${ZERO_WIDTH_SPACE}`);

export function discordPing(
  op: FleetOp,
  { t, shipName, link }: { t: Translate; shipName: (typeId: number) => string; link: string }
): string {
  const seconds = Math.floor(op.startsAt / 1000);
  const ships = [
    ...new Map(
      op.fits.map((fit) => [
        `${fit.shipTypeId}:${fit.role}`,
        t('fleets.ping.ship', {
          ship: plain(shipName(fit.shipTypeId)),
          role: t(`fleets.op.role.${fit.role}`),
        }),
      ])
    ).values(),
  ];
  const formUp = plain(op.formUp);
  return [
    `**${plain(op.name)}** · ${t(`fleets.op.type.${op.type}`)}`,
    t('fleets.ping.starts', {
      local: `<t:${seconds}:F>`,
      relative: `<t:${seconds}:R>`,
      eve: eveTimeOfDay(op.startsAt),
    }),
    ...(formUp ? [t('fleets.ping.formUp', { place: formUp })] : []),
    ...(ships.length ? [t('fleets.ping.doctrine', { ships: ships.join(', ') })] : []),
    t('fleets.ping.link', { link }),
  ].join('\n');
}
