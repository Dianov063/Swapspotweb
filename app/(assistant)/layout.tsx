import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "SwapSpot · Service draft",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function AssistantLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
