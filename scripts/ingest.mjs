import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

// Deterministic compilation of human-authored records. No scraping and no model-authored medical additions.
const pack = JSON.parse(fs.readFileSync('src/data/knowledge.json', 'utf8'));
const questions = JSON.parse(fs.readFileSync('src/data/questions.json', 'utf8'));
const sourceIds = new Set(pack.sources.map(s => s.id));
const questionIds = new Set(questions.map(q => q.id));
if (pack.schemaVersion !== 1 || pack.reviewStatus !== 'unreviewed') throw new Error('Unexpected schema / review status');
if (sourceIds.size !== pack.sources.length || questionIds.size !== questions.length) throw new Error('Duplicate identifiers');
for (const record of pack.conditions) {
  if (record.reviewStatus !== 'unreviewed' || !record.sourceIds.length || record.sourceIds.some(id => !sourceIds.has(id))) throw new Error(`Invalid provenance: ${record.id}`);
  if ([...record.supporting, ...record.contradicting].some(id => !questionIds.has(id))) throw new Error(`Unknown finding: ${record.id}`);
}
for (const q of questions) if (!q.sourceIds.length || q.sourceIds.some(id => !sourceIds.has(id))) throw new Error(`Unknown question source: ${q.id}`);
for (const s of pack.sources) if (!s.url.startsWith('https://') || !s.license || !s.accessed || !s.published) throw new Error(`Incomplete provenance: ${s.id}`);
const bytes = Buffer.from(JSON.stringify(pack));
if (bytes.byteLength >= 10_000_000) throw new Error('The knowledge pack must remain below 10 MB');
fs.mkdirSync('public/knowledge', { recursive: true });
fs.writeFileSync('public/knowledge/seed.json', bytes);
const compressed = zlib.gzipSync(bytes, { level: 9 });
fs.writeFileSync('public/knowledge/seed.json.gz', compressed);
const manifest = {
  schemaVersion: 1, packId: pack.id, version: pack.version, bytes: bytes.byteLength,
  sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  generatedFrom: 'src/data/knowledge.json', reviewStatus: 'unreviewed',
  signature: null, trust: 'Bundled with application; checksum is not a publisher signature.',
};
fs.writeFileSync('public/knowledge/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
fs.mkdirSync('evaluation/results', { recursive: true });
fs.writeFileSync(path.join('evaluation/results', 'knowledge-size.json'), JSON.stringify({
  sourceRecords: pack.conditions.length, sources: pack.sources.length, questions: questions.length,
  jsonBytes: bytes.byteLength, gzipBytes: compressed.byteLength,
  compressionRatio: Number((compressed.byteLength / bytes.byteLength).toFixed(4)),
  clinicalCoverage: null, estimatedPrimaryCareCoverage: null,
  note: 'Compression measurement is real. Eight authored examples do not establish any percentage of clinical knowledge coverage.',
}, null, 2) + '\n');
console.log(`Ingested ${pack.conditions.length} records; JSON ${bytes.byteLength} bytes; gzip ${compressed.byteLength} bytes. Sources checked, clinical claims unreviewed.`);
