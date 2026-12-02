export type SegmentResult = {
  name: string;
  people: number;
  buyers: number;
  adoption_percent: number;
  model_adoption_percent: number;
  model_rationale: string;
};

export type ScenarioResult = {
  price: number;
  buyers: number;
  adoption_rate: number;
  adoption_percent: number;
  model_adoption_percent: number;
  revenue_index_per_100: number;
  model_revenue_index_per_100: number;
  by_segment: SegmentResult[];
};

export type SampleSizeResult = {
  sample_size: number;
  segments: Record<string, number>;
  scenarios: ScenarioResult[];
  top_revenue_price: number;
};

export type UncertaintyScenario = {
  price: number;
  adoption_percent: { p05: number; median: number; p95: number };
  revenue_index_per_100: { p05: number; median: number; p95: number };
  top_revenue_probability_percent: number;
};

export type SimulationUncertainty = {
  replicate_count: number;
  interval: "p05-p95";
  interpretation: string;
  by_sample_size: {
    sample_size: number;
    scenarios: UncertaintyScenario[];
  }[];
};

export type PopulationPerson = {
  id: string;
  segment: string;
  age: number;
  monthly_income: number;
  productivity_need: number;
  price_sensitivity: number;
  choice_draw: number;
};

export type NlipTraceEntry = {
  sender: string;
  recipient: string;
  action: string;
  format: string;
  subformat: string;
  conversation_id: string;
  request_bytes: number;
  response_bytes: number;
  transport: "HTTP";
  http_status: number;
  elapsed_ms: number;
  attempts: number;
  request_preview: Record<string, unknown>;
  response_preview: Record<string, unknown>;
};

export type PrivacyAudit = {
  redaction_counts: Record<string, number>;
  redacted_field_counts: Record<string, number>;
  total_redactions: number;
  policy: string;
};

export type SimulationResponse = {
  product_name: string;
  research_question: string;
  target_market: string;
  audience_context: string;
  mode: "deepseek" | "baseline";
  model_name: string;
  model_usage: { prompt_tokens: number; completion_tokens: number } | null;
  model_estimates: {
    segment: string;
    price: number;
    adoption_probability: number;
    rationale: string;
  }[];
  prices: number[];
  seed: number;
  results: SampleSizeResult[];
  simulation_uncertainty: SimulationUncertainty;
  population_preview: PopulationPerson[];
  agent_summary: {
    sample_sizes: number[];
    largest_panel: number;
    price_points: number[];
    segment_shares: Record<string, number>;
  };
  privacy_audit: PrivacyAudit;
  nlip_trace: NlipTraceEntry[];
  runtime_ms: number;
  method_note: string;
};

export type WorkflowEvent = {
  type: "progress" | "result" | "error";
  stage?: string;
  label?: string;
  status?: "active" | "complete";
  detail?: string;
  data?: SimulationResponse;
};
