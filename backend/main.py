from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any, Literal
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from nlip_sdk.nlip import NLIP_Factory, NLIP_Message
from pydantic import BaseModel, Field

from agents.domain import ALLOWED_SIZES, PRICES, SEGMENTS, select_stratified_panel

AGENTS = {
    "privacy_guard": os.getenv("PRIVACY_GUARD_URL", "http://127.0.0.1:8101"),
    "behavior_estimator": os.getenv("BEHAVIOR_ESTIMATOR_URL", "http://127.0.0.1:8102"),
    "population_builder": os.getenv("POPULATION_BUILDER_URL", "http://127.0.0.1:8103"),
    "consumer_panel": os.getenv("CONSUMER_PANEL_URL", "http://127.0.0.1:8104"),
    "insights_analyst": os.getenv("INSIGHTS_ANALYST_URL", "http://127.0.0.1:8105"),
}

app = FastAPI(
    title="Population Lab Coordinator",
    description="Coordinates a reproducible synthetic-market study through independent NLIP HTTP agents.",
    version="0.2.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000", "http://127.0.0.1:3000",
        "http://localhost:3001", "http://127.0.0.1:3001",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class SimulationRequest(BaseModel):
    sample_sizes: list[Literal[10, 100, 1000]] = Field(default_factory=lambda: [10, 100, 1000], min_length=1, max_length=3)
    seed: int = Field(default=17, ge=0, le=2_147_483_647)
    product_name: str = Field(default="AI productivity subscription", min_length=2, max_length=80)
    product_description: str = Field(default="A monthly AI productivity subscription for people who want to save time on everyday work.", min_length=10, max_length=1000)
    research_question: str = Field(default="Which monthly price is most promising for this product?", min_length=5, max_length=400)
    target_market: str = Field(default="India", min_length=2, max_length=120)
    audience_context: str = Field(default="Adults aged 18–35, split across value seekers, mainstream buyers, and premium adopters.", min_length=5, max_length=600)
    evidence_context: str = Field(default="", max_length=1500)
    prices: list[int] = Field(default_factory=lambda: PRICES.copy(), min_length=2, max_length=5)
    replicate_count: int = Field(default=100, ge=20, le=200)
    mode: Literal["deepseek", "baseline"] = "deepseek"


def _preview(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    if action == "sanitize_brief":
        return {"fields_checked": sorted(payload.get("brief", {}).keys()), "policy": "redact-common-identifiers-v1"}
    if action == "estimate_segments":
        return {"price_points": payload["prices"], "segment_count": len(payload["segments"]), "brief_fields": sorted(payload["brief"])}
    if action == "build_population":
        return {"requested_size": payload["population_size"], "seed": payload["seed"]}
    if action == "simulate_choices":
        return {"population_size": len(payload["population"]), "prices": payload["prices"], "sample_sizes": payload["sample_sizes"], "replicate_count": payload["replicate_count"], "behavior_model": payload.get("model_name", "local-baseline")}
    if action == "summarize_results":
        return {"sample_sizes": [row["sample_size"] for row in payload["results"]], "price_points": payload["prices"]}
    return {"keys": sorted(payload)}


def _response_preview(action: str, result: dict[str, Any]) -> dict[str, Any]:
    if action == "sanitize_brief":
        return {key: result[key] for key in ("redaction_counts", "redacted_field_counts", "total_redactions", "policy")}
    if action == "estimate_segments":
        return {"model_name": result["model_name"], "estimate_count": len(result["model_estimates"]), "model_usage": result["model_usage"]}
    if action == "build_population":
        return {"population_size": len(result["population"])}
    if action == "simulate_choices":
        return {
            "sample_sizes": [row["sample_size"] for row in result["results"]],
            "scenario_count": sum(len(row["scenarios"]) for row in result["results"]),
            "uncertainty_replicates": result["simulation_uncertainty"]["replicate_count"],
        }
    return result


async def _send_nlip(
    recipient: str,
    action: str,
    payload: dict[str, Any],
    conversation_id: str,
    trace: list[dict[str, Any]],
) -> dict[str, Any]:
    sender = "market_coordinator"
    request = NLIP_Factory.create_json(
        {"sender": sender, "recipient": recipient, "action": action, "payload": payload},
        messagetype="request", label=action,
    )
    request.add_conversation_token(conversation_id)
    inbound = NLIP_Message.model_validate_json(request.to_json())
    secret = os.getenv("AGENT_SHARED_SECRET", "").strip()
    in_vercel = os.getenv("VERCEL") == "1"
    if not secret and not in_vercel:
        raise HTTPException(status_code=503, detail="Agent service authentication is not configured. Start the app with npm run dev:all.")

    response: httpx.Response | None = None
    attempts = 0
    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90.0, connect=3.0)) as client:
            for attempts in (1, 2):
                try:
                    response = await client.post(
                        f"{AGENTS[recipient].rstrip('/')}/nlip/",
                        content=inbound.to_json(),
                        headers={**({"Authorization": f"Bearer {secret}"} if secret else {}), "Content-Type": "application/json"},
                    )
                    if response.status_code < 500 or attempts == 2:
                        break
                except (httpx.ConnectError, httpx.TimeoutException):
                    if attempts == 2:
                        raise
                    await asyncio.sleep(0.15)
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail=f"The {recipient} agent timed out.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail=f"Could not reach the {recipient} agent. Start the full app with npm run dev:all.") from exc

    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    if response is None:
        raise HTTPException(status_code=502, detail=f"The {recipient} agent returned no response.")
    if response.is_error:
        # Avoid returning upstream bodies because they may contain private request data.
        detail = f"The {recipient} agent returned HTTP {response.status_code}."
        try:
            detail = response.json().get("detail", detail)
        except ValueError:
            pass
        raise HTTPException(status_code=response.status_code if response.status_code < 500 else 502, detail=str(detail)[:300])
    try:
        outbound = NLIP_Message.model_validate_json(response.text)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=f"The {recipient} agent returned an invalid NLIP message.") from exc
    content = outbound.content
    if (
        outbound.messagetype != "response"
        or outbound.format != "structured"
        or outbound.subformat.upper() != "JSON"
        or not isinstance(content, dict)
        or content.get("sender") != recipient
        or content.get("recipient") != sender
        or content.get("action") != f"{action}.result"
        or outbound.extract_conversation_token() != conversation_id
        or not isinstance(content.get("payload"), dict)
    ):
        raise HTTPException(status_code=502, detail=f"The {recipient} agent response failed NLIP route validation.")

    result = content["payload"]
    trace.append({
        "sender": sender, "recipient": recipient, "action": action,
        "format": inbound.format, "subformat": inbound.subformat,
        "conversation_id": conversation_id,
        "request_bytes": len(inbound.to_json().encode("utf-8")),
        "response_bytes": len(outbound.to_json().encode("utf-8")),
        "transport": "HTTP", "http_status": response.status_code,
        "elapsed_ms": elapsed_ms, "attempts": attempts,
        "request_preview": _preview(action, payload),
        "response_preview": _response_preview(action, result),
    })
    return result


