import { analyze } from './interview';
import { loadScenario, SCENARIOS } from './scenarios';
import { PACK, searchConditions } from './knowledge';

export async function benchmark(): Promise<Record<string, unknown>> {
  const times: number[] = [];
  for (let i = 0; i < 300; i++) {
    const session = loadScenario(SCENARIOS[i % SCENARIOS.length].id);
    const start = performance.now(); analyze(session); searchConditions(session.chiefComplaint); times.push(performance.now() - start);
    if (i % 50 === 0) await new Promise(resolve => setTimeout(resolve, 0));
  }
  times.sort((a, b) => a - b);
  return {
    kind: 'Reference-engine microbenchmark only', timestamp: new Date().toISOString(),
    iterations: times.length, records: PACK.conditions.length,
    medianMs: Number(times[150].toFixed(4)), p95Ms: Number(times[285].toFixed(4)),
    environment: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node.js',
    modelExecution: 'not measured', modelInitialization: null, timeToFirstToken: null,
    peakGpuMemory: null, energyConsumption: null,
    note: 'Synthetic fixtures, hot in-memory records. Not medical accuracy, cold-start latency or an inexpensive-device benchmark.',
  };
}
