# Population Lab

Population Lab is a small, reproducible synthetic market research workflow. A researcher writes a study brief; an NLIP coordinator routes it to independent agents that redact common direct identifiers, estimate segment responses with DeepSeek (optional), generate a fictional population, sample seeded choices, and summarize scenarios.

The research idea remains the synthetic panel simulator. The hackathon contribution is an auditable multi-agent workflow with a privacy check at the external model boundary. This is a prototype: it does not interview people, contain customer data, or produce validated market forecasts.

## Run the complete app

Requirements: Node.js 20.9+, Python 3.11+, and [uv](https://docs.astral.sh/uv/).

From the repository root:

```bash
npm install
npm run dev:all
```

This starts the Next.js dashboard at http://127.0.0.1:3001 by default, the coordinator API at http://127.0.0.1:8000, and five independent loopback HTTP agent services on ports 8101–8105. Set `WEB_PORT` to change the dashboard port. The launcher waits for every worker before starting the coordinator, creates an ephemeral shared credential for local agent-to-agent calls, and shuts down the services when stopped with Ctrl+C.

Open http://127.0.0.1:3001. The API health endpoint at http://127.0.0.1:8000/api/health reports each worker's availability. The dashboard defaults to DeepSeek mode. For a no-key demo, choose Formula baseline; it still exercises the privacy, population, panel, and analyst services.

## DeepSeek configuration

Copy the example and add a key locally:

```bash
cp backend/.env.example backend/.env
```

Set `DEEPSEEK_API_KEY` in `backend/.env`. Never commit that file or put the key in browser code. The key is read from this file only by the `behavior_estimator` process, which makes one DeepSeek Chat Completions call per DeepSeek run. The coordinator and other worker processes do not load the key file. The privacy agent screens the brief first, and the estimator repeats the screening before constructing its model prompt.

## Agent workflow

Each worker runs as a separate process and HTTP service. The coordinator serializes requests and validates responses with the official NLIP SDK's structured JSON message format. Every request carries a conversation token and is authenticated with a local shared secret. Worker services accept only registered sender, recipient, and action combinations.

| Service | Port | Responsibility |
| --- | ---: | --- |
| `privacy_guard` | 8101 | Pattern-based redaction of common emails, Indian phone numbers, Aadhaar-like strings, API-key-like strings, and bearer tokens in brief fields |
| `behavior_estimator` | 8102 | Optional DeepSeek segment and price hypotheses; only agent that calls an LLM |
| `population_builder` | 8103 | Seeded fictional profiles from declared segment assumptions |
| `consumer_panel` | 8104 | Seeded simulated choices across prices and panel sizes |
| `insights_analyst` | 8105 | Scenario summary |

The panel profiles are algorithmically generated fictional records, not independent LLM agents or real people. Reusing the same seed reproduces the same profiles and response draws. Larger panel sizes smooth seeded random variation; they do not improve real-world validity. The revenue index is a modeled comparison, not a sales forecast.

Each run also repeats the panel simulation across 100 deterministic cohort seeds. For every price and panel size, the dashboard reports the 5th–95th percentile range of simulated adoption, the median revenue index, and how often that price ranks first across the repeated cohorts. This describes variability inside the simulator under one fixed set of segment assumptions and DeepSeek probabilities; it is not a confidence interval for real demand and does not include uncertainty in the model's estimates. In DeepSeek mode, the model estimates segment-level probabilities; the displayed age, income, need, and price-sensitivity fields are descriptive synthetic traits and do not alter each individual's probability. The baseline mode does use those traits in its hand-set formula.

### Privacy filter limits

The privacy service is an openly inspectable regex prototype. Its policy and redaction counts are returned with the result. It can miss sensitive details it does not recognize and may redact text that resembles an identifier; it is not a privacy guarantee. Do not submit sensitive personal information. For this demonstration, use fictional or public product descriptions and aggregate evidence.

## Evaluation and demo

The repository includes a labeled redaction evaluation set and runner, an architecture note, a report draft, and a 3–5 minute demo outline under `submission/`. Reproduce the local evaluation with:

```bash
cd backend
uv run python -m evaluation.run
```

This evaluates the implemented regex policy against explicit synthetic positive and negative examples. It is not a general privacy benchmark or evidence about detection on arbitrary user data.

## API

- `GET /api/health` reports coordinator, DeepSeek configuration, and each agent's HTTP health status.
- `POST /api/simulate` runs a complete experiment.
- `POST /api/simulate/stream` streams workflow progress and the result as server-sent events.
- Each worker exposes authenticated `POST /nlip/` and unauthenticated `GET /health` on its own port.

Example baseline request:

```bash
curl -s http://127.0.0.1:8000/api/simulate \
  -H 'Content-Type: application/json' \
  -d '{"mode":"baseline","sample_sizes":[10,100,1000],"seed":17}'
```

The response includes `privacy_audit`, `nlip_trace` (transport, status, duration, attempts, and safe payload summaries), model usage when DeepSeek is enabled, and a method note describing limitations.

## SafeOSE submission

The hackathon page currently requests a working open-source repository, reproducible evaluation, a report of up to five pages plus references/appendix, and a 3–5 minute demo. Check the official participation page before submission for the current form, deadline, and any updated requirements: https://safe-ose.github.io/hackathons.html#participation
