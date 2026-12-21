"use client";

import { useEffect, useRef, useState } from "react";
import { ABOUT_QUESTIONS, applyChanges, helperReply, HELPER_EXAMPLES, type Change, type HelperShop } from "@/lib/admin-helper";

type Message = { from: "you" | "helper"; text: string; changes?: Change[]; status?: "waiting" | "approved" | "cancelled" | "failed" };

const USAGE_KEY = "htz-helper-usage";

// Approved changes this month on this device (shown when asked what it costs).
function readUsage(): number {
  try {
    const saved = JSON.parse(localStorage.getItem(USAGE_KEY) ?? "{}");
    return saved.month === new Date().toISOString().slice(0, 7) ? Number(saved.count) || 0 : 0;
  } catch {
    return 0;
  }
}

function addUsage() {
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify({ month: new Date().toISOString().slice(0, 7), count: readUsage() + 1 }));
  } catch {
    // Private browsing: just don't count.
  }
}

// The Helper button and chat panel in the admin page. Changes go through the
// normal Save, so the same checks apply, and nothing changes until Approve.
export default function AdminHelper<T extends HelperShop>({
  shop,
  onApply,
  disabled,
}: {
  shop: T;
  // Puts the new shop data in the admin page and saves it; false if saving failed.
  onApply: (next: T) => Promise<boolean>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastApplied, setLastApplied] = useState<Change[] | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      from: "helper",
      text: "Hi! I'm the HugosToyz Helper 🤖 Tell me what to change, like “Make the infinity cube $9”. I'll show you the change first, and nothing happens until you press Approve.",
    },
  ]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  function ask(text: string) {
    const question = text.trim();
    if (!question) return;
    const reply = helperReply(shop, question, readUsage());
    setMessages((m) => [
      // Any earlier unapproved change is dropped, so only the newest can be approved.
      ...m.map((msg) => (msg.status === "waiting" ? { ...msg, status: "cancelled" as const } : msg)),
      { from: "you", text: question },
      { from: "helper", text: reply.text, changes: reply.changes, status: reply.changes ? "waiting" : undefined },
    ]);
    setInput("");
  }

  function setStatus(index: number, status: Message["status"]) {
    setMessages((m) => m.map((msg, i) => (i === index ? { ...msg, status } : msg)));
  }

  async function approve(index: number, changes: Change[]) {
    setBusy(true);
    const ok = await onApply(applyChanges(shop, changes));
    setBusy(false);
    setStatus(index, ok ? "approved" : "failed");
    if (ok) {
      addUsage();
      setLastApplied(changes);
      setMessages((m) => [...m, { from: "helper", text: "Done and saved! ✅ Press Undo if you want it back how it was." }]);
    } else {
      setMessages((m) => [...m, { from: "helper", text: "Saving didn't work, so nothing was changed. Check the message at the bottom of the page, then try again." }]);
    }
  }

  async function undo() {
    if (!lastApplied) return;
    setBusy(true);
    const ok = await onApply(applyChanges(shop, lastApplied, true));
    setBusy(false);
    if (ok) setLastApplied(null);
    setMessages((m) => [
      ...m,
      { from: "helper", text: ok ? "Undone! ↩️ Everything I changed is back how it was." : "Undo didn't save. Check the message at the bottom of the page, then try again." },
    ]);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7c3aed] to-htz-pink px-5 py-3 font-display text-lg font-bold text-white shadow-xl transition-transform hover:scale-105 active:scale-95"
      >
        🤖 Helper
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="HugosToyz Helper"
      className="fixed inset-x-2 bottom-2 top-16 z-50 flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-htz-navy/10 sm:inset-x-auto sm:right-4 sm:top-auto sm:h-[640px] sm:max-h-[calc(100vh-2rem)] sm:w-[420px]"
    >
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#7c3aed] to-htz-pink px-4 py-3 text-white">
        <div>
          <p className="font-display text-lg font-bold">🤖 HugosToyz Helper</p>
          <p className="text-xs text-white/85">Free · asks before changing anything · admin only</p>
        </div>
        <div className="flex items-center gap-1">
          {lastApplied && (
            <button type="button" onClick={undo} disabled={busy} className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-bold hover:bg-white/30 disabled:opacity-50">
              ↩️ Undo
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close the Helper" className="flex h-9 w-9 items-center justify-center rounded-full text-xl hover:bg-white/20">
            ✕
          </button>
        </div>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-htz-cream/60 p-3">
        {messages.map((msg, i) => (
          <div key={i} className={msg.from === "you" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm ${
                msg.from === "you" ? "bg-htz-navy text-white" : "bg-white text-htz-navy shadow-sm"
              }`}
            >
              {msg.text}
              {msg.changes && (
                <div className="mt-2 rounded-xl border-2 border-htz-orange/40 bg-htz-orange/5 p-2.5">
                  <ul className="space-y-1">
                    {msg.changes.filter((c) => c.label).map((c, j) => (
                      <li key={j} className="flex gap-1.5">
                        <span aria-hidden="true">•</span>
                        <span>{c.label}</span>
                      </li>
                    ))}
                  </ul>
                  {msg.status === "waiting" ? (
                    <>
                      <p className="mt-2 text-xs text-htz-navy/60">Approving also saves any other changes you haven&apos;t saved yet.</p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={busy || disabled}
                          onClick={() => approve(i, msg.changes!)}
                          className="rounded-full bg-green-600 px-4 py-1.5 font-bold text-white disabled:opacity-50"
                        >
                          {busy ? "Saving…" : "✓ Approve"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setStatus(i, "cancelled");
                            setMessages((m) => [...m, { from: "helper", text: "OK, I won't change anything." }]);
                          }}
                          className="rounded-full border border-htz-navy/20 px-4 py-1.5 font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                      {disabled && <p className="mt-1 text-xs text-htz-pink">Saving is paused right now, so I can&apos;t make changes.</p>}
                    </>
                  ) : (
                    <p className="mt-2 text-xs font-bold">
                      {msg.status === "approved" ? "✅ Approved and saved" : msg.status === "failed" ? "⚠️ Not saved" : "Cancelled"}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-htz-navy/10 bg-white p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {[...ABOUT_QUESTIONS, ...HELPER_EXAMPLES.slice(0, 3)].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              className="shrink-0 rounded-full bg-[#7c3aed]/10 px-3 py-1.5 text-xs font-semibold text-[#5b21b6] hover:bg-[#7c3aed]/20"
            >
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={300}
            placeholder="e.g. Put the snake 20% off"
            aria-label="Ask the Helper"
            className="min-w-0 flex-1 rounded-full border border-htz-navy/20 px-4 py-2.5 text-base focus:border-[#7c3aed] focus:outline-none"
          />
          <button type="submit" className="rounded-full bg-[#7c3aed] px-4 py-2.5 font-bold text-white">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
