"""Vercel entrypoint for the privacy guard NLIP service."""
import os

os.environ["AGENT_ROLE"] = "privacy_guard"

from agent_service import app  # noqa: E402
