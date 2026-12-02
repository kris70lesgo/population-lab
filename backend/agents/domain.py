from __future__ import annotations

import math
import random
from collections import defaultdict
from typing import Any

SEGMENTS = {
    "Value seekers": {"share": 0.40, "income": (25000, 55000), "midpoint": 420},
    "Mainstream": {"share": 0.35, "income": (45000, 100000), "midpoint": 650},
    "Premium adopters": {"share": 0.25, "income": (90000, 150000), "midpoint": 900},
}
PRICES = [299, 499, 799]
ALLOWED_SIZES = {10, 100, 1000}


def quotas(sample_size: int) -> dict[str, int]:
    raw = {name: sample_size * details["share"] for name, details in SEGMENTS.items()}
    counts = {name: math.floor(value) for name, value in raw.items()}
    remainder = sample_size - sum(counts.values())
    ranked = sorted(SEGMENTS, key=lambda name: raw[name] - counts[name], reverse=True)
    for name in ranked[:remainder]:
        counts[name] += 1
    return counts


def build_synthetic_panel(seed: int, sample_size: int = 1000) -> list[dict[str, Any]]:
    """Build fictional profiles from explicit assumptions, never from people."""
    panel: list[dict[str, Any]] = []
    for segment_index, (segment, details) in enumerate(SEGMENTS.items()):
        rng = random.Random(seed + (segment_index + 1) * 10_007)
        low_income, high_income = details["income"]
        for index in range(quotas(sample_size)[segment]):
            panel.append(
                {
                    "id": f"{segment_index + 1}-{index + 1:04d}",
                    "segment": segment,
                    "age": rng.randint(18, 35),
                    "monthly_income": int(round(rng.uniform(low_income, high_income) / 1000) * 1000),
                    "productivity_need": rng.randint(1, 5),
                    "price_sensitivity": rng.randint(1, 5),
                    "choice_draw": rng.random(),
                }
            )
    return panel


def select_stratified_panel(
    panel: list[dict[str, Any]], sample_size: int
) -> list[dict[str, Any]]:
    wanted = quotas(sample_size)
    by_segment: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for person in panel:
        by_segment[person["segment"]].append(person)
    return [person for segment in SEGMENTS for person in by_segment[segment][: wanted[segment]]]


def adoption_probability(person: dict[str, Any], price: int) -> float:
    segment_details = SEGMENTS[person["segment"]]
    income_midpoint = sum(segment_details["income"]) / 2
    income_lift = (person["monthly_income"] - income_midpoint) / 2500
    willingness_to_pay = (
        segment_details["midpoint"]
        + (person["productivity_need"] - 3) * 75
        - (person["price_sensitivity"] - 3) * 45
        + income_lift
    )
    scale = 78 + person["price_sensitivity"] * 5
    return 1 / (1 + math.exp(max(-30, min(30, (price - willingness_to_pay) / scale))))


def _price_value(values: dict[Any, Any], price: int, default: Any = None) -> Any:
    """NLIP's JSON round-trip converts integer dictionary keys into strings."""
    return values.get(price, values.get(str(price), default))


def simulate_choices(
    panel: list[dict[str, Any]],
    prices: list[int],
    sample_sizes: list[int],
    behavior_model: dict[str, dict[int, float]] | None = None,
    model_reasons: dict[str, dict[int, str]] | None = None,
) -> list[dict[str, Any]]:
    all_results: list[dict[str, Any]] = []
    for sample_size in sample_sizes:
        people = select_stratified_panel(panel, sample_size)
        price_results = []
        for price in prices:
            segment_counts: dict[str, dict[str, int]] = {
                segment: {"people": 0, "buyers": 0} for segment in SEGMENTS
            }
            buyers = 0
            estimated_buyers = 0.0
            for person in people:
                probability = (
                    _price_value(behavior_model[person["segment"]], price)
                    if behavior_model is not None
                    else adoption_probability(person, price)
                )
                adopts = person["choice_draw"] < probability
                buyers += int(adopts)
                estimated_buyers += probability
                segment_counts[person["segment"]]["people"] += 1
                segment_counts[person["segment"]]["buyers"] += int(adopts)
            adoption_rate = buyers / sample_size
            estimated_adoption_rate = estimated_buyers / sample_size
            price_results.append(
                {
                    "price": price,
                    "buyers": buyers,
                    "adoption_rate": round(adoption_rate, 4),
                    "adoption_percent": round(adoption_rate * 100, 1),
                    "model_adoption_percent": round(estimated_adoption_rate * 100, 1),
                    "revenue_index_per_100": round(adoption_rate * price * 100),
                    "model_revenue_index_per_100": round(estimated_adoption_rate * price * 100),
                    "by_segment": [
                        {
                            "name": segment,
                            "people": counts["people"],
                            "buyers": counts["buyers"],
                            "adoption_percent": round(
                                counts["buyers"] / max(counts["people"], 1) * 100, 1
                            ),
                            "model_adoption_percent": round(
                                (
                                    _price_value(behavior_model[segment], price)
                                    if behavior_model is not None
                                    else sum(
                                        adoption_probability(person, price)
                                        for person in people
                                        if person["segment"] == segment
                                    ) / max(counts["people"], 1)
                                )
                                * 100,
                                1,
                            ),
                            "model_rationale": (
                                _price_value(model_reasons.get(segment, {}), price, "")
                                if model_reasons is not None
                                else ""
                            ),
                        }
                        for segment, counts in segment_counts.items()
                    ],
                }
            )
        top_revenue = max(
            price_results, key=lambda result: result["model_revenue_index_per_100"]
        )
        all_results.append(
            {
                "sample_size": sample_size,
                "segments": quotas(sample_size),
                "scenarios": price_results,
                "top_revenue_price": top_revenue["price"],
            }
        )
    return all_results


