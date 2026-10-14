import { API_BASE, coalesce, modelsCacheValue, modelsCacheAt, setModelsCache, invalidateModelsCache } from './base';

const MODELS_CACHE_TTL_MS = 20000;

export { invalidateModelsCache };
export { fetchHostMemory, fetchKvPressure, clearKvCache, checkHealth, setCacheConfig, checkRagHealth } from './configApi.health';

/**
 * Fetch the models the deployment serves (dispatch /api/models, from the rendered models
 * catalog). There is no static fallback: a hardcoded list would show models this host lacks.
 */
export async function fetchModels() {
  const now = Date.now();
  if (modelsCacheValue != null && (now - modelsCacheAt) < MODELS_CACHE_TTL_MS) {
    return modelsCacheValue;
  }

  return coalesce('models', async () => {
    const response = await fetch(`${API_BASE}/models`);
    if (!response.ok) {
      const msg = `Failed to fetch models: /models answered ${response.status}`;
      console.error(msg);
      throw new Error(msg);
    }
    const models = await response.json();
    setModelsCache(models);
    return models;
  });
}

/**
 * Fetch base swarm role definitions from swarm-config.json.
 * Falls back to /swarm-config.json (nginx serves the rendered copy) when dispatch is unreachable.
 */
export async function fetchSwarmConfig() {
  return coalesce('swarm-config', async () => {
    try {
      const response = await fetch(`${API_BASE}/swarm-config`);
      if (response.ok) return response.json();
    } catch (err) {
      console.error('fetchSwarmConfig: dispatch unreachable, using the served /swarm-config.json:', err);
    }
    const fallback = await fetch('/swarm-config.json');
    if (!fallback.ok) throw new Error('Failed to fetch swarm config (proxy and static fallback both unavailable)');
    return fallback.json();
  });
}

export { startVllmServers, startConversion, pollConversion } from './vllmApi';
