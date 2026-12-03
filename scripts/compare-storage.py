"""Reproducible storage experiment. Semantic coverage is held fixed for JSON and SQLite only."""
import gzip
import json
import platform
import sqlite3
import statistics
import tempfile
import time
from pathlib import Path

pack = json.loads(Path("src/data/knowledge.json").read_text())
raw = json.dumps(pack, separators=(",", ":"), ensure_ascii=False).encode()
queries = ["fever", "cough", "malaria", "urinary", "stroke"]

def measure(fn, repeats=300):
    values = []
    for _ in range(repeats):
        start = time.perf_counter_ns()
        fn()
        values.append((time.perf_counter_ns()-start)/1e6)
    values.sort()
    return {"median_ms": statistics.median(values), "p95_ms": values[int(0.95*len(values))], "repetitions": repeats}

with tempfile.TemporaryDirectory() as folder:
    db_path = Path(folder) / "knowledge.sqlite"
    db = sqlite3.connect(db_path)
    db.execute("CREATE TABLE metadata (id TEXT PRIMARY KEY, json TEXT NOT NULL)")
    db.execute("INSERT INTO metadata VALUES (?, ?)", (pack["id"], json.dumps({k:v for k,v in pack.items() if k != "conditions"})))
    db.execute("CREATE TABLE conditions (id TEXT PRIMARY KEY, json TEXT NOT NULL)")
    db.execute("CREATE VIRTUAL TABLE search USING fts5(id UNINDEXED, text)")
    for record in pack["conditions"]:
        encoded = json.dumps(record, separators=(",", ":"))
        db.execute("INSERT INTO conditions VALUES (?, ?)", (record["id"], encoded))
        db.execute("INSERT INTO search VALUES (?, ?)", (record["id"], " ".join([record["name"], *record["synonyms"], record["summary"], *record["typical"]])))
    db.commit()
    db.execute("VACUUM")
    sqlite_bytes = db_path.read_bytes()
    indexed = [(record["id"], " ".join([record["name"], *record["synonyms"], record["summary"], *record["typical"]]).lower()) for record in pack["conditions"]]
    result = {
        "environment": {"python": platform.python_version(), "sqlite": sqlite3.sqlite_version, "platform": platform.platform()},
        "records": len(pack["conditions"]),
        "representations": {
            "json": {"bytes": len(raw), "gzip_bytes": len(gzip.compress(raw, compresslevel=9, mtime=0)), "preserves_all_fields": True},
            "sqlite_json_and_fts5": {"bytes": len(sqlite_bytes), "gzip_bytes": len(gzip.compress(sqlite_bytes, compresslevel=9, mtime=0)), "preserves_all_fields": True},
            "supporting_matrix_projection": {"boolean_cells": len(pack["conditions"])*len(json.loads(Path("src/data/questions.json").read_text())), "packed_payload_bytes": (len(pack["conditions"])*25+7)//8, "preserves_all_fields": False, "omitted": "All prose, provenance, labels, alternatives, examinations, tests and evidence quality; not comparable as a complete knowledge base."}
        },
        "timing": {
            "json_parse": measure(lambda: json.loads(raw)),
            "lexical_five_queries": measure(lambda: [[rid for rid,text in indexed if query in text] for query in queries]),
            "sqlite_fts5_five_queries": measure(lambda: [db.execute("SELECT id FROM search WHERE search MATCH ?", (query,)).fetchall() for query in queries])
        },
        "limits": "Eight authored records on the build host. Query semantics differ (substring versus FTS token matching). Browser SQLite/WASM startup, larger-corpus recall, GPU memory and clinical utility are not measured. These data justify only the small seed-pack choice.",
        "decision": "Ship compact JSON with in-memory lexical matching for this seed. Re-measure SQLite FTS5 on a clinically curated corpus before scaling. No embedding model is needed for eight records."
    }
    db.close()
Path("evaluation/results/storage-comparison.json").write_text(json.dumps(result, indent=2)+"\n")
print(json.dumps(result, indent=2))
