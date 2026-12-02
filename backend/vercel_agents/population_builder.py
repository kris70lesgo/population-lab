"""Vercel entrypoint for the population builder NLIP service."""
import os

os.environ["AGENT_ROLE"] = "population_builder"

from agent_service import app  # noqa: E402
