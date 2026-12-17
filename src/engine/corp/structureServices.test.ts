import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import {
  MANUFACTURING_SERVICE_MODULE_ID,
  RESEARCH_SERVICE_MODULE_ID,
  serviceFuelPerDay,
  serviceFacts,
  serviceFuelPerHour,
  serviceUsage,
  UNUSED_WINDOW_DAYS,
} from './structureServices';

const NOW = Date.parse('2026-12-17T12:00:00Z');

const job = (facility_id: number, activity_id: number, daysAgo: number) => ({
  facility_id,
  activity_id,
  end_date: new Date(NOW - daysAgo * DAY_MS).toISOString(),
});

describe('serviceFuelPerHour', () => {
  it('applies a negative role bonus as a percent', () => {
    expect(serviceFuelPerHour(12, -25)).toBe(9);
  });
  it('leaves the base rate with no bonus', () => {
    expect(serviceFuelPerHour(12, 0)).toBe(12);
  });
});

describe('serviceFuelPerDay', () => {
  it('gives 216 a day for a Raitaru research lab', () => {
    expect(serviceFuelPerDay(12, -25)).toBe(216);
  });
});

describe('serviceUsage', () => {
  it('is null for a service with no jobs, such as reprocessing', () => {
    expect(serviceUsage('Reprocessing', 1, [], NOW)).toBeNull();
    expect(serviceUsage('Market', 1, [], NOW)).toBeNull();
  });
  it('counts only the matching activities at that structure in the window', () => {
    const jobs = [
      job(1, 3, 2),
      job(1, 4, 10),
      job(1, 5, 29),
      job(1, 3, UNUSED_WINDOW_DAYS + 1),
      job(1, 1, 1),
      job(2, 3, 1),
    ];
    expect(serviceUsage('Research', 1, jobs, NOW)).toBe(3);
  });
  it('is zero for an online lab with only manufacturing jobs', () => {
    expect(serviceUsage('Research', 1, [job(1, 1, 3), job(1, 8, 3)], NOW)).toBe(0);
  });
  it('maps invention, reactions and manufacturing', () => {
    expect(serviceUsage('Invention', 1, [job(1, 8, 1)], NOW)).toBe(1);
    expect(serviceUsage('Composite Reactions', 1, [job(1, 9, 1), job(1, 11, 1)], NOW)).toBe(2);
    expect(serviceUsage('Manufacturing (Standard)', 1, [job(1, 1, 1)], NOW)).toBe(1);
  });
});

describe('module ids', () => {
  it('names the SDE service modules', () => {
    expect(MANUFACTURING_SERVICE_MODULE_ID).toBe(35878);
    expect(RESEARCH_SERVICE_MODULE_ID).toBe(35891);
  });
});

describe('serviceUsage window', () => {
  it('counts a job that started long ago and is still running', () => {
    expect(serviceUsage('Research', 1, [job(1, 3, -5)], NOW)).toBe(1);
  });
});

describe('serviceFacts', () => {
  const services = [
    { name: 'Manufacturing (Standard)', state: 'online' },
    { name: 'Research', state: 'online' },
    { name: 'Invention', state: 'online' },
    { name: 'Reprocessing', state: 'online' },
    { name: 'Composite Reactions', state: 'offline' },
  ];
  const base = new Map([
    [35878, 12],
    [35891, 12],
    [35886, 12],
  ]);
  const input = {
    structureId: 1,
    services,
    baseFuelPerHour: base,
    roleBonusPercent: -25,
    blockPrice: 100,
    nowMs: NOW,
  };

  it('flags the unused research lab with its fuel and monthly cost', () => {
    const facts = serviceFacts({ ...input, jobs: [job(1, 1, 2), job(1, 8, 2)] });
    expect(facts.map((fact) => fact.name)).toEqual([
      'Manufacturing (Standard)',
      'Research',
      'Invention',
    ]);
    expect(facts[1]).toEqual({
      name: 'Research',
      fuelPerDay: 216,
      monthlyIsk: 216 * 30 * 100,
      jobs: 0,
      unused: true,
    });
    expect(facts.filter((fact) => fact.unused)).toHaveLength(1);
  });
  it('never flags unused when the jobs could not be read', () => {
    const facts = serviceFacts({ ...input, jobs: null });
    expect(facts.every((fact) => fact.jobs === null && !fact.unused)).toBe(true);
  });
  it('leaves the cost empty without a price', () => {
    const [first] = serviceFacts({ ...input, blockPrice: null, jobs: [] });
    expect(first.monthlyIsk).toBeNull();
  });
});
