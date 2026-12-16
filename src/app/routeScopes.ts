import {
  ESI_REGISTRY,
  isScopeRequired,
  permissionsForEndpoints,
  requiredScopesForEndpoints,
  type EsiEndpointId,
  type Scope,
  type ScopeGroup,
  type ScopeRequirement,
} from '@/esi/registry';

export const UNGATED = 'ungated';
export type Ungated = typeof UNGATED;

export interface GatedRoute {
  readonly endpoints: readonly EsiEndpointId[];
}

export const VISITOR = 'visitor';
export type Visitor = typeof VISITOR;

export type RouteRequirement = Ungated | Visitor | GatedRoute;

export const VISITOR_OPEN_PREFIXES: readonly string[] = [
  '/mining/survey',
  '/wallet/lp-store',
  '/wallet/loyalty',
];

const LP_STORE_REQUIREMENT: GatedRoute = {
  endpoints: ['getCharacterLoyaltyPoints'],
};

export const ROUTE_REQUIREMENTS = {
  '/characters': UNGATED,
  '/market': VISITOR,
  '/skills/plans': UNGATED,
  '/skills/plans/:planId': UNGATED,
  '/skills/compare': UNGATED,
  '/skills/certificates': UNGATED,
  '/skills': UNGATED,
  '/settings': VISITOR,
  '/settings/shortcuts': VISITOR,
  '/settings/faq': VISITOR,
  '/settings/help': VISITOR,
  '/help': VISITOR,
  '/alerts': UNGATED,

  '/overview': UNGATED,
  '/skills/trained': UNGATED,
  '/industry': VISITOR,
  '/ships': VISITOR,
  '/ships/fittings/compare': VISITOR,
  '/industry/plans/:planId': VISITOR,
  '/industry/groups/:groupId': VISITOR,
  '/wallet': UNGATED,
  '/employment-history': UNGATED,
  '/srp': UNGATED,

  '/corp': UNGATED,
  '/corp/members': UNGATED,
  '/corp/structures': UNGATED,
  '/corp/wallet': UNGATED,
  '/corp/assets': UNGATED,
  '/corp/moons': UNGATED,
  '/corp/srp': UNGATED,
  '/corp/vetting': UNGATED,
  '/vetting': UNGATED,
  '/corp/assets/*': UNGATED,

  '/assets': {
    endpoints: ['getCharacterAssets', 'postUniverseNames'],
  },
  '/mail': {
    endpoints: ['getCharacterMailHeaders', 'getCharacterMail', 'postUniverseNames'],
  },
  '/calendar': UNGATED,
  '/fleets': UNGATED,
  '/fleets/stats': UNGATED,
  '/fleets/payouts': UNGATED,
  '/fleets/:opId': UNGATED,
  '/communities': UNGATED,
  '/travel': VISITOR,
  '/pilot-lookup': VISITOR,
  '/contracts': VISITOR,
  '/bpc-contracts': VISITOR,
  '/clones': {
    endpoints: ['getCharacterClones'],
  },
  '/planetary-industry': VISITOR,
  '/wallet/lp-store': LP_STORE_REQUIREMENT,
  '/wallet/lp-store/:corporationId': LP_STORE_REQUIREMENT,
  '/wallet/loyalty': UNGATED,
  '/planetary-industry/advisor': VISITOR,
  '/wallet/loyalty/:corporationId': UNGATED,
  '/contacts': {
    endpoints: ['getCharacterContacts', 'getCharacterContactLabels', 'postUniverseNames'],
  },
  '/mining': {
    endpoints: ['getCharacterMining', 'postUniverseNames'],
  },
} as const satisfies Record<string, RouteRequirement>;

export type AppRoutePath = keyof typeof ROUTE_REQUIREMENTS;

export type GatedRoutePath = {
  [K in AppRoutePath]: (typeof ROUTE_REQUIREMENTS)[K] extends GatedRoute ? K : never;
}[AppRoutePath];

export function isGatedRoute(path: AppRoutePath): path is GatedRoutePath {
  return typeof ROUTE_REQUIREMENTS[path] !== 'string';
}

export function requiredScopesForRoute(path: AppRoutePath): readonly Scope[] {
  const requirement = ROUTE_REQUIREMENTS[path];
  if (typeof requirement === 'string') return [];
  const declared: ScopeRequirement[] = requirement.endpoints.map(
    (endpoint) => ESI_REGISTRY[endpoint].scope
  );
  return [...new Set(declared)].filter(isScopeRequired);
}

export const TAB_ENDPOINTS: Readonly<Record<string, readonly EsiEndpointId[]>> = {
  '/market/orders': ['getCharacterOrders'],
  '/market/history': ['getCharacterWalletTransactions'],
  '/wallet/journal': ['getCharacterWalletJournal'],
  '/contracts/history': ['getCharacterContracts'],
  '/contacts/standings': ['getCharacterStandings'],
};

export function requiredScopesForNavPath(path: string): readonly Scope[] {
  const endpoints = TAB_ENDPOINTS[path];
  return endpoints
    ? requiredScopesForEndpoints(endpoints)
    : requiredScopesForRoute(path as AppRoutePath);
}

export function missingScopesForRoute(
  path: AppRoutePath,
  granted: readonly string[]
): readonly Scope[] {
  const held = new Set(granted);
  return requiredScopesForRoute(path).filter((scope) => !held.has(scope));
}

export function permissionsForRoute(path: AppRoutePath): readonly ScopeGroup[] {
  const requirement = ROUTE_REQUIREMENTS[path];
  if (typeof requirement === 'string') return [];
  return permissionsForEndpoints(requirement.endpoints);
}
