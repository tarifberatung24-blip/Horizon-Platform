// Everything comes from the environment. No secret is ever logged.
const json = (value) => (value ? JSON.parse(value) : {});

export function loadConfig(env = process.env) {
  const need = (name) => {
    if (!env[name]) throw new Error(`${name} is not set`);
    return env[name];
  };
  const voiceFor = (lang, prefix) => {
    // A language with its own server takes nothing from the common one: its voice names mean nothing there.
    const own = `_${lang.toUpperCase()}`;
    const get = (name) => env[`${prefix}_${name}${env[`${prefix}_URL${own}`] ? own : ""}`];
    return get("URL") && { url: get("URL"), kind: get("KIND") ?? "piper", key: env.TTS_KEY, voice: get("VOICE"), lang, languageCode: get("CODE") ?? "de-DE", ...(get("BUFFER_MS") ? { bufferMs: Number(get("BUFFER_MS")) } : {}) };
  };
  return {
    port: Number(env.AGENT_PORT ?? 9092),
    dataDir: env.AGENT_DATA_DIR ?? "./calls",
    spoolDir: env.ASTERISK_SPOOL ?? "/var/spool/asterisk/outgoing",
    /** How Asterisk reaches a number, e.g. "PJSIP/{number}@line". */
    dialTemplate: env.DIAL_TEMPLATE ?? "PJSIP/{number}@line",
    ringSeconds: Number(env.RING_SECONDS ?? 45),
    maxCallMs: Number(env.MAX_CALL_MINUTES ?? 15) * 60_000,
    /** Only these numbers can be called. Empty means none, so a wrong setup cannot ring a real office. */
    allowedNumbers: (env.ALLOWED_NUMBERS ?? "").split(",").map((n) => n.trim()).filter(Boolean),
    stt: { url: need("STT_URL"), key: env.STT_KEY, model: env.STT_MODEL, extra: json(env.STT_EXTRA) },
    llm: { url: need("LLM_URL"), key: env.LLM_KEY, model: env.LLM_MODEL, extra: json(env.LLM_EXTRA), thinking: env.LLM_THINKING },
    tts: (lang) => {
      const voice = voiceFor(lang, "TTS");
      if (!voice) throw new Error(`no voice is set up for language "${lang}"`);
      return voice;
    },
    /** The two voices that retell a call in the user's language, or null. Set per language, so nobody gets a German voice reading Bulgarian. */
    retell: (lang) => {
      const own = (prefix) => (env[`${prefix}_URL_${lang.toUpperCase()}`] ? voiceFor(lang, prefix) : null);
      const agent = own("TTS");
      return agent && { agent, them: own("TTS_OTHER") ?? agent };
    },
  };
}
