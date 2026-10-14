import { hostDemandGb, hostHeadroomGb, isFullDemand } from './hostMemory';
import { assessMemoryPressure } from './memoryPressure';

// The live snapshot that motivated this: OS "used" looked calm while weights and swap were not.
const swapping = {
  ok: true, total_gb: 36, used_gb: 15.5, free_gb: 20.5,
  swap_used_gb: 1.7, model_weights_gb: 16, demand_gb: 33.2, headroom_gb: 2.8, demand_complete: true,
};

describe('hostMemory', () => {
  it('prefers demand and headroom over OS used/free', () => {
    expect(hostDemandGb(swapping)).toBe(33.2);
    expect(hostHeadroomGb(swapping)).toBe(2.8);
    expect(isFullDemand(swapping)).toBe(true);
  });

  it('falls back to used/free from an older dispatch', () => {
    const old = { ok: true, total_gb: 36, used_gb: 15.5, free_gb: 20.5 };
    expect(hostDemandGb(old)).toBe(15.5);
    expect(hostHeadroomGb(old)).toBe(20.5);
    expect(isFullDemand(old)).toBe(false);
  });

  it('returns null without a usable snapshot', () => {
    expect(hostDemandGb({ ok: false })).toBeNull();
    expect(hostHeadroomGb(null)).toBeNull();
  });

  it('flags high pressure from demand even when OS used is low', () => {
    const p = assessMemoryPressure({ activeAgents: [], activeMode: 'flat', hostMemory: swapping });
    expect(p.estimatedRamGb).toBe(33.2);
    expect(p.bandId).toBe('high');
    const calm = assessMemoryPressure({
      activeAgents: [], activeMode: 'flat', hostMemory: { ok: true, total_gb: 36, used_gb: 15.5 },
    });
    expect(calm.bandId).not.toBe('high'); // the old reading: the gap this change closes
  });
});
