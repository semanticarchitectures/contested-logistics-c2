import { createClient } from '@osdk/client';
import { createPublicOauthClient, type PublicOauthClient } from '@osdk/oauth';
import type { ActionTypeDescriptor, ObjectTypeDescriptor } from './ontologyDefs';
import { $ontologyRid } from './ontologyDefs';

export interface FoundryConnectionConfig {
  mode: 'emulator' | 'foundry';
  foundryUrl: string;
  ontologyRid: string;
  clientId: string;
  redirectUrl: string;
  bearerToken: string;
  useViteProxy: boolean;
}

const STORAGE_KEY = 'luzon_lifeline_foundry_config_v1';

export function loadFoundryConfig(): FoundryConnectionConfig {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const defaults: FoundryConnectionConfig = {
    mode:
      import.meta.env.VITE_FOUNDRY_MODE === 'foundry' ? 'foundry' : 'emulator',
    foundryUrl:
      import.meta.env.VITE_FOUNDRY_URL ||
      'https://your-enrollment.palantirfoundry.com',
    ontologyRid: $ontologyRid,
    clientId: import.meta.env.VITE_FOUNDRY_CLIENT_ID || '',
    redirectUrl:
      import.meta.env.VITE_FOUNDRY_REDIRECT_URL || `${origin}/auth/callback`,
    bearerToken: import.meta.env.VITE_FOUNDRY_BEARER_TOKEN || '',
    useViteProxy: import.meta.env.VITE_FOUNDRY_USE_PROXY === 'true',
  };

  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveFoundryConfig(cfg: FoundryConnectionConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * Normalizes raw Palantir Foundry Ontology v2 REST object payloads into the
 * typed shapes expected by the C2 UI (e.g. parsing `FlightPlan.waypointsJson`
 * into `waypoints[]`, parsing stringified JSON arrays, and mapping `""` -> `null`).
 */
export function normalizeFoundryObject<T>(apiName: string, raw: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...raw };

  // Normalize empty string foreign keys from CSV-backed datasets into null
  const nullableKeys = [
    'currentAirfieldId',
    'assignedMissionId',
    'activeFlightPlanId',
    'assignedAircraftId',
    'flightPlanId',
    'aircraftId',
    'missionId',
    'airfieldId',
    'estimatedArrivalAt',
    'completedAt',
    'approvedBy',
    'acknowledgedBy',
  ];
  for (const key of nullableKeys) {
    if (out[key] === '') out[key] = null;
  }

  if (apiName === 'FlightPlan') {
    if (!Array.isArray(out.waypoints) && typeof out.waypointsJson === 'string') {
      try {
        const parsed = JSON.parse(out.waypointsJson);
        out.waypoints = Array.isArray(parsed) ? parsed : [];
      } catch {
        out.waypoints = [];
      }
    }
    if (!Array.isArray(out.waypoints)) {
      out.waypoints = [];
    }
  }

  if (apiName === 'Airfield') {
    const rawMethods = out.supportedDeliveryMethods;
    if (typeof rawMethods === 'string') {
      try {
        const parsed = JSON.parse(rawMethods);
        out.supportedDeliveryMethods = Array.isArray(parsed) ? parsed : [];
      } catch {
        out.supportedDeliveryMethods = rawMethods
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
    if (!Array.isArray(out.supportedDeliveryMethods)) {
      out.supportedDeliveryMethods = ['VTOL_LAND_UNLOAD'];
    }
  }

  return out as T;
}

export interface FetchPageOptions {
  $pageSize?: number;
  $where?: Record<string, unknown>;
  $orderBy?: Record<string, 'asc' | 'desc'>;
}

export interface PageResult<T> {
  data: T[];
  nextPageToken: string | null;
  totalCount?: number;
}

export interface ActionResult {
  validation: { result: 'VALID' | 'INVALID' };
  edits?: { addedObjectCount: number; modifiedObjectCount: number };
  result?: unknown;
}

export interface LuzonOsdkClient {
  <T>(descriptor: ObjectTypeDescriptor<T>): {
    fetchPage: (options?: FetchPageOptions) => Promise<PageResult<T>>;
    fetchOne: (primaryKey: string) => Promise<T>;
  };
  <P>(descriptor: ActionTypeDescriptor<P>): {
    applyAction: (
      params: P,
      options?: { $returnEdits?: boolean }
    ) => Promise<ActionResult>;
  };
  readonly config: FoundryConnectionConfig;
  readonly usesOAuth: boolean;
  signIn: () => Promise<void>;
  getOntologyMetadata: () => Promise<Record<string, unknown>>;
}

/**
 * Creates a Dual-Mode Palantir Foundry OSDK v2 Client.
 * - `emulator` mode: talks to `/api/v2/ontologies/{ontologyRid}/...` served by the local Foundry Ontology emulator.
 * - `foundry` mode: initializes `@osdk/client` (`createClient`) + `@osdk/oauth` (`createPublicOauthClient`)
 *   or static Bearer token against a live Palantir Foundry enrollment (with optional Vite local CORS proxy).
 */
export function createLuzonOsdkClient(
  config: FoundryConnectionConfig
): LuzonOsdkClient {
  const effectiveOrigin =
    config.mode === 'foundry'
      ? config.useViteProxy && typeof window !== 'undefined'
        ? window.location.origin
        : config.foundryUrl.replace(/\/+$/, '')
      : '';

  let oauthClient: PublicOauthClient | null = null;
  let liveTokenProvider: (() => Promise<string>) | null = null;

  if (config.mode === 'foundry') {
    if (config.bearerToken) {
      liveTokenProvider = async () => config.bearerToken;
    } else if (config.clientId && config.foundryUrl) {
      oauthClient = createPublicOauthClient(
        config.clientId,
        config.useViteProxy && typeof window !== 'undefined'
          ? window.location.origin
          : config.foundryUrl,
        config.redirectUrl,
        {
          scopes: ['api:ontologies-read', 'api:ontologies-write'],
        }
      );
      liveTokenProvider = oauthClient;
    }
    if (liveTokenProvider) {
      createClient(
        config.useViteProxy && typeof window !== 'undefined'
          ? window.location.origin
          : config.foundryUrl,
        config.ontologyRid,
        liveTokenProvider
      );
    }
  }

  async function authHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.mode === 'foundry') {
      if (config.bearerToken) {
        headers.Authorization = `Bearer ${config.bearerToken}`;
      } else if (oauthClient) {
        const token = oauthClient.getTokenOrUndefined?.() ?? (await oauthClient());
        if (token) headers.Authorization = `Bearer ${token}`;
      }
    }
    return headers;
  }

  const invocable = ((
    descriptor: ObjectTypeDescriptor<unknown> | ActionTypeDescriptor<unknown>
  ) => {
    if (descriptor.type === 'object') {
      return {
        async fetchPage(options?: FetchPageOptions) {
          const qs = new URLSearchParams();
          if (options?.$pageSize) qs.set('pageSize', String(options.$pageSize));
          if (options?.$where) qs.set('where', JSON.stringify(options.$where));
          if (options?.$orderBy) qs.set('orderBy', JSON.stringify(options.$orderBy));
          const url = `${effectiveOrigin}/api/v2/ontologies/${encodeURIComponent(
            config.ontologyRid
          )}/objects/${encodeURIComponent(descriptor.apiName)}${
            qs.toString() ? `?${qs.toString()}` : ''
          }`;
          const res = await fetch(url, { headers: await authHeaders() });
          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: res.statusText }));
            throw new Error(err.message || `Foundry OSDK fetchPage failed (${res.status})`);
          }
          const json = (await res.json()) as PageResult<Record<string, unknown>>;
          return {
            ...json,
            data: (json.data ?? []).map((item) =>
              normalizeFoundryObject(descriptor.apiName, item)
            ),
          };
        },
        async fetchOne(primaryKey: string) {
          const url = `${effectiveOrigin}/api/v2/ontologies/${encodeURIComponent(
            config.ontologyRid
          )}/objects/${encodeURIComponent(descriptor.apiName)}/${encodeURIComponent(
            primaryKey
          )}`;
          const res = await fetch(url, { headers: await authHeaders() });
          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: res.statusText }));
            throw new Error(err.message || `Foundry OSDK fetchOne failed (${res.status})`);
          }
          const json = (await res.json()) as Record<string, unknown>;
          return normalizeFoundryObject(descriptor.apiName, json);
        },
      };
    }

    return {
      async applyAction(
        params: Record<string, unknown>,
        options?: { $returnEdits?: boolean }
      ) {
        const url = `${effectiveOrigin}/api/v2/ontologies/${encodeURIComponent(
          config.ontologyRid
        )}/actions/${encodeURIComponent(descriptor.apiName)}/apply`;
        const res = await fetch(url, {
          method: 'POST',
          headers: await authHeaders(),
          body: JSON.stringify({
            parameters: params,
            options: {
              returnEdits: options?.$returnEdits ? 'ALL' : 'NONE',
            },
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({ message: res.statusText }));
          throw new Error(err.message || `Foundry OSDK applyAction failed (${res.status})`);
        }
        return res.json();
      },
    };
  }) as unknown as LuzonOsdkClient;

  Object.defineProperty(invocable, 'config', {
    value: config,
    enumerable: true,
  });

  Object.defineProperty(invocable, 'usesOAuth', {
    value: Boolean(oauthClient),
    enumerable: true,
  });

  invocable.signIn = async () => {
    if (!oauthClient) {
      throw new Error('OAuth client not configured — provide a Foundry URL and OAuth Client ID.');
    }
    await oauthClient.signIn();
  };

  invocable.getOntologyMetadata = async () => {
    const url = `${effectiveOrigin}/api/v2/ontologies/${encodeURIComponent(
      config.ontologyRid
    )}/fullMetadata`;
    const res = await fetch(url, { headers: await authHeaders() });
    if (!res.ok) throw new Error(`Failed to fetch Ontology metadata (${res.status})`);
    return res.json();
  };

  return invocable;
}
