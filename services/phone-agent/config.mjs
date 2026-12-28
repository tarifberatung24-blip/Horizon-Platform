// Everything comes from the environment. No secret is ever logged.
const json = (value) => (value ? JSON.parse(value) : {});

export function loadConfig(env = process.env) {
  const need = (name) => {
    if (!env[name]) throw new Error(`${name} is not set`);
    return env[name];
  };
  const perLanguage = (lang, name) => env[`TTS_${name}_${lang.toUpperCase()}`] ?? env[`TTS_${name}`];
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
    llm: { url: need("LLM_URL"), key: env.LLM_KEY, model: env.LLM_MODEL, extra: json(env.LLM_EXTRA) },
    tts: (lang) => {
      const url = perLanguage(lang, "URL");
      if (!url) throw new Error(`no voice is set up for language "${lang}"`);
      return {
        url,
        kind: perLanguage(lang, "KIND") ?? "piper",
        key: env.TTS_KEY,
        voice: perLanguage(lang, "VOICE"),
        languageCode: perLanguage(lang, "CODE") ?? "de-DE",
      };
    },
  };
}
