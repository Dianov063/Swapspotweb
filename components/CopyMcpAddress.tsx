"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyMcpAddress({
  address,
  copyLabel,
  copiedLabel,
}: {
  address: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const addressText = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState(false);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      if (addressText.current) window.getSelection()?.selectAllChildren(addressText.current);
    }
  }

  return (
    <div className="mt-3 flex min-w-0 flex-col items-start gap-3 rounded-card-sm border border-line bg-cream p-3 sm:flex-row sm:items-center sm:justify-between">
      <code ref={addressText} dir="ltr" className="block min-w-0 max-w-full select-all text-start text-[14px] [overflow-wrap:anywhere]">
        {address}
      </code>
      <button
        type="button"
        onClick={copyAddress}
        className="inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-full bg-green px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-green-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green sm:w-auto"
      >
        {copied ? <Check aria-hidden className="h-4 w-4 shrink-0" /> : <Copy aria-hidden className="h-4 w-4 shrink-0" />}
        <span className="min-w-0 [overflow-wrap:anywhere]">{copied ? copiedLabel : copyLabel}</span>
      </button>
      <span role="status" className="sr-only">{copied ? copiedLabel : ""}</span>
    </div>
  );
}
