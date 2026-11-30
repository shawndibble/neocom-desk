import { formatCountdown } from '@/lib/duration';
import type { SkillQueueEntry } from '@/esi/endpoints';
import type { TrainingAllData } from './loaders';
import type { KindView } from './types';
import type { FrameClock } from './timelineFrame';
import { blank, count, statusOf, UNKNOWN, type Builder } from './builderKit';
import {
  byNotTrainingFirst,
  notTrainingTone,
  queueCharts,
  queueEndText,
  queueFacts,
  queueSplit,
  rosterBars,
  rosterCharts,
  skillLabeler,
  type QueueFacts,
} from './trainingCharts';

const W = 'overview.widgets.training';
const A = `${W}.across`;

function trainingChartsOf(
  clock: FrameClock,
  characters: TrainingAllData['characters'],
  all: readonly QueueFacts[],
  label: (entry: SkillQueueEntry) => string,
  notTrainingAlert: boolean
): Pick<KindView, 'chart' | 'charts'> {
  const { t, now } = clock;
  const known = all.filter((facts) => facts.state !== 'unknown');
  if (known.length > 1) {
    return {
      chart: rosterBars(t, all, now, notTrainingAlert),
      charts: rosterCharts(clock, all),
    };
  }
  const lone = known[0];
  if (lone?.state !== 'training') return {};
  const queue = characters.find((c) => String(c.characterId) === lone.key)?.queue ?? [];
  return {
    chart: queueSplit(t, queue, now, label),
    charts: queueCharts(clock, { ...lone, name: t('widgetCharts.training.lanes.queue') }),
  };
}

export const trainingAcross: Builder = (feeds, { t, now, zone, notTrainingAlert }) => {
  const feed = feeds.trainingAll;
  const data = feed?.data ?? null;
  const to = '/skills/plans';
  if (!data) return blank(to, statusOf(feed));
  const label = skillLabeler(t, data.catalog);
  const all = data.characters
    .map((c) =>
      queueFacts({ key: String(c.characterId), name: c.name, queue: c.queue }, now, label)
    )
    .sort(byNotTrainingFirst);
  const idle = all.filter((facts) => facts.state === 'notTraining');
  const training = all.filter((facts) => facts.state === 'training');
  const reauth = data.characters.filter((c) => c.needsReauth).length;
  const skillOf = (facts: QueueFacts) =>
    facts.active ? label(facts.active) : queueEndText(t, facts, now);
  const until = (at: number | null) =>
    at === null ? UNKNOWN : formatCountdown(Math.max(0, at - now) / 1000);
  const shortest = training[0];
  const soonest = training
    .map((facts) => facts.activeFinish)
    .filter((at): at is number => at !== null && at > now)
    .sort((a, b) => a - b)[0];
  const notes = [
    reauth > 0 && t(`${A}.reauth`, { count: reauth }),
    data.skipped > 0 && t(`${A}.skipped`, { count: data.skipped }),
  ].filter((note): note is string => typeof note === 'string');
  return {
    ...blank(
      to,
      statusOf(feed, {
        needsPermission: reauth === data.characters.length,
        hasStaleData: reauth > 0 && reauth < data.characters.length,
        isEmpty: all.length === 0,
      })
    ),
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    number: {
      value: count(idle.length > 0 ? idle.length : training.length),
      unit: t(idle.length > 0 ? `${A}.notTrainingUnit` : `${A}.trainingUnit`),
      secondary: shortest
        ? {
            text: t(`${A}.shortest`, {
              name: shortest.name,
              duration: queueEndText(t, shortest, now),
            }),
          }
        : undefined,
      ...(notes.length > 0 ? { notes } : {}),
      tone: idle.length > 0 && notTrainingAlert ? 'warning' : 'clear',
    },
    rows: all.map((facts) => ({
      key: facts.key,
      title: facts.name,
      detail: skillOf(facts),
      value: queueEndText(t, facts, now),
      tone: notTrainingTone(facts, notTrainingAlert),
    })),
    table: {
      columns: [
        { key: 'character', label: t(`${A}.col.character`), nameFloor: true },
        { key: 'skill', label: t(`${A}.col.skill`), priority: 1 },
        { key: 'endsIn', label: t(`${A}.col.endsIn`), align: 'end', priority: 2 },
        { key: 'queueEnds', label: t(`${A}.col.queueEnds`), align: 'end', priority: 3 },
      ],
      rows: all.map((facts) => ({
        key: facts.key,
        cells: [facts.name, skillOf(facts), until(facts.activeFinish), until(facts.queueEnd)],
        tone: notTrainingTone(facts, notTrainingAlert),
      })),
    },
    ...trainingChartsOf({ t, now, zone }, data.characters, all, label, notTrainingAlert),
    deadlines:
      soonest === undefined
        ? []
        : [{ at: soonest, note: t('overview.board.nextSkill'), severity: 'clear', to }],
    summary: t(`${A}.summary`, { count: training.length, total: all.length }),
  };
};
