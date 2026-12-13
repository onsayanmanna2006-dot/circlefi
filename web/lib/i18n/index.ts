import en from "./en.json";
import es from "./es.json";
import hi from "./hi.json";
import tr from "./tr.json";

export const LANGS = ["en", "es", "tr", "hi"] as const;
export type Lang = (typeof LANGS)[number];
export type Key = keyof typeof en;

export const dictionaries: Record<Lang, Record<Key, string>> = { en, es, tr, hi };
