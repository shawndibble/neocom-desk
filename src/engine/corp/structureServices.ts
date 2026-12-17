import { DAY_MS, HOUR_MS } from '@/lib/age';

export const UNUSED_WINDOW_DAYS = 30;
export const MANUFACTURING_SERVICE_MODULE_ID = 35878;
export const RESEARCH_SERVICE_MODULE_ID = 35891;

export const SERVICE_FUEL_ATTRIBUTE_ID = 2109;
export const SERVICE_ROLE_BONUS_ATTRIBUTE_ID = 2339;

interface ServiceKind {
  moduleTypeId: number;
  activities: readonly number[];
}

const MANUFACTURING = [1];
const REACTIONS = [9, 11];

export const SERVICE_KINDS: Readonly<Record<string, ServiceKind>> = {
  'Manufacturing (Standard)': {
    moduleTypeId: MANUFACTURING_SERVICE_MODULE_ID,
    activities: MANUFACTURING,
  },
  'Manufacturing (Capitals)': { moduleTypeId: 35881, activities: MANUFACTURING },
  'Manufacturing (Super Capitals)': { moduleTypeId: 35877, activities: MANUFACTURING },
  Research: { moduleTypeId: RESEARCH_SERVICE_MODULE_ID, activities: [3, 4, 5] },
  Invention: { moduleTypeId: 35886, activities: [8] },
  'Composite Reactions': { moduleTypeId: 45537, activities: REACTIONS },
  'Hybrid Reactions': { moduleTypeId: 45538, activities: REACTIONS },
  'Biochemical Reactions': { moduleTypeId: 45539, activities: REACTIONS },
};

export const SERVICE_MODULE_TYPE_IDS: readonly number[] = [
  ...new Set(Object.values(SERVICE_KINDS).map((kind) => kind.moduleTypeId)),
];

export function serviceFuelPerHour(baseBlocksPerHour: number, roleBonusPercent: number): number {
  return baseBlocksPerHour * (1 + roleBonusPercent / 100);
}

export function serviceFuelPerDay(baseBlocksPerHour: number, roleBonusPercent: number): number {
  return Math.round(serviceFuelPerHour(baseBlocksPerHour, roleBonusPercent) * (DAY_MS / HOUR_MS));
}

export interface ServiceJob {
  facility_id: number;
  activity_id: number;
  start_date: string;
}

export function serviceUsage(
  serviceName: string,
  structureId: number,
  jobs: readonly ServiceJob[],
  nowMs: number
): number | null {
  const kind = SERVICE_KINDS[serviceName];
  if (!kind) return null;
  const since = nowMs - UNUSED_WINDOW_DAYS * DAY_MS;
  return jobs.filter(
    (job) =>
      job.facility_id === structureId &&
      kind.activities.includes(job.activity_id) &&
      Date.parse(job.start_date) >= since
  ).length;
}

export const MONTH_DAYS = 30;

export interface ServiceFact {
  name: string;
  fuelPerDay: number;
  monthlyIsk: number | null;
  jobs: number | null;
  unused: boolean;
}

export interface ServiceFactInput {
  structureId: number;
  services: readonly { name: string; state: string }[];
  baseFuelPerHour: ReadonlyMap<number, number>;
  roleBonusPercent: number;
  blockPrice: number | null;
  jobs: readonly ServiceJob[] | null;
  nowMs: number;
}

export function serviceFacts(input: ServiceFactInput): ServiceFact[] {
  const { structureId, services, baseFuelPerHour, roleBonusPercent, blockPrice, jobs, nowMs } =
    input;
  return services.flatMap((service) => {
    const kind = SERVICE_KINDS[service.name];
    const base = kind && baseFuelPerHour.get(kind.moduleTypeId);
    if (service.state !== 'online' || base === undefined) return [];
    const fuelPerDay = serviceFuelPerDay(base, roleBonusPercent);
    const used = jobs === null ? null : serviceUsage(service.name, structureId, jobs, nowMs);
    return [
      {
        name: service.name,
        fuelPerDay,
        monthlyIsk: blockPrice === null ? null : fuelPerDay * MONTH_DAYS * blockPrice,
        jobs: used,
        unused: used === 0,
      },
    ];
  });
}
