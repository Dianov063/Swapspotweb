import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CopyMcpAddress from "@/components/CopyMcpAddress";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { assistantGuideCopy, assistantGuideLanguages, assistantGuidePath, swapSpotMcpUrl } from "@/lib/assistantGuide";
import { getDictionary } from "@/lib/i18n";
import { getSiteLanguages } from "@/lib/languages";
import { hreflangAlternates, siteUrl, type Locale } from "@/lib/locales";

export async function aiAssistantsMetadata(locale: Locale): Promise<Metadata> {
  const copy = assistantGuideCopy(locale);
  if (!copy) return {};

  const title = `${copy.title} · MCP`;
  const alternates = hreflangAlternates(assistantGuidePath, locale, assistantGuideLanguages(await getSiteLanguages()));
  return {
    title: { absolute: title },
    description: copy.intro,
    alternates,
    openGraph: {
      type: "website",
      siteName: "SwapSpot",
      url: `${siteUrl}${alternates.canonical}`,
      title,
      description: copy.intro,
    },
    twitter: { card: "summary", title, description: copy.intro },
  };
}

export default async function AiAssistantsPage({ locale }: { locale: Locale }) {
  const copy = assistantGuideCopy(locale);
  if (!copy) notFound();
  const dictionary = getDictionary(locale);
  const languages = assistantGuideLanguages(await getSiteLanguages()).map(({ segment, nativeName }) => ({
    segment,
    label: nativeName,
  }));

  return (
    <>
      <Header locale={locale} dictionary={dictionary} languages={languages} />
      <main className="mx-auto min-w-0 max-w-[860px] px-5 py-[clamp(36px,6vw,80px)] sm:px-6">
        <article data-assistant-guide className="min-w-0 [overflow-wrap:anywhere]">
          <h1 className="font-head text-[clamp(30px,5vw,50px)] font-extrabold leading-[1.15] text-ink">
            {copy.title}
          </h1>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-soft">{copy.intro}</p>

          <section aria-labelledby="connection-title" className="mt-8 rounded-card border border-line bg-surface p-4 shadow-card-sm sm:p-6">
            <h2 id="connection-title" className="font-head text-2xl font-extrabold text-ink">{copy.connect}</h2>
            <ol className="mt-3 list-decimal space-y-2 ps-5 leading-relaxed text-ink-soft">
              <li>{copy.settings}</li>
              <li>{copy.addAddress}</li>
            </ol>
            <CopyMcpAddress address={swapSpotMcpUrl} copyLabel={copy.copy} copiedLabel={copy.copied} />
          </section>

          <section aria-labelledby="search-title" className="mt-8">
            <h2 id="search-title" className="font-head text-2xl font-extrabold text-ink">{copy.client}</h2>
            <blockquote className="mt-3 rounded-card-sm border border-line bg-surface p-4 leading-relaxed text-ink">
              <p>{copy.clientExample}</p>
              <p className="mt-2">{copy.followup}</p>
            </blockquote>
            <p className="mt-3 leading-relaxed text-ink-soft">{copy.clientInfo}</p>
          </section>

          <section aria-labelledby="draft-title" className="mt-8">
            <h2 id="draft-title" className="font-head text-2xl font-extrabold text-ink">{copy.helper}</h2>
            <blockquote className="mt-3 rounded-card-sm border border-line bg-surface p-4 leading-relaxed text-ink">
              <p>{copy.helperExample}</p>
            </blockquote>
            <p className="mt-3 leading-relaxed text-ink-soft">{copy.helperInfo}</p>
          </section>

          <section aria-labelledby="mcp-details" className="mt-8 border-t border-line pt-6">
            <h2 id="mcp-details" className="font-head text-2xl font-extrabold text-ink">{copy.developers}</h2>
            <p className="mt-3 leading-relaxed text-ink-soft">{copy.technicalInfo}</p>
            <dl className="mt-3 space-y-2">
              <div className="flex flex-wrap gap-x-3">
                <dt className="font-bold text-ink">MCP</dt>
                <dd className="text-ink-soft"><bdi>Streamable HTTP</bdi></dd>
              </div>
              <div className="flex flex-wrap gap-x-3">
                <dt className="font-bold text-ink">OAuth</dt>
                <dd className="text-ink-soft"><code dir="ltr">swapspot:drafts</code></dd>
              </div>
            </dl>
          </section>
        </article>
      </main>
      <Footer locale={locale} dictionary={dictionary} />
    </>
  );
}
