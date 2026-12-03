import fs from 'node:fs';
import os from 'node:os';
import { benchmark } from '../src/core/benchmark';

const result = { ...await benchmark(), host: { platform: os.platform(), architecture: os.arch(), cpu: os.cpus()[0]?.model, logicalCpus: os.cpus().length, node: process.version }, memorySnapshotBytes: process.memoryUsage(), caveat: 'Process memory snapshot is not peak device memory or a model memory benchmark.' };
fs.mkdirSync('evaluation/results', { recursive: true });
fs.writeFileSync('evaluation/results/reference-benchmark.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
