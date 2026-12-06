import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import { plansForJob } from './jobPlanLinks';

const VEXOR_BP = 1000;
const ISHTAR_BP = 2000;
const ISHTAR = 2001;
const DRAKE_BP = 3000;

function plan(id: string, blueprintTypeID: number, invention = false): BuildPlanRecord {
  return {
    id,
    blueprintTypeID,
    ...(invention ? { invention: { copyFirst: true, copiesWanted: 1 } } : {}),
  } as BuildPlanRecord;
}

const ishtarCopies = plan('inv', ISHTAR_BP, true);
const ishtarBuild = plan('build', ISHTAR_BP);
const drakeBuild = plan('drake', DRAKE_BP);
const PLANS = [ishtarCopies, ishtarBuild, drakeBuild];
const SOURCES = new Map([[ISHTAR_BP, VEXOR_BP]]);

const job = (
  activity_id: number,
  blueprint_type_id: number,
  product_type_id?: number,
  owner: 'personal' | 'corporation' = 'personal'
) => ({
  activity_id,
  blueprint_type_id,
  owner,
  ...(product_type_id !== undefined ? { product_type_id } : {}),
});

describe('plansForJob', () => {
  it('links an invention job to the Invention Plan for the T2 blueprint it makes', () => {
    expect(plansForJob(job(8, VEXOR_BP, ISHTAR_BP), PLANS, SOURCES)).toEqual([ishtarCopies]);
  });

  it('links a copying job to the Invention Plan whose T1 blueprint it copies', () => {
    expect(plansForJob(job(5, VEXOR_BP, VEXOR_BP), PLANS, SOURCES)).toEqual([ishtarCopies]);
  });

  it('links a manufacturing job to the Build Plan for its blueprint, never the Invention Plan', () => {
    expect(plansForJob(job(1, ISHTAR_BP, ISHTAR), PLANS, SOURCES)).toEqual([ishtarBuild]);
    expect(plansForJob(job(1, DRAKE_BP), PLANS, SOURCES)).toEqual([drakeBuild]);
  });

  it('lists every match when more than one plan fits', () => {
    const second = plan('inv-2', ISHTAR_BP, true);
    expect(plansForJob(job(8, VEXOR_BP, ISHTAR_BP), [...PLANS, second], SOURCES)).toEqual([
      ishtarCopies,
      second,
    ]);
  });

  it("links no plan to a corporation's job", () => {
    expect(plansForJob(job(8, VEXOR_BP, ISHTAR_BP, 'corporation'), PLANS, SOURCES)).toEqual([]);
    expect(plansForJob(job(1, DRAKE_BP, undefined, 'corporation'), PLANS, SOURCES)).toEqual([]);
  });

  it('links nothing when no plan matches or the activity has no plan', () => {
    expect(plansForJob(job(8, VEXOR_BP, 9999), PLANS, SOURCES)).toEqual([]);
    expect(plansForJob(job(5, 4242, 4242), PLANS, SOURCES)).toEqual([]);
    expect(plansForJob(job(3, ISHTAR_BP), PLANS, SOURCES)).toEqual([]);
  });
});
