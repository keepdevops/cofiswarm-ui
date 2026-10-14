import { hostDemandGb } from './hostMemory';
import {
  RAM_MODEL_GB,
  RAM_OS_GB,
  RAM_WARN_RATIO,
  RAM_BLOCK_RATIO,
  RAM_TOTAL_GB,
  getRiskBand,
  riskBandId,
} from '../components/SwarmConfig.risk';
import { getModeMemoryWeight } from './modeManifest';

// Per deployed model server beyond the baseline pair. Agents that share a server (same
// port) share one model process, so they are counted once — counting agents double-counted.
const RAM_PER_EXTRA_AGENT_GB = 0.75;
const BASELINE_AGENT_COUNT = 2;
const KV_USAGE_WARN = 0.85;

/** Distinct model servers behind the roster (by port; an agent without one counts alone). */
export function countModelServers(activeAgents) {
  if (!Array.isArray(activeAgents)) return 0;
  return new Set(activeAgents.map(a => (a?.port ? `port:${a.port}` : `name:${a?.name}`))).size;
}

/** Heuristic unified-memory estimate — only used when /api/memory has no host snapshot. */
export function estimateDeployedRamGb(activeAgents, activeMode) {
  const count = countModelServers(activeAgents);
  const extra = Math.max(0, count - BASELINE_AGENT_COUNT);
  const modeWeight = getModeMemoryWeight(activeMode);
  const modeOverhead = (modeWeight - 1) * 1.5;
  return RAM_MODEL_GB + RAM_OS_GB + extra * RAM_PER_EXTRA_AGENT_GB + modeOverhead;
}

/** KV slot pressure (llama-server) — distinct from system RAM. */
export function maxKvUsage(kvReadings) {
  const live = (kvReadings || []).filter(
    r => r?.ok && r.backend !== 'mlx' && Number.isFinite(r.usage),
  );
  if (!live.length) return null;
  return Math.max(...live.map(r => r.usage));
}

/** RAM GB for banding — prefers live host snapshot when available. */
export function resolveRamGb({ activeAgents, activeMode, hostMemory }) {
  const demand = hostDemandGb(hostMemory);
  if (demand !== null) return { ramGb: demand, ramSource: 'host' };
  return {
    ramGb: estimateDeployedRamGb(activeAgents, activeMode),
    ramSource: 'estimate',
  };
}

export function assessMemoryPressure({ activeAgents = [], activeMode, kvReadings = [], hostMemory = null }) {
  const agentCount = activeAgents.length;
  const { ramGb, ramSource } = resolveRamGb({ activeAgents, activeMode, hostMemory });
  const ramTotalGb = hostMemory?.ok && Number.isFinite(hostMemory.total_gb)
    ? hostMemory.total_gb : RAM_TOTAL_GB;
  const band = getRiskBand(ramGb, ramTotalGb);
  const bandId = riskBandId(band);
  const warnGb = ramTotalGb * RAM_WARN_RATIO;
  const blockGb = ramTotalGb * RAM_BLOCK_RATIO;
  const kvMax = maxKvUsage(kvReadings);
  const modeWeight = getModeMemoryWeight(activeMode);
  const heavyMode = modeWeight >= 2;
  const ramLabel = ramSource === 'host' ? 'Memory demand (RAM+swap+models)' : 'RAM estimate';

  const warnings = [];
  const actions = [];

  if (bandId === 'high') {
    warnings.push(
      `${ramLabel} ~${ramGb.toFixed(1)}GB exceeds ${blockGb.toFixed(1)}GB — risk of OOM on ${ramTotalGb.toFixed(0)}GB unified memory`,
    );
    actions.push('Open CONFIGURE and switch to SAFE profile');
    actions.push('Reduce agent roster or context windows');
  } else if (bandId === 'medium') {
    warnings.push(
      `${ramLabel} ~${ramGb.toFixed(1)}GB — ${warnGb.toFixed(1)}GB warn threshold on ${ramTotalGb.toFixed(0)}GB unified budget`,
    );
    actions.push('Consider SAFE profile or fewer agents');
  }

  if (heavyMode && bandId !== 'low') {
    warnings.push(`${activeMode} mode runs sequential stages — higher peak memory`);
    actions.push('Switch to flat mode for lower orchestration overhead');
  }

  if (agentCount >= 8 && (bandId !== 'low' || heavyMode)) {
    warnings.push(`${agentCount} agents deployed — trim roster under memory pressure`);
    actions.push('Use SAFE preset in CONFIGURE (4–6 lighter agents)');
  }

  if (kvMax != null && kvMax >= KV_USAGE_WARN) {
    warnings.push(
      `KV cache slots ${Math.round(kvMax * 100)}% full (llama-server) — distinct from system RAM`,
    );
    actions.push('Clear KV cache or reduce context');
  }

  return {
    estimatedRamGb: ramGb,
    ramTotalGb,
    ramSource,
    hostMemory,
    band,
    bandId,
    agentCount,
    modeWeight,
    kvMax,
    warnings,
    actions,
    shouldWarnOnSubmit: bandId !== 'low' || (kvMax != null && kvMax >= KV_USAGE_WARN),
    suggestFlatMode: heavyMode && bandId !== 'low',
    suggestSafeProfile: bandId !== 'low',
  };
}