async def run_experiment(request: SimulationRequest, progress=None) -> dict[str, Any]:
    started = time.perf_counter()
    sizes = sorted(set(request.sample_sizes))
    if any(price < 49 or price > 9999 for price in request.prices):
        raise HTTPException(status_code=422, detail="Price points must be between ₹49 and ₹9,999.")
    if len(set(request.prices)) != len(request.prices):
        raise HTTPException(status_code=422, detail="Price points must be unique.")

    brief = request.model_dump(exclude={"sample_sizes", "seed", "prices", "replicate_count", "mode"})
    trace: list[dict[str, Any]] = []
    conversation_id = str(uuid4())
    if progress:
        await progress({"stage": "brief", "label": "Study brief validated", "status": "complete"})
        await progress({"stage": "privacy", "label": "Checking and redacting direct identifiers", "status": "active"})
    privacy_result = await _send_nlip("privacy_guard", "sanitize_brief", {"brief": brief}, conversation_id, trace)
    safe_brief = privacy_result["brief"]
    privacy_audit = {key: privacy_result[key] for key in ("redaction_counts", "redacted_field_counts", "total_redactions", "policy")}
    if progress:
        await progress({"stage": "privacy", "label": f"Privacy check complete · {privacy_audit['total_redactions']} redactions", "status": "complete"})

    behavior_model = None
    model_reasons = None
    model_usage = None
    model_estimates: list[dict[str, Any]] = []
    model_name = "local-logistic-baseline"
    model_note = "Local algorithmic baseline using a declared hand-set willingness-to-pay curve; not an AI model or validated market research."
    if request.mode == "deepseek":
        if progress:
            await progress({"stage": "model", "label": "Estimating segment responses with DeepSeek", "status": "active"})
        segments = [{
            "name": name,
            "share_percent": round(details["share"] * 100),
            "monthly_income_range_inr": list(details["income"]),
            "description": {
                "Value seekers": "More budget constrained and price sensitive.",
                "Mainstream": "Balances utility and monthly cost.",
                "Premium adopters": "Higher willingness to pay for useful features.",
            }[name],
        } for name, details in SEGMENTS.items()]
        estimate = await _send_nlip("behavior_estimator", "estimate_segments", {
            "brief": safe_brief, "prices": request.prices, "segments": segments,
        }, conversation_id, trace)
        behavior_model = estimate["behavior_model"]
        model_reasons = estimate["model_reasons"]
        model_name = estimate["model_name"]
        model_usage = estimate["model_usage"]
        model_note = estimate["model_note"]
        model_estimates = estimate["model_estimates"]
        if progress:
            await progress({"stage": "model", "label": f"Received {len(model_estimates)} model estimates", "status": "complete"})
    elif progress:
        await progress({"stage": "model", "label": "Using local formula baseline (no AI call)", "status": "complete"})

    if progress:
        await progress({"stage": "population", "label": "Generating the synthetic population", "status": "active"})
    population_result = await _send_nlip("population_builder", "build_population", {
        "population_size": max(sizes), "seed": request.seed,
    }, conversation_id, trace)
    if progress:
        await progress({"stage": "population", "label": "Population generated from declared assumptions", "status": "complete"})
        await progress({"stage": "simulation", "label": f"Simulating {request.replicate_count} seeded cohorts across prices and panel sizes", "status": "active"})
    choice_result = await _send_nlip("consumer_panel", "simulate_choices", {
        "population": population_result["population"],
        "prices": request.prices, "sample_sizes": sizes, "seed": request.seed,
        "replicate_count": request.replicate_count,
        "behavior_model": behavior_model, "model_reasons": model_reasons,
        "model_name": model_name,
    }, conversation_id, trace)
    if progress:
        await progress({"stage": "simulation", "label": f"{request.replicate_count} seeded cohorts compared", "status": "complete"})
        await progress({"stage": "analysis", "label": "Summarizing price scenarios", "status": "active"})
    analyst_result = await _send_nlip("insights_analyst", "summarize_results", {
        "results": choice_result["results"], "prices": request.prices,
    }, conversation_id, trace)
    if progress:
        await progress({"stage": "analysis", "label": "Scenario analysis complete", "status": "complete"})

    method_note = model_note
    method_note += " DeepSeek supplied segment-level hypotheses; the deterministic simulator sampled fictional profiles using those probabilities." if request.mode == "deepseek" else " The local simulator applied the hand-set formula to fictional profiles."
    method_note += " The privacy agent uses pattern-based redaction for common direct identifiers; it is a prototype filter and does not guarantee removal of all sensitive data. These are not validated market forecasts."
    return {
        "product_name": safe_brief["product_name"], "research_question": safe_brief["research_question"],
        "target_market": safe_brief["target_market"], "audience_context": safe_brief["audience_context"],
        "mode": request.mode, "model_name": model_name, "model_usage": model_usage,
        "model_estimates": model_estimates, "prices": request.prices, "seed": request.seed,
        "results": choice_result["results"], "simulation_uncertainty": choice_result["simulation_uncertainty"],
        "population_preview": select_stratified_panel(population_result["population"], max(sizes))[:8],
        "agent_summary": analyst_result["summary"], "privacy_audit": privacy_audit,
        "nlip_trace": trace, "runtime_ms": round((time.perf_counter() - started) * 1000, 2),
        "method_note": method_note,
    }


