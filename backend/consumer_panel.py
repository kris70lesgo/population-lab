"""Vercel service entrypoint for the consumer panel."""
import os

os.environ["AGENT_ROLE"] = "consumer_panel"

from agent_service import app  # noqa: E402
