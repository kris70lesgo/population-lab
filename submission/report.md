# Population Lab: A privacy-screened NLIP workflow for synthetic market exploration

**Authors:** [team names]  
**Track:** SafeOSE hackathon — NLIP multi-agent / trustworthy agent ecosystem use case

## Abstract

Population Lab is a prototype market-research workflow that routes a study brief through five independently running HTTP services using structured NLIP messages. A privacy agent applies a documented pattern-based redaction policy before a behavior estimator sends the remaining brief to DeepSeek. Other agents construct a seeded fictional population, simulate choices at selected prices, and summarize outcomes. The contribution is the inspectable orchestration and model-boundary control, not evidence that synthetic respondents predict real customers. We provide a small reproducible synthetic evaluation set, a launcher, and an inspectable per-run protocol trace.

## Problem and motivation

Agent demos can obscure what crosses service and model boundaries. A market simulation is a useful bounded case: a user supplies a brief, one model call returns segment-level hypotheses, deterministic code samples fictional profiles, and downstream services compute comparisons. This lets a reviewer inspect the message route, the model input control, and the separation between language-model estimates and algorithmic sampling.

## System design

The coordinator validates the brief and creates structured JSON messages with the NLIP Python SDK. Every agent has its own FastAPI process and loopback HTTP port. Messages include sender, recipient, registered action, payload, and conversation token. Requests use a generated local bearer credential; each agent validates the credential, envelope, expected sender/recipient, role-specific action, and conversation token. The coordinator validates reply route and token. Trace records retain transport metadata, payload summaries, and byte counts; the API key and raw model prompt are not included.

The `privacy_guard` checks six brief fields for common email, Indian mobile, Aadhaar-like, API-key-like, and bearer-token patterns and substitutes typed redaction markers. The `behavior_estimator` repeats this filter before building a DeepSeek prompt. DeepSeek returns one probability and short rationale per price and segment. The `population_builder` generates fictional attributes from declared segment shares and ranges with a seeded PRNG. The `consumer_panel` applies seeded draws to model probabilities or a local hand-set formula. The `insights_analyst` aggregates the output.

## Evaluation

`backend/evaluation/cases.jsonl` contains synthetic positive examples for each implemented pattern and negative controls for ordinary product and price text. Run `cd backend && uv run python -m evaluation.run`. On the included 16-case set, the detector matched 11/11 positive examples (recall 1.00) and redacted 0/5 negative controls (false-positive rate 0.00). These measures describe only these authored examples and do not establish general PII recall, robustness to obfuscation, or privacy protection on arbitrary inputs.

We also recommend a live protocol demonstration using the baseline mode (no model key required) and a repeated seed. The dashboard displays per-agent HTTP status and latency. A DeepSeek run adds one external model request, and usage metadata is returned if the provider supplies it.

## Limitations and responsible interpretation

The redactor uses regular expressions; it can miss names, addresses, unusual identifiers, and obfuscated text, and can redact benign strings. Users must not submit sensitive personal data. The generated people are fictional and not sampled from a population. Segment shares and traits are illustrative assumptions. DeepSeek probabilities are uncalibrated hypotheses. Larger N reduces seeded sampling variation but does not increase empirical validity. The revenue index is not a forecast. The local shared credential is suitable only for the loopback demo, not production deployment.

## Reproducibility and artifacts

The README documents setup, environment configuration, agent ports, and evaluation. `scripts/dev-all.sh` starts all services with a generated local credential. The seed controls generated profiles and choice draws. The evaluation set, runner, architecture decision, and demo script are included in the repository.

## References

1. SafeOSE, “Hackathons — Participation,” https://safe-ose.github.io/hackathons.html#participation
2. NLIP Project, reference SDK and project specifications, https://github.com/nlip-project/nlip_sdk
3. NLIP Project, security guidelines, https://github.com/nlip-project/security_guidelines

## Appendix

Add final repository commit/hash, dependency lockfile version, evaluation output, and any judged configuration details before submission.
