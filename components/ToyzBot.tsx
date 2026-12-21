"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useShop } from "@/lib/shop-context";
import { botReply, BOT_SUGGESTIONS, type BotReply } from "@/lib/toyz-bot";
import { FILE_PRINT_ID, GIFT_CARD_ID } from "@/lib/product-types";
import { sizedImage } from "./ProductImage";

type Message = { from: "you" | "bot" } & BotReply;

// Toyz Bot: a chat helper for shoppers, in the corner of every shop page.
export default function ToyzBot() {
  const shop = useShop();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { from: "bot", text: "G'day! 👋 I'm Toyz Bot. Ask me about our toys, shipping, returns or deals, or tap a question below." },
  ]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setMessages((m) => [...m, { from: "you", text: q }, { from: "bot", ...botReply(shop, q) }]);
    setInput("");
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Chat with Toyz Bot"
        className="fixed bottom-20 right-4 z-30 flex h-12 items-center gap-1.5 rounded-full bg-htz-navy px-3.5 font-display font-bold text-htz-lime shadow-lg ring-2 ring-white transition-transform hover:scale-105 sm:bottom-6 sm:px-4"
      >
        <span className="text-2xl" aria-hidden="true">🤖</span>
        <span className="hidden sm:inline">Ask Toyz Bot</span>
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Toyz Bot chat"
      className="fixed inset-x-2 bottom-2 top-20 z-50 flex flex-col overflow-hidden rounded-3xl bg-surface shadow-2xl ring-1 ring-ink/10 sm:inset-x-auto sm:right-4 sm:top-auto sm:h-[600px] sm:max-h-[calc(100vh-2rem)] sm:w-[390px]"
    >
      <div className="flex items-center justify-between gap-2 bg-htz-navy px-4 py-3 text-white">
        <div>
          <p className="font-display text-lg font-bold">🤖 Toyz Bot</p>
          <p className="text-xs text-white/75">HugosToyz helper · answers right away</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="flex h-10 w-10 items-center justify-center rounded-full text-xl hover:bg-white/15">
          ✕
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-surface-2 p-3" aria-live="polite">
        {messages.map((msg, i) => (
          <div key={i} className={msg.from === "you" ? "flex justify-end" : "flex justify-start"}>
            <div className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm ${msg.from === "you" ? "bg-htz-navy text-white" : "bg-surface text-ink shadow-sm"}`}>
              <p className="whitespace-pre-line">{msg.text}</p>
              {msg.products && msg.products.length > 0 && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {msg.products.map((p) => (
                    <Link
                      key={p.id}
                      href={`/products/${p.id}`}
                      onClick={() => setOpen(false)}
                      className="overflow-hidden rounded-xl bg-surface-2 ring-1 ring-ink/10 transition-transform hover:scale-[1.02]"
                    >
                      <div className="flex aspect-square items-center justify-center bg-gradient-to-br from-htz-orange to-htz-teal text-4xl">
                        {p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={sizedImage(p.image, 320)} alt="" loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <span aria-hidden="true">{p.emoji}</span>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug">{p.name.trim()}</p>
                        <p className="font-display font-bold">
                          {p.id === FILE_PRINT_ID || p.id === GIFT_CARD_ID ? "From " : ""}${p.price.toFixed(2)}
                          {p.stock === "out-of-stock" && <span className="ml-1 text-[11px] font-semibold text-htz-pink">Sold out</span>}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
              {msg.links && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {msg.links.map((l) =>
                    l.href.startsWith("mailto:") ? (
                      <a key={l.href} href={l.href} className="rounded-full bg-htz-lime px-3 py-1.5 text-xs font-bold text-htz-navy">
                        {l.label}
                      </a>
                    ) : (
                      <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-full bg-htz-lime px-3 py-1.5 text-xs font-bold text-htz-navy">
                        {l.label}
                      </Link>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-ink/10 bg-surface p-3">
        <div className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {BOT_SUGGESTIONS.map((q) => (
            <button key={q} type="button" onClick={() => ask(q)} className="shrink-0 rounded-full bg-htz-navy/10 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-htz-navy/20">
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
            maxLength={200}
            placeholder="Ask me anything about HugosToyz…"
            aria-label="Ask Toyz Bot"
            className="min-w-0 flex-1 rounded-full border border-ink/20 bg-surface px-4 py-2.5 text-base text-ink focus:border-htz-orange focus:outline-none"
          />
          <button type="submit" className="rounded-full bg-htz-orange px-4 py-2.5 font-bold text-white">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
