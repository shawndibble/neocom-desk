import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { callerFromAuth, type Caller } from './actorAuth.js';
import type { CallableAction, CallableGroup } from './callableManifest.js';
import { trackServer } from './serverAnalytics.js';

export type CallableHandler = (request: CallableRequest<unknown>) => unknown;

export interface ActionGroup {
  register: (name: string, handler: CallableHandler) => CallableHandler;
  route: CallableHandler;
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'internal';
}

export function createActionGroup(group: CallableGroup): ActionGroup {
  const handlers = new Map<string, CallableHandler>();
  return {
    register(name, handler) {
      if (handlers.has(name)) throw new Error(`Duplicate callable action: ${name}`);
      handlers.set(name, handler);
      return handler;
    },
    route(request) {
      const body = request.data;
      const action =
        typeof body === 'object' && body !== null ? (body as { action?: unknown }).action : null;
      const handler = typeof action === 'string' ? handlers.get(action) : undefined;
      if (!handler) throw new HttpsError('invalid-argument', 'Unknown action');
      const report = (outcome: 'ok' | 'error', code: string) => {
        void trackServer('callable_action', { group, action: action as string, outcome, code });
      };
      try {
        const result = handler({ ...request, data: (body as { data?: unknown }).data });
        if (!(result instanceof Promise)) {
          report('ok', 'ok');
          return result;
        }
        return result.then(
          (value: unknown) => {
            report('ok', 'ok');
            return value;
          },
          (error: unknown) => {
            report('error', errorCode(error));
            throw error;
          }
        );
      } catch (error) {
        report('error', errorCode(error));
        throw error;
      }
    },
  };
}

export type ActionSpec =
  | { auth: 'signedIn'; run: (call: { caller: Caller; data: unknown }) => unknown }
  | { auth: 'optional'; run: (call: { caller: Caller | null; data: unknown }) => unknown }
  | { auth: 'public'; run: (call: { data: unknown }) => unknown };

export interface ActionGroupDefinition<G extends CallableGroup = CallableGroup> {
  group: G;
  versioned: boolean;
  actionNames: readonly CallableAction<G>[];
  route: CallableHandler;
}

function handlerFor(spec: ActionSpec): CallableHandler {
  switch (spec.auth) {
    case 'signedIn':
      return (request) => spec.run({ caller: callerFromAuth(request.auth), data: request.data });
    case 'optional':
      return (request) =>
        spec.run({
          caller: request.auth ? callerFromAuth(request.auth) : null,
          data: request.data,
        });
    case 'public':
      return (request) => spec.run({ data: request.data });
  }
}

export function defineActionGroup<G extends CallableGroup>(
  group: G,
  definition: { versioned: boolean; actions: Record<CallableAction<G>, ActionSpec> }
): ActionGroupDefinition<G> {
  const router = createActionGroup(group);
  const actionNames = Object.keys(definition.actions) as CallableAction<G>[];
  for (const name of actionNames) router.register(name, handlerFor(definition.actions[name]));
  return { group, versioned: definition.versioned, actionNames, route: router.route };
}
