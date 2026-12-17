import type { Translate } from '../../lib/translate';
import type { FleetOp } from './types';

const escapeMarkdown = (text: string) => text.replace(/[\\*_~|`>]/g, (c) => `\\${c}`);

const pad = (n: number) => String(n).padStart(2, '0');

const eveClock = (ms: number) => {
  const date = new Date(ms);
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
};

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
          ship: shipName(fit.shipTypeId),
          role: t(`fleets.op.role.${fit.role}`),
        }),
      ])
    ).values(),
  ];
  const formUp = op.formUp.trim();
  return [
    `**${escapeMarkdown(op.name)}** · ${t(`fleets.op.type.${op.type}`)}`,
    t('fleets.ping.starts', {
      local: `<t:${seconds}:F>`,
      relative: `<t:${seconds}:R>`,
      eve: eveClock(op.startsAt),
    }),
    ...(formUp ? [t('fleets.ping.formUp', { place: escapeMarkdown(formUp) })] : []),
    ...(ships.length ? [t('fleets.ping.doctrine', { ships: ships.join(', ') })] : []),
    t('fleets.ping.link', { link }),
  ].join('\n');
}
