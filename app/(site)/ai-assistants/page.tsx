import AiAssistantsPage, { aiAssistantsMetadata } from "@/components/AiAssistantsPage";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return aiAssistantsMetadata("en");
}

export default function Page() {
  return <AiAssistantsPage locale="en" />;
}