@app.get("/api/health")
async def health() -> dict[str, Any]:
    results: dict[str, Any] = {}
    async with httpx.AsyncClient(timeout=2.0) as client:
        async def check(name: str, url: str) -> tuple[str, dict[str, Any]]:
            start = time.perf_counter()
            try:
                response = await client.get(f"{url.rstrip('/')}/health")
                details = response.json() if response.is_success else {}
                status = {"status": "ok" if response.is_success else "error", "http_status": response.status_code, "latency_ms": round((time.perf_counter() - start) * 1000, 2)}
                if name == "behavior_estimator":
                    status["deepseek_configured"] = bool(details.get("deepseek_configured", False))
                return name, status
            except httpx.HTTPError:
                return name, {"status": "offline"}
        results = dict(await asyncio.gather(*(check(name, url) for name, url in AGENTS.items())))
    return {
        "status": "ok" if all(agent["status"] == "ok" for agent in results.values()) else "degraded",
        "service": "population-lab-coordinator", "deepseek_configured": results["behavior_estimator"].get("deepseek_configured", False),
        "agents": results,
    }


@app.post("/api/simulate")
async def simulate(request: SimulationRequest) -> dict[str, Any]:
    return await run_experiment(request)


@app.post("/api/simulate/stream")
async def simulate_stream(request: SimulationRequest) -> StreamingResponse:
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()

    async def report(stage: dict[str, Any]) -> None:
        await queue.put({"type": "progress", **stage})

    async def event_stream():
        task = asyncio.create_task(run_experiment(request, progress=report))
        try:
            while not task.done() or not queue.empty():
                try:
                    yield f"data: {json.dumps(await asyncio.wait_for(queue.get(), timeout=0.2), ensure_ascii=False)}\n\n"
                except asyncio.TimeoutError:
                    continue
            yield f"data: {json.dumps({'type': 'result', 'data': await task}, ensure_ascii=False)}\n\n"
        except HTTPException as exc:
            task.cancel()
            yield f"data: {json.dumps({'type': 'error', 'detail': exc.detail}, ensure_ascii=False)}\n\n"
        except Exception:
            task.cancel()
            yield f"data: {json.dumps({'type': 'error', 'detail': 'The analysis failed unexpectedly. Check the API logs and retry.'})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
