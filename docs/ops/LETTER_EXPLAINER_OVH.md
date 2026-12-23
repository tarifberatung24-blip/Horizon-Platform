# Letter explanation provider (OVHcloud AI Endpoints, EU)

Code: `lib/letters/explainer-ai.ts`. Provider order is by configuration only:
`OVH_AI_ENDPOINTS_ACCESS_TOKEN` (OVH, model `Qwen3.8-27B`), else `MISTRAL_API_KEY`, else `GROQ_API_KEY`.
There is no automatic failover: a letter is never re-sent to a second provider. To go back to
the previous provider, remove the OVH token from the host.

- Endpoint: `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions` (OpenAI-compatible).
- Qwen3.8 thinks before it answers: answers take about 17 s, so the code allows 120 s and 8000 output tokens (4000 for the reply draft).
- The provider is stored with each result (`ovh:Qwen3.8-27B`).
- Billing is per token only (EUR 0.40 / 2.70 per million input / output tokens); nothing runs or costs when no letter is uploaded.

**Status boundary:** this note does not show that the token is set on Fly, that the OVH data
processing agreement covers this use, or that the privacy notice names OVH. The owner must check
these before real letters are sent: set the token only as a Fly secret for app `vzgplatform`,
keep the signed OVH data processing agreement, and make sure the privacy notice names the provider.
