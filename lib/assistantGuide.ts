import copyByLocale from "./copy/assistantGuide.json";
import type { LanguageRoute, Locale } from "./locales";

export const assistantGuidePath = "/ai-assistants";
export const swapSpotMcpUrl = "https://www.swapspot.org/mcp";

type AssistantGuideCopy = typeof copyByLocale.en;
const copy: Partial<Record<Locale, AssistantGuideCopy>> = copyByLocale;

export function assistantGuideCopy(locale: Locale) {
  return Object.hasOwn(copy, locale) ? copy[locale] : undefined;
}

export function assistantGuideLanguages<Language extends LanguageRoute>(languages: readonly Language[]) {
  return languages.filter(({ segment }) => assistantGuideCopy(segment));
}
