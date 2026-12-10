import { SectionHead } from "./ui";
import { trustItems } from "@/lib/data";
import {
  defaultLocale,
  dictionaries,
  type Dictionary,
} from "@/lib/i18n";

export default function TrustSafety({
  dictionary = dictionaries[defaultLocale],
  headingLevel = "h2",
}: {
  dictionary?: Dictionary;
  headingLevel?: "h1" | "h2";
}) {
  return (
    <section id="trust" className="border-y border-line bg-cream">
      <div className="mx-auto max-w-wrap px-4 py-[clamp(48px,6vw,86px)] sm:px-6">
        <SectionHead
          eyebrow={dictionary.trust.eyebrow}
          title={dictionary.trust.title}
          headingLevel={headingLevel}
        >
          {dictionary.trust.body}
        </SectionHead>

        <div className="mt-8 grid grid-cols-1 gap-3 hyphens-auto [overflow-wrap:anywhere] sm:mt-[46px] sm:grid-cols-2 sm:gap-[18px] md:grid-cols-3 lg:grid-cols-5">
          {trustItems.map((t, index) => {
            const Icon = t.icon;
            const localized = dictionary.trustItems[index] ?? [t.title, t.text];
            return (
              <article
                key={t.title}
                className="flex min-w-0 items-start gap-3.5 rounded-card-md border border-line bg-surface p-4 shadow-card-sm sm:flex-col sm:gap-4 sm:p-[26px_24px]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-green-soft text-green sm:h-12 sm:w-12">
                  <Icon className="h-5 w-5 sm:h-[23px] sm:w-[23px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="mb-1.5 font-head text-base font-bold leading-snug text-ink sm:mb-[7px] sm:text-[18px] sm:leading-normal">
                    {localized[0]}
                  </h3>
                  <p className="text-[14.5px] leading-[1.5] text-ink-soft">
                    {localized[1]}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
