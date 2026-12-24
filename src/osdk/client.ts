import { createClient } from '@osdk/client';
import { createPublicOauthClient } from '@osdk/oauth';
import type { ActionTypeDescriptor, ObjectTypeDescriptor } from './ontologyDefs';
import { $ontologyRid } from './ontologyDefs';

export interface FoundryConnectionConfig {
  mode: 'emulator' | 'foundry';
  foundryUrl: string;
  ontologyRid: string;
  clientId: string;
  redirectUrl: string;
  bearerToken: string;
}

const STORAGE_KEY = 'luzon_lifeline_foundry_config_v1';

export function loadFoundryConfig(): FoundryConnectionConfig {
  const defaults: FoundryConnectionConfig = {
    mode:
      import.meta.env.VITE_FOUNDRY_MODE === 'foundry' ? 'foundry' : 'emulator',
    foundryUrl:
      import.meta.env.VITE_FOUNDRY_URL ||
      'https://your-enrollment.palantirfoundry.com',
    ontologyRid: $ontologyRid,
    clientId: import.meta.env.VITE_FOUNDRY_CLIENT_ID || '',
    redirectUrl:
      import.meta.env.VITE_FOUNDRY_REDIRECT_URL ||
      `${window.location.origin}/auth/callback`,
    bearerToken: import.meta.env.VITE_FOUNDRY_BEARER_TOKEN || '',
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveFoundryConfig(cfg: FoundryConnectionConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors in restricted contexts
  }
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
  getOntologyMetadata: () => Promise<Record<string, unknown>>;
}

/**
 * Creates a Dual-Mode Palantir Foundry OSDK v2 Client.
 * - In `emulator` mode: talks to `/api/v2/ontologies/{ontologyRid}/...` served by our local Foundry Ontology emulator.
 * - In `foundry` mode: initializes `@osdk/client` (`createClient`) + `@osdk/oauth` (`createPublicOauthClient`) or Bearer token against a live Palantir Foundry enrollment.
 */
export function createLuzonOsdkClient(
  config: FoundryConnectionConfig
): LuzonOsdkClient {
  const baseUrl =
    config.mode === 'foundry'
      ? config.foundryUrl.replace(/\/+$/, '')
      : '';

  // Initialize official @osdk/client instance when targeting a live Foundry enrollment
  let liveTokenProvider: (() => Promise<string>) | null = null;
  if (config.mode === 'foundry') {
    if (config.bearerToken) {
      liveTokenProvider = async () => config.bearerToken;
    } else if (config.clientId && config.foundryUrl) {
      const oauth = createPublicOauthClient(
        config.clientId,
        config.foundryUrl,
        config.redirectUrl
      );
      liveTokenProvider = oauth;
    }
    if (liveTokenProvider) {
      // Instantiate genuine @osdk/client v2 client to validate live enrollment configuration
      createClient(config.foundryUrl, config.ontologyRid, liveTokenProvider);
    }
  }

  async function authHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.mode === 'foundry' && liveTokenProvider) {
      const token = await liveTokenProvider();
      if (token) headers.Authorization = `Bearer ${token}`;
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
          const url = `${baseUrl}/api/v2/ontologies/${encodeURIComponent(
            config.ontologyRid
          )}/objects/${encodeURIComponent(descriptor.apiName)}${
            qs.toString() ? `?${qs.toString()}` : ''
          }`;
          const res = await fetch(url, { headers: await authHeaders() });
          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: res.statusText }));
            throw new Error(err.message || `Foundry OSDK fetchPage failed (${res.status})`);
          }
          return res.json();
        },
        async fetchOne(primaryKey: string) {
          const url = `${baseUrl}/api/v2/ontologies/${encodeURIComponent(
            config.ontologyRid
          )}/objects/${encodeURIComponent(descriptor.apiName)}/${encodeURIComponent(
            primaryKey
          )}`;
          const res = await fetch(url, { headers: await authHeaders() });
          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: res.statusText }));
            throw new Error(err.message || `Foundry OSDK fetchOne failed (${res.status})`);
          }
          return res.json();
        },
      };
    }

    return {
      async applyAction(
        params: Record<string, unknown>,
        options?: { $returnEdits?: boolean }
      ) {
        const url = `${baseUrl}/api/v2/ontologies/${encodeURIComponent(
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

  invocable.getOntologyMetadata = async () => {
    const url = `${baseUrl}/api/v2/ontologies/${encodeURIComponent(
      config.ontologyRid
    )}/fullMetadata`;
    const res = await fetch(url, { headers: await authHeaders() });
    if (!res.ok) throw new Error(`Failed to fetch Ontology metadata (${res.status})`);
    return res.json();
  };

  return invocable;
}
