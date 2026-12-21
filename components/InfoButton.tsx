"use client";

import { useState } from "react";

// A small ⓘ button that opens a plain-English explanation of an admin section.
export default function InfoButton({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative ml-1.5 inline-block align-middle font-sans text-sm font-normal">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="What is this?"
        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-colors ${
          open ? "bg-htz-navy text-white" : "bg-htz-navy/10 text-htz-navy hover:bg-htz-navy/20"
        }`}
      >
        i
      </button>
      {open && (
        <span
          role="note"
          className="absolute left-0 top-8 z-30 block w-72 max-w-[80vw] rounded-xl bg-htz-navy p-3 text-left text-sm leading-snug text-white shadow-xl"
        >
          {text}
          <button type="button" onClick={() => setOpen(false)} className="mt-2 block font-bold text-htz-lime">
            Got it
          </button>
        </span>
      )}
    </span>
  );
}
