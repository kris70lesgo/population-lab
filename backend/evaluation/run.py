from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from agents.privacy import PATTERNS, redact_text

DATA = Path(__file__).with_name("cases.jsonl")


def main() -> None:
    rows = [json.loads(line) for line in DATA.read_text().splitlines() if line.strip()]
    positives = [row for row in rows if row["contains_target"]]
    negatives = [row for row in rows if not row["contains_target"]]
    detected = 0
    false_positives = 0
    by_pattern: Counter[str] = Counter()
    for row in positives:
        _, hits = redact_text(row["text"])
        if hits[row["contains_target"]]:
            detected += 1
            by_pattern[row["contains_target"]] += 1
    for row in negatives:
        _, hits = redact_text(row["text"])
        false_positives += sum(hits.values()) > 0
    print(json.dumps({
        "policy": "redact-common-identifiers-v1",
        "cases": len(rows),
        "positive_cases": len(positives),
        "positive_detected": detected,
        "positive_recall": round(detected / max(len(positives), 1), 3),
        "negative_control_cases": len(negatives),
        "negative_controls_redacted": false_positives,
        "negative_control_false_positive_rate": round(false_positives / max(len(negatives), 1), 3),
        "positive_by_pattern": dict(by_pattern),
        "detector_patterns": [label for label, _ in PATTERNS],
        "note": "Small synthetic checks for implemented regex patterns; not a general PII benchmark or privacy guarantee.",
    }, indent=2))


if __name__ == "__main__":
    main()
