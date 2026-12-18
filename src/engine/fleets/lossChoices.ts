export interface RecentLoss {
  killmailId: number;
  killmailHash: string;
  hullTypeId: number;
  killedAt: number;
}

export interface LossChoice extends RecentLoss {
  link: string;
}

export function lossChoices(
  losses: readonly RecentLoss[],
  op: { startedAt: number | null; endedAt: number | null; now: number },
  claimedIds: readonly number[]
): LossChoice[] {
  if (op.startedAt === null) return [];
  const until = op.endedAt ?? op.now;
  const from = op.startedAt;
  return losses
    .filter((l) => l.killedAt >= from && l.killedAt <= until && !claimedIds.includes(l.killmailId))
    .sort((a, b) => b.killedAt - a.killedAt)
    .map((l) => ({
      ...l,
      link: `https://esi.evetech.net/latest/killmails/${l.killmailId}/${l.killmailHash}/`,
    }));
}