def _percentile(values: list[float], percentile: float) -> float:
    ordered = sorted(values)
    if not ordered:
        return 0.0
    position = (len(ordered) - 1) * percentile
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return ordered[lower]
    fraction = position - lower
    return ordered[lower] + (ordered[upper] - ordered[lower]) * fraction


def simulate_uncertainty(
    seed: int,
    prices: list[int],
    sample_sizes: list[int],
    behavior_model: dict[str, dict[int, float]] | None,
    model_reasons: dict[str, dict[int, str]] | None,
    replicate_count: int = 100,
) -> dict[str, Any]:
    """Repeat the seeded synthetic experiment under the same assumptions."""
    observed: dict[int, dict[int, dict[str, list[float]]]] = {
        size: {
            price: {"adoption": [], "revenue": []}
            for price in prices
        }
        for size in sample_sizes
    }
    winner_counts: dict[int, dict[int, float]] = {
        size: {price: 0.0 for price in prices} for size in sample_sizes
    }

    for replicate in range(replicate_count):
        replicate_seed = (seed + (replicate + 1) * 1_000_003) % 2_147_483_647
        panel = build_synthetic_panel(replicate_seed, max(sample_sizes))
        results = simulate_choices(
            panel=panel,
            prices=prices,
            sample_sizes=sample_sizes,
            behavior_model=behavior_model,
            model_reasons=model_reasons,
        )
        for row in results:
            size = row["sample_size"]
            scenarios = row["scenarios"]
            best_revenue = max(scenario["revenue_index_per_100"] for scenario in scenarios)
            winners = [scenario for scenario in scenarios if scenario["revenue_index_per_100"] == best_revenue]
            for winner in winners:
                winner_counts[size][winner["price"]] += 1 / len(winners)
            for scenario in scenarios:
                bucket = observed[size][scenario["price"]]
                bucket["adoption"].append(scenario["adoption_percent"])
                bucket["revenue"].append(scenario["revenue_index_per_100"])

    by_sample_size = []
    for size in sample_sizes:
        scenarios = []
        for price in prices:
            values = observed[size][price]
            scenarios.append({
                "price": price,
                "adoption_percent": {
                    "p05": round(_percentile(values["adoption"], 0.05), 1),
                    "median": round(_percentile(values["adoption"], 0.5), 1),
                    "p95": round(_percentile(values["adoption"], 0.95), 1),
                },
                "revenue_index_per_100": {
                    "p05": round(_percentile(values["revenue"], 0.05)),
                    "median": round(_percentile(values["revenue"], 0.5)),
                    "p95": round(_percentile(values["revenue"], 0.95)),
                },
                "top_revenue_probability_percent": round(
                    winner_counts[size][price] / replicate_count * 100, 1
                ),
            })
        by_sample_size.append({"sample_size": size, "scenarios": scenarios})

    return {
        "replicate_count": replicate_count,
        "interval": "p05-p95",
        "interpretation": (
            "Simulation variability across independently seeded fictional cohorts under fixed assumptions. "
            "This is not a confidence interval for real-world demand and does not include model-estimation uncertainty."
        ),
        "by_sample_size": by_sample_size,
    }


def summarize_results(results: list[dict[str, Any]], prices: list[int]) -> dict[str, Any]:
    return {
        "sample_sizes": [row["sample_size"] for row in results],
        "largest_panel": max(row["sample_size"] for row in results),
        "price_points": prices,
        "segment_shares": {name: round(details["share"] * 100) for name, details in SEGMENTS.items()},
    }
