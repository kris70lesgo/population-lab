"""Vercel service entrypoint for the behavior estimator."""
import os

os.environ["AGENT_ROLE"] = "behavior_estimator"

from agent_service import app  # noqa: E402
