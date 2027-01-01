import { readFileSync } from "node:fs";

export const RULES = JSON.parse(readFileSync(new URL("./rules.json", import.meta.url), "utf8"));

/** The sentences learned from earlier mistakes, for the call prompt. */
export const learnedRules = () => RULES.flatMap((rule) => (rule.promptRule ? [rule.promptRule] : []));
