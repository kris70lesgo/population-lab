"""Vercel service entrypoint for the insights analyst."""
import os

os.environ["AGENT_ROLE"] = "insights_analyst"

from agent_service import app  # noqa: E402
