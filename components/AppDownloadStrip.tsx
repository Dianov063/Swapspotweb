import { Instagram, Music2, ShieldCheck, Sparkles, Youtube } from "lucide-react";
import AppStoreButtons from "./AppStoreButtons";
import { dictionaries, defaultLocale, type Dictionary, type Locale } from "@/lib/i18n";

const socialLinks = [
  { label: "Instagram", href: "https://www.instagram.com/swapspotapp/", Icon: Instagram },
  { label: "TikTok", href: "https://www.tiktok.com/@getswapspot", Icon: Music2 },
  { label: "YouTube", href: "https://www.youtube.com/@swapspotorg", Icon: Youtube },
];

export default function AppDownloadStrip({
  locale = defaultLocale,
  dictionary = dictionaries[defaultLocale],
}: {
  locale?: Locale;
  dictionary?: Dictionary;
}) {
  return (
    <section
      id="download"
      aria-label="Download SwapSpot mobile apps"
      className="border-b border-line bg-gradient-to-r from-green-soft via-sand to-gold-soft/50"
    >
      <div className="mx-auto grid max-w-wrap items-center gap-5 px-6 py-5 lg:grid-cols-[1fr_auto]">
        <div className="max-w-[720px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-green/15 bg-surface/80 px-3 py-1 text-[12px] font-extrabold uppercase tracking-[0.08em] text-green-deep">
            <Sparkles className="h-3.5 w-3.5" />
            {dictionary.download.badge}
          </div>
          <h2 className="mt-2 font-head text-[clamp(24px,3vw,36px)] font-bold leading-[1.08] tracking-[-0.02em] text-ink">
            {dictionary.download.title}
          </h2>
          <p className="mt-2 max-w-[620px] text-[16px] leading-[1.5] text-ink-soft">
            {dictionary.download.body}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] font-semibold text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-green" />
              {dictionary.download.pointA}
            </span>
            <span>{dictionary.download.pointB}</span>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 lg:items-end">
          <AppStoreButtons locale={locale} className="justify-start lg:justify-end" />
          <nav aria-label="SwapSpot on social media" className="flex flex-wrap items-center gap-2">
            {socialLinks.map(({ label, href, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-green/15 bg-surface/80 px-4 text-[13px] font-extrabold text-green-deep shadow-card-sm hover:border-green/35 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                {label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </section>
  );
}
