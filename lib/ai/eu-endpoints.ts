/** The two EU AI endpoints named in the privacy notice. No keys here, only fixed addresses and models. */

/** OVHcloud AI Endpoints (EU, OpenAI-compatible). Qwen3.8 thinks first, so it needs room and time. */
export const OVH_ENDPOINT = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions"
export const OVH_MODEL = "Qwen3.8-27B"

/** Mistral's EU endpoint: only the fallback when OVH fails. */
export const MISTRAL_ENDPOINT = "https://api.eu.mistral.ai/v1/chat/completions"
export const MISTRAL_MODEL = "mistral-small-latest"
