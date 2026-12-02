"""Vercel entrypoint for the behavior estimator NLIP service."""
import os

os.environ["AGENT_ROLE"] = "behavior_estimator"

from agent_service import app  # noqa: E402
