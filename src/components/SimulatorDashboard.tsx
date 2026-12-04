"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Circle, LoaderCircle, Sparkles } from "lucide-react";
import type {
  NlipTraceEntry,
  SampleSizeResult,
  SimulationResponse,
  WorkflowEvent,
} from "@/lib/types";

const SAMPLE_SIZES = [10, 100, 1000];
const DEFAULT_PRICES = [299, 499, 799];
const INDIA_AI_RESEARCH_CONTEXT = [
  "Published India context (not product-specific willingness-to-pay evidence): Google and Kantar surveyed 8,000+ people across 18 Indian cities in 2024–25; 31% said they had tried a generative AI tool and 72% wanted to be more productive in daily life. These figures describe AI awareness/use and productivity needs; they do not measure purchase intent or conversion at the prices in this study.",
  "Source: https://blog.google/intl/en-in/products/75-of-indians-desire-a-daily-growth-collaborator-google-kantar-report/",
  "A Rutgers India tracker reports survey data from 1,795 working-age adults on AI adoption and use. It does not publish a product-specific willingness-to-pay estimate; raw data access is by contacting the researchers.",
  "Source: https://genai-india.sci.rutgers.edu/",
].join("\n\n");
const WORKFLOW_STAGES = [
  { id: "brief", label: "Validate research brief" },
  { id: "privacy", label: "Privacy check before model" },
  { id: "model", label: "Estimate segment responses" },
  { id: "population", label: "Build synthetic population" },
  { id: "simulation", label: "Simulate choices" },
  { id: "analysis", label: "Compare outcomes" },
];

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function formatPrice(value: number) {
  return "₹" + formatNumber(value);
}

function sampleLabel(value: number) {
  return value === 1000 ? "1,000" : String(value);
}

function getSelectedResult(
  data: SimulationResponse | null,
  sampleSize: number,
): SampleSizeResult | undefined {
  return data?.results.find((row) => row.sample_size === sampleSize);
}

