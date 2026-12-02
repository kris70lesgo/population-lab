# 3–5 minute demo script

## 0:00–0:30 — What it is

“Population Lab helps explore a pricing question with a small, transparent synthetic panel. The panel is fictional; the goal is to demonstrate an auditable agent workflow, not claim customer research.”

## 0:30–1:15 — Configure a study

Enter the product description, research question, audience context, and price points. Use a fictional product and avoid sensitive data. Select seed 17 and compare N=10, 100, and 1,000.

## 1:15–2:00 — Show the agent run

Run DeepSeek mode if the local key works; otherwise choose Formula baseline to demonstrate the same worker chain. Call out the separate privacy, estimator, population, consumer-panel, and analyst services in the live workflow. Explain that only the estimator calls an LLM and each fictional profile is generated algorithmically.

## 2:00–3:00 — Inspect evidence

Show the results and inspect the NLIP trace. Point out HTTP status, elapsed time, retries, role/action, and sanitized request/response summaries. Show the privacy audit counts. The shared conversation token links messages within one run.

## 3:00–4:00 — Reproducibility and limits

Repeat with the same seed to show deterministic profiles and panel draws. Explain that N changes simulation noise, not model validity. Mention the documented synthetic evaluation for the redaction policy and its limits.

## 4:00–4:30 — Close

“This prototype demonstrates one NLIP use case: a privacy check and independent agents around a synthetic market simulation. The next research step would be evaluating the redaction policy more broadly and comparing model hypotheses against real, consented study data.”
