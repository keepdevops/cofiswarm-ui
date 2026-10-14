// Readers for the /api/memory snapshot. The OS "used" figure hides most of the load on this
// stack: llama.cpp's memory-mapped model weights sit in file cache, and swapped-out memory is
// gone from it entirely. dispatch reports demand_gb (used + swap + model weights) and
// headroom_gb (total − demand); prefer those, falling back to used/free from older builds.

const live = (m, k) => (m?.ok && Number.isFinite(m[k]) ? m[k] : null);

/** GB the workload needs resident (demand), else the OS used figure, else null. */
export function hostDemandGb(mem) {
  return live(mem, 'demand_gb') ?? live(mem, 'used_gb');
}

/** GB left before the host must swap or evict model weights; may be negative. Else free_gb. */
export function hostHeadroomGb(mem) {
  return live(mem, 'headroom_gb') ?? live(mem, 'free_gb');
}

/** True when the snapshot is the full demand figure (not used-only, nothing unmeasured). */
export function isFullDemand(mem) {
  return live(mem, 'demand_gb') !== null && mem.demand_complete === true;
}
