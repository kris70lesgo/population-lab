# ADR 001: Separate NLIP agent services

- **Status:** Accepted
- **Context:** The first prototype wrapped in-process function calls in NLIP messages. That made the UI trace look like agent communication without independent service boundaries. The hackathon needs a working, inspectable multi-agent use case.
- **Decision:** Run a coordinator and five role-specific FastAPI workers as separate processes on loopback ports. The coordinator sends structured JSON messages built with the official NLIP SDK, uses a conversation token and a generated shared service credential, and validates the reply route before accepting data. Workers permit only the coordinator and one registered action per role.
- **Model boundary:** A privacy guard redacts common direct identifiers from brief fields before the behavior estimator calls DeepSeek. The estimator sanitizes again. Only that service has a model API key. Population generation, panel sampling, and summary are deterministic Python services.
- **Consequences:** Agent handoffs are observable HTTP requests with status, latency, retry count, and request/response byte sizes. Workers can be deployed separately later. The launcher is optimized for a local demo, not production secret rotation, deployment hardening, or public internet exposure.
- **Limitations:** Regex detection is incomplete and can have false positives. Synthetic profiles are fictional assumptions, not representative respondents. Model estimates and simulated outcomes are not validated market research.
