import AssistantDraft from "./AssistantDraft";

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return <AssistantDraft language={lang === "ru" ? "ru" : "en"} />;
}
