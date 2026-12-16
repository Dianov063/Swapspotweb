import type { Metadata, Viewport } from "next";
import { siteUrl } from "@/lib/locales";

const defaultTitle = "SwapSpot - Find Trusted Local Help Near You";
const defaultDescription =
  "Book trusted local helpers for cleaning, repairs, beauty, lawn care, moving, pet care, senior care, tutoring, and more.";

// Shared by both root layouts. No `alternates` here: every indexable page sets its own canonical
// and hreflang (lib/locales.ts `hreflangAlternates`), so nothing inherits the home page's.
export function baseMetadata({
  title = defaultTitle,
  description = defaultDescription,
  locale = "en",
}: { title?: string; description?: string; locale?: string } = {}): Metadata {
  return {
    metadataBase: new URL(siteUrl),
    title: { default: title, template: "%s | SwapSpot" },
    description,
    keywords: [
      "local help",
      "home services",
      "cleaning",
      "handyman",
      "lawn care",
      "pet care",
      "tutoring",
      "neighborhood marketplace",
    ],
    openGraph: {
      type: "website",
      url: siteUrl,
      title,
      description:
        locale === "en"
          ? "The neighborhood marketplace for trusted local help. Cleaning, repairs, beauty, lawn care, moving, pet care and more."
          : description,
      siteName: "SwapSpot",
    },
    twitter: { card: "summary_large_image", title, description },
    icons: {
      icon: { url: "/swapspot-icon.svg", type: "image/svg+xml" },
    },
  };
}

export const siteViewport: Viewport = {
  themeColor: "#1B6B45",
};
