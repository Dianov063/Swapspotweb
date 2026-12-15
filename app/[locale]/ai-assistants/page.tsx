import { notFound } from "next/navigation";
import AiAssistantsPage, { aiAssistantsMetadata } from "@/components/AiAssistantsPage";
import { routeLocale } from "@/lib/languages";

type Props = { params: Promise<{ locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props) {
  const locale = await routeLocale((await params).locale);
  return locale ? aiAssistantsMetadata(locale) : {};
}

export default async function Page({ params }: Props) {
  const locale = await routeLocale((await params).locale);
  if (!locale) notFound();
  return <AiAssistantsPage locale={locale} />;
}
