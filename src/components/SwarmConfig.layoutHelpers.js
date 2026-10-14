// shortName defined locally to avoid circular dep with SwarmConfig.helpers
const shortName = p => p.replace(/\.gguf$/, '').split('/').pop();

export function parseModelSizeBillions(modelPath) {
  const m = shortName(modelPath).match(/(\d+(?:\.\d+)?)b/i);
  return m ? Number(m[1]) : null;
}

/**
 * Group the selected agents into the servers configure will run. Ports are the agents'
 * configured ports — what deploy sends to configure and then polls — never numbers invented
 * here (an invented sequence made deploy poll ports nothing listened on). An agent with no
 * configured port is grouped as unassigned (port null), since configure rejects it.
 */
export function computeLayout(roles, selected, roleModels, models) {
  const groups = new Map();

  for (const role of roles) {
    if (!selected.has(role.name)) continue;
    const model = roleModels[role.name];
    if (!model) continue;
    const modelMeta = models.find(m => m.path === model);
    const agentEngine = modelMeta?.backend || role.backend || role.engine || 'llama';
    const port = Number.isInteger(role.port) && role.port > 0 ? role.port : null;
    const key = port ?? `unassigned:${agentEngine}:${model}`;
    if (!groups.has(key)) {
      const slots = Number(modelMeta?.slots);
      groups.set(key, {
        port, model: shortName(model), agents: [], engine: agentEngine,
        slots: Number.isInteger(slots) && slots > 0 ? slots : 0,
      });
    }
    groups.get(key).agents.push(role.name);
  }

  return [...groups.values()]
    .sort((a, b) => (a.port ?? Infinity) - (b.port ?? Infinity))
    .map(g => ({ ...g, parallel: g.slots || g.agents.length }));
}

export function getProfileRoles(profileId, allRoles, roleContextMap = {}, profileThresholds = {}) {
  const DEFAULT_THRESHOLDS = { safe: 1024, balanced: 2048, max: 4096, mixed: 3072 };
  const thresholdEntry = profileThresholds[profileId];
  const maxCtx = thresholdEntry !== undefined
    ? thresholdEntry.max_context
    : DEFAULT_THRESHOLDS[profileId] ?? null;
  if (maxCtx === null || maxCtx === undefined) return allRoles;
  const filtered = allRoles.filter(name => (roleContextMap[name] ?? 0) <= maxCtx);
  return filtered.length > 0 ? filtered : allRoles;
}

export const HEAVY_ROLES = new Set([
  'architect', 'programmer', 'debugger', 'optimizer', 'security', 'reviewer',
]);

export function chooseModelForRole(roleName, availableModels) {
  if (!availableModels.length) return null;
  const heavy = HEAVY_ROLES.has(roleName);
  const sorted = [...availableModels].sort((a, b) => {
    const sa = parseModelSizeBillions(a.path) ?? (heavy ? 0 : 999);
    const sb = parseModelSizeBillions(b.path) ?? (heavy ? 0 : 999);
    if (sa !== sb) return heavy ? sb - sa : sa - sb;
    return shortName(a.path).localeCompare(shortName(b.path));
  });
  return sorted[0]?.path ?? null;
}