export default function SimulatorDashboard() {
  const [data, setData] = useState<SimulationResponse | null>(null);
  const [selectedSize, setSelectedSize] = useState(100);
  const [mode, setMode] = useState<"deepseek" | "baseline">("deepseek");
  const [productName, setProductName] = useState("AI productivity subscription");
  const [productDescription, setProductDescription] = useState(
    "A monthly AI productivity subscription for people who want to save time on everyday work.",
  );
  const [researchQuestion, setResearchQuestion] = useState(
    "Which monthly price is most promising for this product?",
  );
  const [targetMarket, setTargetMarket] = useState("India");
  const [audienceContext, setAudienceContext] = useState(
    "Adults aged 18–35, split across value seekers, mainstream buyers, and premium adopters.",
  );
  const [evidenceContext, setEvidenceContext] = useState("");
  const [priceInput, setPriceInput] = useState("299, 499, 799");
  const [seed, setSeed] = useState(17);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showTrace, setShowTrace] = useState(false);
  const [workflow, setWorkflow] = useState<Record<string, { status: "active" | "complete" | "queued"; label: string }>>({});

  const runSimulation = useCallback(async (seedToRun: number) => {
    setLoading(true);
    setError("");
    setData(null);
    setWorkflow(Object.fromEntries(WORKFLOW_STAGES.map((stage) => [stage.id, { status: "queued", label: stage.label }])));
    try {
      const prices = priceInput.split(",").map((value) => Number(value.trim()));
      if (prices.length < 2 || prices.length > 5 || prices.some((price) => !Number.isInteger(price) || price < 49 || price > 9999) || new Set(prices).size !== prices.length) {
        throw new Error("Enter 2–5 unique whole-number prices between ₹49 and ₹9,999, separated by commas.");
      }
      const apiBase =
        process.env.NEXT_PUBLIC_SIMULATOR_API_URL ??
        (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:8000");
      const response = await fetch(apiBase + "/api/simulate/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sample_sizes: SAMPLE_SIZES,
          seed: seedToRun,
          product_name: productName,
          product_description: productDescription,
          research_question: researchQuestion,
          target_market: targetMarket,
          audience_context: audienceContext,
          evidence_context: evidenceContext,
          prices,
          mode,
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          detail?: string;
        };
        throw new Error(payload.detail ?? "The simulator returned an error. Please try again.");
      }
      if (!response.body) throw new Error("The API returned no analysis stream.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      while (!finished) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.split("\n").find((item) => item.startsWith("data: "));
          if (!line) continue;
          const event = JSON.parse(line.slice(6)) as WorkflowEvent;
          if (event.type === "progress" && event.stage) {
            const activeIndex = WORKFLOW_STAGES.findIndex((stage) => stage.id === event.stage);
            setWorkflow(Object.fromEntries(WORKFLOW_STAGES.map((stage, index) => [stage.id, {
              status: index < activeIndex || (stage.id === event.stage && event.status === "complete")
                ? "complete"
                : stage.id === event.stage ? "active" : "queued",
              label: stage.id === event.stage ? event.label ?? stage.label : stage.label,
            }])));
          } else if (event.type === "error") {
            throw new Error(event.detail ?? "The analysis failed. Please retry.");
          } else if (event.type === "result" && event.data) {
            setData(event.data);
            finished = true;
          }
        }
        if (done) finished = true;
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not reach the local API. Start it using the backend command in the README.",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, productName, productDescription, researchQuestion, targetMarket, audienceContext, evidenceContext, priceInput]);

  const selected = getSelectedResult(data, selectedSize);
  const revenueLeader = useMemo(() => {
    if (!selected) return undefined;
    return selected.scenarios.reduce((best, scenario) =>
      scenario.model_revenue_index_per_100 > best.model_revenue_index_per_100 ? scenario : best,
    );
  }, [selected]);
  const comparison = useMemo(() => {
    if (!data) return [];
    return data.results.map((row) => {
      const winner = row.scenarios.reduce((best, scenario) =>
        scenario.model_revenue_index_per_100 > best.model_revenue_index_per_100 ? scenario : best,
      );
      return {
        size: row.sample_size,
        winner: winner.price,
        adoption: winner.model_adoption_percent,
      };
    });
  }, [data]);
  const chartScenarios =
    selected?.scenarios ??
    DEFAULT_PRICES.map((price) => ({
      price,
      buyers: 0,
      adoption_rate: 0,
      adoption_percent: 0,
      model_adoption_percent: 0,
      revenue_index_per_100: 0,
      model_revenue_index_per_100: 0,
      by_segment: [],
    }));
  const referencePrice = data?.prices[Math.floor(((data?.prices.length ?? 3) - 1) / 2)] ?? 499;
  const segmentResults =
    selected?.scenarios.find((scenario) => scenario.price === referencePrice)?.by_segment ?? [];
  const selectedUncertainty = data?.simulation_uncertainty.by_sample_size.find(
    (row) => row.sample_size === selectedSize,
  );

  function runAgainWithNewCohort() {
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    void runSimulation(nextSeed);
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <Link className="wordmark" href="/" aria-label="Population Lab home">
          <span className="wordmark-symbol">P</span>
          <span>POPULATION LAB</span>
        </Link>
        <div className="topbar-center">
          <span className="status-dot" />
          SYNTHETIC MARKET STUDY
        </div>
        <a className="topbar-link" href="#method">
          How it works <span aria-hidden="true">↗</span>
        </a>
      </header>

      <div className="dashboard" id="top">
        <aside className="left-column">
          <section className="setup-card" aria-labelledby="setup-title">
            <div className="section-heading">
              <div>
                <span className="micro-label">STUDY BRIEF</span>
                <h2 id="setup-title">What do you want to learn?</h2>
              </div>
              <span className="edit-mark" aria-hidden="true">↗</span>
            </div>

            <label className="field-label" htmlFor="product-name">PRODUCT OR SERVICE</label>
            <input id="product-name" className="research-input" value={productName} onChange={(event) => setProductName(event.target.value)} maxLength={80} />
            <label className="field-label input-label" htmlFor="product-description">WHAT DOES IT DO?</label>
            <textarea id="product-description" className="research-textarea" value={productDescription} onChange={(event) => setProductDescription(event.target.value)} rows={3} maxLength={1000} />

            <label className="field-label input-label" htmlFor="research-question">RESEARCH QUESTION</label>
            <textarea id="research-question" className="research-textarea question-textarea" value={researchQuestion} onChange={(event) => setResearchQuestion(event.target.value)} rows={2} maxLength={400} />

            <div className="research-input-row">
              <div>
                <label className="field-label input-label" htmlFor="target-market">TARGET MARKET</label>
                <input id="target-market" className="research-input" value={targetMarket} onChange={(event) => setTargetMarket(event.target.value)} maxLength={120} />
              </div>
              <div>
                <label className="field-label input-label" htmlFor="prices">PRICE POINTS · INR</label>
                <input id="prices" className="research-input" value={priceInput} onChange={(event) => setPriceInput(event.target.value)} aria-describedby="price-help" />
              </div>
            </div>
            <p className="field-help" id="price-help">Enter 2–5 prices separated by commas.</p>

            <label className="field-label input-label" htmlFor="audience-context">WHO SHOULD THE PANEL REPRESENT?</label>
            <textarea id="audience-context" className="research-textarea" value={audienceContext} onChange={(event) => setAudienceContext(event.target.value)} rows={3} maxLength={600} />

            <details className="evidence-details">
              <summary>Have existing research? Add context <span>OPTIONAL</span></summary>
              <div className="public-evidence-card">
                <div className="field-label">PUBLISHED INDIA CONTEXT</div>
                <p>Real survey findings on AI use and productivity needs. They do not tell us whether this product will sell at these prices.</p>
                <div className="public-evidence-links">
                  <a href="https://blog.google/intl/en-in/products/75-of-indians-desire-a-daily-growth-collaborator-google-kantar-report/" target="_blank" rel="noreferrer">Google × Kantar · 8,000+ people</a>
                  <a href="https://genai-india.sci.rutgers.edu/" target="_blank" rel="noreferrer">Rutgers India GenAI tracker · n=1,795</a>
                </div>
                <button
                  className="evidence-add-button"
                  type="button"
                  onClick={() => setEvidenceContext((current) => current.includes("Published India context") ? current : [current.trim(), INDIA_AI_RESEARCH_CONTEXT].filter(Boolean).join("\n\n"))}
                >
                  Add sourced context to this brief
                </button>
              </div>
              <label className="field-label input-label" htmlFor="evidence-context">EVIDENCE OR ASSUMPTIONS</label>
              <textarea id="evidence-context" className="research-textarea" placeholder="For example: 42 of 80 survey respondents said…" value={evidenceContext} onChange={(event) => setEvidenceContext(event.target.value)} rows={3} maxLength={1500} />
              <p className="field-help">Keep sources and sample sizes. Don’t include names, emails, or other personal information.</p>
            </details>

            <div className="divider" />
            <div className="field-label">ESTIMATION METHOD</div>
            <div className="mode-selector" role="group" aria-label="Estimation method">
              <button
                className={mode === "deepseek" ? "mode-button active" : "mode-button"}
                disabled={loading}
                onClick={() => {
                  setMode("deepseek");
                  setData(null);
                  setError("");
                }}
                type="button"
                aria-pressed={mode === "deepseek"}
              >
                DeepSeek AI
              </button>
              <button
                className={mode === "baseline" ? "mode-button active" : "mode-button"}
                disabled={loading}
                onClick={() => {
                  setMode("baseline");
                  setData(null);
                  setError("");
                }}
                type="button"
                aria-pressed={mode === "baseline"}
              >
                Formula baseline
              </button>
            </div>
            <p className="field-help mode-help">
              {mode === "deepseek"
                ? "One DeepSeek API call per run estimates segment responses. The key stays in the backend and never reaches the browser."
                : "Local hand-set curve. No API call; included as a comparison baseline."}
            </p>

            <div className="divider" />
            <div className="section-heading size-heading">
              <div>
                <span className="field-label">SYNTHETIC PEOPLE</span>
                <p className="field-help no-margin">Compare the same assumptions at different scales.</p>
              </div>
              <span className="size-current">{sampleLabel(selectedSize)}</span>
            </div>
            <div className="size-selector" role="group" aria-label="Select population size">
              {SAMPLE_SIZES.map((size) => (
                <button
                  className={selectedSize === size ? "size-button active" : "size-button"}
                  key={size}
                  onClick={() => setSelectedSize(size)}
                  type="button"
                  aria-pressed={selectedSize === size}
                >
                  {sampleLabel(size)}
                </button>
              ))}
            </div>

            <button
              className="run-button"
              type="button"
              onClick={() => void runSimulation(seed)}
              disabled={loading}
            >
              <span>
                {loading
                  ? "Estimating with " + (mode === "deepseek" ? "DeepSeek…" : "baseline…")
                  : mode === "deepseek"
                    ? "Analyze with DeepSeek"
                    : "Run baseline comparison"}
              </span>
              <span className="run-arrow" aria-hidden="true">{loading ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}</span>
            </button>
            <button
              className="seed-button"
              type="button"
              onClick={runAgainWithNewCohort}
              disabled={loading}
            >
              <span aria-hidden="true">⟳</span> Generate a new synthetic cohort
            </button>
          </section>

          <div className="assumption-note">
            <span className="note-star" aria-hidden="true">✳</span>
            <p>
              <strong>Illustrative by design.</strong> These profiles are
              generated from explicit assumptions, not collected from real people.
            </p>
          </div>
        </aside>

        <section className="results-column" aria-label="Simulation results">
          <div className="results-topline">
            <div className="eyebrow"><span>02</span> RESULTS / RUN {String(seed).padStart(3, "0")}</div>
            <div className="runtime">
              <span className="runtime-pulse" />
              {data
                ? data.runtime_ms < 1000
                  ? Math.round(data.runtime_ms) + " ms"
                  : (data.runtime_ms / 1000).toFixed(2) + " s"
                : "—"}
            </div>
            {data && (
              <span className="unit-tag model-tag">
                {data.mode === "deepseek" ? "DEEPSEEK · " + data.model_name : "LOCAL BASELINE"}
                {data.model_usage
                  ? " · " + formatNumber(data.model_usage.prompt_tokens + data.model_usage.completion_tokens) + " TOKENS"
                  : ""}
              </span>
            )}
          </div>

          {error && (
            <div className="api-error" role="status">
              <span className="error-mark">!</span>
              <span>{error}</span>
            </div>
          )}

          {loading && (
            <section className="workflow-card" aria-live="polite" aria-label="Live analysis progress">
              <div className="workflow-card-heading">
                <div className="workflow-pulse"><Sparkles size={15} /></div>
                <div>
                  <span className="micro-label">LIVE STUDY RUN</span>
                  <h2>{mode === "deepseek" ? "DeepSeek is analyzing your brief" : "Running the comparison"}</h2>
                </div>
                <span className="workflow-live-dot" />
              </div>
              <div className="workflow-stages">
                {WORKFLOW_STAGES.map((stage) => {
                  const current = workflow[stage.id];
                  return (
                    <div className={"workflow-stage " + (current?.status ?? "queued")} key={stage.id}>
                      <span className="workflow-stage-icon">
                        {current?.status === "complete" ? <Check size={13} /> : current?.status === "active" ? <LoaderCircle className="spin" size={13} /> : <Circle size={8} />}
                      </span>
                      <span>{current?.label ?? stage.label}</span>
                      {current?.status === "active" && <span className="workflow-now">IN PROGRESS</span>}
                    </div>
                  );
                })}
              </div>
              <p>Each named worker is a separate HTTP service exchanging validated NLIP messages. Only the estimator calls DeepSeek; panel profiles are fictional and generated by a seeded algorithm.</p>
            </section>
          )}

          <section className="hero-result">
            <div className="hero-result-copy">
              <span className="micro-label">
                EXPECTED REVENUE LEADER · {sampleLabel(selectedSize)} PEOPLE
              </span>
              <div className="hero-stat">
                <span>{revenueLeader ? formatPrice(revenueLeader.price) : "—"}</span>
                <span className="hero-stat-arrow" aria-hidden="true">↗</span>
              </div>
              <p>
                {revenueLeader
                ? "Model-implied revenue index per 100 synthetic people"
                  : "Run the study to see a result"}
              </p>
            </div>
            <div className="hero-result-stamp" aria-label="Synthetic estimate">
              <span>MODEL</span>
              <span>ESTIMATE</span>
              <span className="stamp-line" />
              <span className="stamp-size">N={sampleLabel(selectedSize)}</span>
            </div>
          </section>

          <div className="results-grid">
            <section className="panel adoption-panel">
              <div className="panel-heading">
                <div>
                  <span className="micro-label">PRICE TEST</span>
                  <h2>Estimated adoption</h2>
                </div>
                <span className="unit-tag">% OF PANEL</span>
              </div>
              <div className="chart">
                {chartScenarios.map((scenario, index) => (
                  <div className="chart-row" key={scenario.price}>
                    <div className="chart-price">{formatPrice(scenario.price)}</div>
                    <div className="bar-track">
                      <div
                        className={"bar-fill bar-fill-" + index}
                        style={{ width: Math.max(scenario.model_adoption_percent, 2) + "%" }}
                      />
                    </div>
                    <div className="chart-value">{scenario.model_adoption_percent}<span>%</span></div>
                    <div className="chart-count">{scenario.buyers}/{selectedSize}</div>
                  </div>
                ))}
                <div className="chart-axis"><span>0%</span><span>50%</span><span>100%</span></div>
              </div>
              <p className="panel-footnote">
                Probability comes from {data?.mode === "deepseek" ? "DeepSeek" : "the formula baseline"}; counts are seeded synthetic draws.
              </p>
            </section>

            <section className="panel segment-panel">
              <div className="panel-heading">
                <div>
                  <span className="micro-label">AUDIENCE MIX</span>
                  <h2>Response by segment</h2>
                </div>
              <span className="unit-tag">AT {formatPrice(referencePrice)}</span>
              </div>
              <div className="segment-list">
                {segmentResults.map((segment, index) => (
                  <div className="segment-row" key={segment.name}>
                    <div className="segment-name">
                      <span className={"segment-dot segment-dot-" + index} />
                      <span>{segment.name}</span>
                    </div>
                    <div className="segment-meter">
                      <div
                        className={"segment-meter-fill segment-meter-fill-" + index}
                        style={{ width: segment.model_adoption_percent + "%" }}
                      />
                    </div>
                    <div className="segment-percent">{segment.model_adoption_percent}%</div>
                    <div className="segment-count">{segment.buyers}/{segment.people}</div>
                  </div>
                ))}
                {!selected && <p className="empty-inline">Waiting for the simulation…</p>}
              </div>
              {segmentResults.some((segment) => segment.model_rationale) && (
                <div className="segment-rationales">
                  <span className="field-label">MODEL REASONS AT {formatPrice(referencePrice)}</span>
                  {segmentResults.map((segment) => (
                    <p key={segment.name}><strong>{segment.name}:</strong> {segment.model_rationale}</p>
                  ))}
                </div>
              )}
              <div className="segment-legend">
                {selected &&
                  Object.entries(selected.segments).map(([name, count]) => (
                    <span key={name}>
                      {Math.round((count / selected.sample_size) * 100)}% {name.toLowerCase()}
                    </span>
                  ))}
              </div>
            </section>
          </div>

          <section className="panel scale-panel">
            <div className="panel-heading scale-heading">
              <div>
                <span className="micro-label">SCALE CHECK</span>
                <h2>What changes as N grows?</h2>
              </div>
              <span className="same-seed"><span className="seed-dot" /> SAME MODEL · SEED {seed}</span>
            </div>
            <div className="scale-comparison">
              {SAMPLE_SIZES.map((size) => {
                const row = comparison.find((item) => item.size === size);
                return (
                  <button
                    className={selectedSize === size ? "scale-item selected" : "scale-item"}
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    type="button"
                    aria-pressed={selectedSize === size}
                  >
                    <span className="scale-size">{sampleLabel(size)}</span>
                    <span className="scale-caption">synthetic people</span>
                    <span className="scale-price">{row ? formatPrice(row.winner) : "—"}</span>
                    <span className="scale-caption">expected top revenue</span>
                    <span className="scale-adoption">{row ? row.adoption + "%" : "—"}</span>
                  </button>
                );
              })}
            </div>
            <p className="panel-footnote">
                Larger panels smooth seeded sampling noise. They don’t turn model estimates into observed customer behavior.
            </p>
          </section>

          <section className="panel uncertainty-panel" aria-labelledby="uncertainty-title">
            <div className="panel-heading">
              <div>
                <span className="micro-label">REPEATED COHORTS</span>
                <h2 id="uncertainty-title">How stable is the price ranking?</h2>
              </div>
              <span className="unit-tag">
                {data ? `${data.simulation_uncertainty.replicate_count} SEEDED RUNS` : "90% SIMULATION RANGE"}
              </span>
            </div>
            {selectedUncertainty ? (
              <div className="uncertainty-grid">
                {selectedUncertainty.scenarios.map((scenario, index) => (
                  <article className="uncertainty-card" key={scenario.price}>
                    <div className="uncertainty-card-top">
                      <strong>{formatPrice(scenario.price)}</strong>
                      <span className={"segment-dot segment-dot-" + index} />
                    </div>
                    <span className="field-label">ADOPTION · P05–P95</span>
                    <div className="uncertainty-range">
                      {scenario.adoption_percent.p05}–{scenario.adoption_percent.p95}%
                    </div>
                    <span className="uncertainty-median">
                      Median {scenario.adoption_percent.median}% · revenue index {formatNumber(scenario.revenue_index_per_100.median)}
                    </span>
                    <div className="uncertainty-winner">
                      <span>Top revenue across cohorts</span>
                      <strong>{scenario.top_revenue_probability_percent}%</strong>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="empty-inline">Run a study to compare repeated synthetic cohorts.</p>
            )}
            <p className="panel-footnote">
              {data?.simulation_uncertainty.interpretation ??
                "The interval will summarize variation across seeded fictional cohorts. It will not represent uncertainty about real customer demand."}
            </p>
          </section>

          <section className="bottom-grid">
            <div className="panel people-panel">
              <div className="panel-heading">
                <div>
                  <span className="micro-label">SYNTHETIC PANEL</span>
                  <h2>A few profiles in the crowd</h2>
                </div>
                <span className="unit-tag">FICTIONAL PROFILES</span>
              </div>
              <div className="people-list">
                {(data?.population_preview ?? []).slice(0, 3).map((person, index) => (
                  <article className="person-card" key={person.id}>
                    <div className={"person-avatar person-avatar-" + index}>
                      {person.segment === "Premium adopters"
                        ? "P"
                        : person.segment === "Mainstream"
                          ? "M"
                          : "V"}
                    </div>
                    <div className="person-copy">
                      <div className="person-title">
                        <strong>Panel {person.id}</strong>
                        <span>{person.age} years</span>
                      </div>
                      <p>
                        {person.segment} · Need {person.productivity_need}/5 · Price sensitivity{" "}
                        {person.price_sensitivity}/5
                      </p>
                    </div>
                    <span className="person-check" aria-label="Synthetic">✳</span>
                  </article>
                ))}
                {!data && <p className="empty-inline">Synthetic profiles appear here after a run.</p>}
              </div>
              <p className="panel-footnote">
                {data?.mode === "deepseek"
                  ? "In DeepSeek mode, choices use the segment-level probability; displayed profile traits are illustrative, not individual predictions."
                  : "The baseline formula uses generated income, need, and price-sensitivity traits to set each fictional profile’s probability."}
              </p>
            </div>

            <div className="method-card" id="method">
              <span className="micro-label">READ THE RESULT CAREFULLY</span>
              <h2>A model of assumptions,<br /><em>not a market forecast.</em></h2>
              <p>
                {data?.method_note ??
                  (mode === "deepseek"
                  ? "A privacy agent checks the brief before a separate estimator sends sanitized fields to DeepSeek. Set DEEPSEEK_API_KEY in backend/.env locally or in the Vercel project environment when deployed. No customer survey data is used."
                    : "The panel is synthetic and uses a simple price-response formula. Treat differences as an experiment in the simulator, not evidence about actual customers.")}
              </p>
              {data && (
                <div className="privacy-audit" aria-label="Privacy check summary">
                  <span className="micro-label">PRIVACY CHECK</span>
                  <strong>{data.privacy_audit.total_redactions} identifier{data.privacy_audit.total_redactions === 1 ? "" : "s"} redacted</strong>
                  <span>{Object.keys(data.privacy_audit.redacted_field_counts).length
                    ? Object.entries(data.privacy_audit.redacted_field_counts).map(([field, count]) => `${field}: ${count}`).join(" · ")
                    : "No matching patterns found in the study brief."}</span>
                </div>
              )}
              <button
                className="trace-toggle"
                type="button"
                onClick={() => setShowTrace((visible) => !visible)}
                aria-expanded={showTrace}
              >
                <span>{showTrace ? "Hide" : "Inspect"} NLIP message trace</span>
                <span aria-hidden="true">{showTrace ? "−" : "+"}</span>
              </button>
            </div>
          </section>

          {showTrace && (
            <section className="panel trace-panel" aria-label="NLIP message trace">
              <div className="panel-heading">
                <div>
                  <span className="micro-label">RUN TRACE</span>
                  <h2>Structured messages over NLIP</h2>
                </div>
                <span className="unit-tag">{data?.nlip_trace.length ?? 0} MESSAGES</span>
              </div>
              <div className="trace-list">
                {(data?.nlip_trace ?? []).map((entry: NlipTraceEntry, index) => (
                  <article className="trace-card" key={entry.action}>
                    <div className="trace-index">0{index + 1}</div>
                    <div className="trace-body">
                      <div className="trace-route">
                        <strong>{entry.sender.replace(/_/g, " ")}</strong>
                        <span aria-hidden="true">→</span>
                        <strong>{entry.recipient.replace(/_/g, " ")}</strong>
                      </div>
                      <div className="trace-meta">
                        <span>{entry.action}</span>
                        <span>{entry.format} / {entry.subformat}</span>
                        <span>{entry.request_bytes} B in · {entry.response_bytes} B out</span>
                      </div>
                      <div className="trace-meta">
                        <span>{entry.transport} · HTTP {entry.http_status}</span>
                        <span>{entry.elapsed_ms} ms · {entry.attempts} attempt{entry.attempts === 1 ? "" : "s"}</span>
                      </div>
                      <pre>{JSON.stringify({ action: entry.action, request: entry.request_preview, response: entry.response_preview }, null, 2)}</pre>
                    </div>
                  </article>
                ))}
                {!data && <p className="empty-inline">Run the simulation to inspect its NLIP exchange.</p>}
              </div>
            </section>
          )}
        </section>
      </div>

      <footer className="footer">
        <span>POPULATION LAB / EARLY PROTOTYPE</span>
        <span>NO REAL PEOPLE · NO PREDICTIVE CLAIMS</span>
        <span>SEED {seed} · {data?.runtime_ms ?? "—"} MS</span>
      </footer>
    </main>
  );
}
