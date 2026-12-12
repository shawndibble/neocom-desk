import { HOUR_MS } from './timeConstants.js';

export const MAX_ROWS_PER_CHARACTER = 500;
export const PROJECTION_HORIZON_MS = 72 * HOUR_MS;

export interface ProjectionRowInput {
  eventId: string;
  occurrenceKey: string;
  fireAt: number;
  title: string;
  body: string;
  eveType?: string;
}
