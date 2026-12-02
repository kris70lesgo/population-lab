"""Vercel entrypoint for the insights analyst NLIP service."""
import os

os.environ["AGENT_ROLE"] = "insights_analyst"

from agent_service import app  # noqa: E402
