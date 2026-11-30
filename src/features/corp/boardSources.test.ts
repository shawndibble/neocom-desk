import { describe, it, expect } from 'vitest';
import {
  jobTypeIds,
  structureName,
  structureStateLabel,
  toBoardExtractions,
  toBoardJobs,
  toBoardStructures,
} from './boardSources';
import type { CorporationIndustryJob, CorporationStructure } from '@/esi/endpoints';

const STRUCTURE: CorporationStructure = {
  structure_id: 1000000000001,
  corporation_id: 98000001,
  system_id: 30002505,
  type_id: 35832,
  profile_id: 1,
  name: 'Nakugard - Home',
  fuel_expires: '2026-09-10T12:00:00Z',
};

describe('structureName', () => {
  it('uses the endpoint’s own name field', () => {
    expect(structureName(STRUCTURE)).toBe('Nakugard - Home');
  });

  it('falls back to the id, which is at least searchable in the client', () => {
    expect(structureName({ structure_id: 42 })).toBe('#42');
  });
});

describe('structureStateLabel', () => {
  it('unwraps ESI’s own spelling rather than translating it', () => {
    expect(structureStateLabel('armor_reinforce')).toBe('armor reinforce');
  });

  it('says something true about a state this app has never heard of', () => {
    expect(structureStateLabel('quantum_vulnerable')).toBe('quantum vulnerable');
  });
});

describe('toBoardStructures', () => {
  it('parses ESI timestamps into the epoch ms the engine ranks on', () => {
    const [source] = toBoardStructures([STRUCTURE]);
    expect(source.fuelExpiresMs).toBe(Date.parse('2026-09-10T12:00:00Z'));
    expect(source.name).toBe('Nakugard - Home');
  });

  it('passes an absent fuel_expires through as null', () => {
    const [source] = toBoardStructures([{ ...STRUCTURE, fuel_expires: undefined }]);
    expect(source.fuelExpiresMs).toBeNull();
  });

  it('turns an unparseable timestamp into null rather than NaN', () => {
    const [source] = toBoardStructures([{ ...STRUCTURE, state_timer_end: 'not a date' }]);
    expect(source.stateTimerEndMs).toBeNull();
  });

  it('defaults an absent services array to empty rather than throwing', () => {
    expect(toBoardStructures([STRUCTURE])[0].services).toEqual([]);
  });

  it('carries services through with their states intact', () => {
    const [source] = toBoardStructures([
      { ...STRUCTURE, services: [{ name: 'Clone Bay', state: 'offline' }] },
    ]);
    expect(source.services).toEqual([{ name: 'Clone Bay', state: 'offline' }]);
  });
});

describe('toBoardExtractions', () => {
  const extraction = {
    structure_id: 1000000000001,
    moon_id: 40000001,
    extraction_start_time: '2026-09-01T00:00:00Z',
    chunk_arrival_time: '2026-09-08T00:00:00Z',
    natural_decay_time: '2026-09-10T00:00:00Z',
  };

  it('names the drill after the refinery it sits on', () => {
    const [source] = toBoardExtractions([extraction], new Map([[1000000000001, 'Athanor']]));
    expect(source.subject).toBe('Athanor');
    expect(source.chunkArrivalMs).toBe(Date.parse('2026-09-08T00:00:00Z'));
  });

  it('keeps the extraction start, so the drill can be drawn from start to arrival', () => {
    const [source] = toBoardExtractions([extraction], new Map());
    expect(source.extractionStartMs).toBe(Date.parse('2026-09-01T00:00:00Z'));
  });

  it('leaves the start out when it does not parse, never inventing one', () => {
    const [source] = toBoardExtractions([{ ...extraction, extraction_start_time: '' }], new Map());
    expect(source.extractionStartMs).toBeUndefined();
    expect(source.chunkArrivalMs).toBe(Date.parse('2026-09-08T00:00:00Z'));
  });

  it('falls back to the moon id when the structure list has no name for it', () => {
    const [source] = toBoardExtractions([extraction], new Map());
    expect(source.subject).toBe('Moon 40000001');
  });

  it('drops an extraction whose clocks do not parse rather than inventing one', () => {
    expect(toBoardExtractions([{ ...extraction, chunk_arrival_time: '' }], new Map())).toEqual([]);
  });
});

describe('toBoardJobs', () => {
  const job: CorporationIndustryJob = {
    job_id: 500,
    installer_id: 90000001,
    activity_id: 1,
    blueprint_id: 1,
    blueprint_type_id: 1001,
    blueprint_location_id: 1,
    output_location_id: 1,
    facility_id: 1,
    location_id: 1,
    runs: 10,
    start_date: '2026-09-01T00:00:00Z',
    end_date: '2026-09-02T00:00:00Z',
    status: 'ready',
    product_type_id: 2001,
  };

  it('names a job after what it makes', () => {
    const [source] = toBoardJobs([job], new Map([[2001, 'Hobgoblin II']]));
    expect(source.subject).toBe('Hobgoblin II');
    expect(source.status).toBe('ready');
  });

  it('carries the start ESI gives, so a timeline can draw the run', () => {
    const [source] = toBoardJobs([job], new Map());
    expect(source.startMs).toBe(Date.parse('2026-09-01T00:00:00Z'));
    expect(toBoardJobs([{ ...job, start_date: '' }], new Map())[0]).not.toHaveProperty('startMs');
  });

  it('falls back to the blueprint for an activity with no product', () => {
    const [source] = toBoardJobs(
      [{ ...job, activity_id: 5, product_type_id: undefined }],
      new Map([[1001, 'Hobgoblin II Blueprint']])
    );
    expect(source.subject).toBe('Hobgoblin II Blueprint');
  });

  it('falls back to the job id when nothing resolved at all', () => {
    expect(toBoardJobs([job], new Map())[0].subject).toBe('#500');
  });

  it('passes non-ready jobs through, leaving the filter to the engine', () => {
    expect(toBoardJobs([{ ...job, status: 'active' }], new Map())).toHaveLength(1);
  });

  it('collects the type ids a job needs names for, without duplicates', () => {
    expect(jobTypeIds([job, job]).sort()).toEqual([1001, 2001]);
    expect(jobTypeIds([{ ...job, product_type_id: undefined }])).toEqual([1001]);
  });
});
