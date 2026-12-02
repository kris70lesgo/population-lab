from __future__ import annotations

import re
from collections import Counter
from typing import Any


PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("email", re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b")),
    ("phone", re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")),
    ("aadhaar_like", re.compile(r"(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)")),
    ("api_key", re.compile(r"(?i)\b(?:sk-[A-Z0-9_-]{12,}|AIza[A-Z0-9_-]{20,})\b")),
    ("bearer_token", re.compile(r"(?i)\bBearer\s+[A-Z0-9._~+/-]{12,}={0,2}")),
)


def redact_text(text: str) -> tuple[str, Counter[str]]:
    redactions: Counter[str] = Counter()
    safe = text
    for label, pattern in PATTERNS:
        safe, count = pattern.subn(f"[REDACTED:{label}]", safe)
        redactions[label] += count
    return safe, redactions


def sanitize_brief(payload: dict[str, Any]) -> dict[str, Any]:
    """Redact common direct identifiers before any model/tool boundary."""
    fields = (
        "product_name",
        "product_description",
        "research_question",
        "target_market",
        "audience_context",
        "evidence_context",
    )
    clean = dict(payload)
    totals: Counter[str] = Counter()
    field_counts: dict[str, int] = {}
    for field in fields:
        value = str(clean.get(field, ""))
        clean[field], counts = redact_text(value)
        count = sum(counts.values())
        if count:
            field_counts[field] = count
            totals.update(counts)
    return {
        "brief": clean,
        "redaction_counts": dict(totals),
        "redacted_field_counts": field_counts,
        "total_redactions": sum(totals.values()),
        "policy": "redact-common-identifiers-v1",
    }
