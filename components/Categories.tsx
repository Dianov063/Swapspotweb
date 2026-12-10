import Link from "next/link";
import { Eyebrow } from "./ui";
import { categoryName } from "@/lib/categoryNames";
import { categories } from "@/lib/data";
import { localizedPath, type Dictionary, type Locale } from "@/lib/i18n";

export default function Categories({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  return (
    <section id="categories" className="mx-auto max-w-wrap px-4 pb-[clamp(48px,6vw,86px)] sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[560px]">
          <Eyebrow>{dictionary.categories.eyebrow}</Eyebrow>
          <h2 className="mt-3.5 font-head text-[clamp(28px,3.6vw,44px)] font-bold leading-[1.08] tracking-[-0.02em] text-ink">
            {dictionary.categories.title}
          </h2>
        </div>
        <p className="max-w-[300px] text-[16px] text-ink-soft">
          {dictionary.categories.body}
        </p>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-3 hyphens-auto [overflow-wrap:anywhere] min-[384px]:grid-cols-2 sm:mt-[38px] sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {categories.map((c) => {
          const Icon = c.icon;
          const name =
            categoryName(c.slug, locale) ??
            dictionary.categories.names[
              c.slug as keyof typeof dictionary.categories.names
            ] ??
            c.name;
          return (
            <Link
              key={c.slug}
              href={localizedPath(locale, `/categories/${c.slug}`)}
              className="group flex min-w-0 items-center gap-3 rounded-card-md border border-line bg-surface p-3 shadow-card-sm transition-all duration-150 hover:-translate-y-[3px] hover:border-green hover:shadow-card min-[384px]:flex-col min-[384px]:items-start sm:gap-3.5 sm:p-[24px_20px]"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-green-soft text-green sm:h-[50px] sm:w-[50px]">
                <Icon className="h-5 w-5 sm:h-[25px] sm:w-[25px]" />
              </span>
              <span className="w-full min-w-0 font-head text-[15px] font-bold leading-snug text-ink sm:text-[17px] sm:leading-normal">
                {name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
