"""Vercel entrypoint for the consumer panel NLIP service."""
import os

os.environ["AGENT_ROLE"] = "consumer_panel"

from agent_service import app  # noqa: E402
