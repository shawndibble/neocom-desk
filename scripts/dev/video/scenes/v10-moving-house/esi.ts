import type { Route } from '@playwright/test';
import type { Stage } from './data';

const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };

export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { ...CORS, 'x-pages': '1' },
    body: JSON.stringify(body),
  });

export interface V10State extends Stage {
  here: { systemId: number; stationId: number | null; structureId: number | null };
  waypointCalls: string[];
}
