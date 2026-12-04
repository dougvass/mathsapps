"use client";

import { useShop } from "@/lib/shop-context";

// The channel link comes from the admin panel (Social links). With none set,
// every YouTube button stays hidden.
const linkProps = { target: "_blank", rel: "noopener noreferrer" } as const;
const YOUTUBE_RED = "bg-[#ff0000]";

function PlayLogo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 20" aria-hidden="true" className={className}>
      <rect width="28" height="20" rx="6" fill="currentColor" />
      <path d="M11 5.5v9l8-4.5z" className="fill-[#ff0000]" />
    </svg>
  );
}

// In the main menu bar.
export function YouTubeMenuLink() {
  const { youtubeUrl } = useShop();
  if (!youtubeUrl) return null;
  return (
    <a
      href={youtubeUrl}
      {...linkProps}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-white transition-transform hover:scale-105 ${YOUTUBE_RED}`}
    >
      <PlayLogo className="h-4 w-auto text-white" />
      YouTube
    </a>
  );
}

// A round button that stays in the corner while people scroll.
export function YouTubeFloat() {
  const { youtubeUrl } = useShop();
  if (!youtubeUrl) return null;
  return (
    <a
      href={youtubeUrl}
      {...linkProps}
      aria-label="Watch HugosToyz on YouTube"
      title="Watch us on YouTube"
      className={`fixed bottom-36 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full shadow-lg ring-2 ring-white transition-transform hover:scale-110 sm:bottom-20 ${YOUTUBE_RED}`}
    >
      <PlayLogo className="h-4 w-auto text-white" />
    </a>
  );
}

// A block on the homepage.
export function YouTubeSection() {
  const { youtubeUrl } = useShop();
  if (!youtubeUrl) return null;
  return (
    <section className="px-3 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-5 rounded-3xl bg-gradient-to-br from-[#ff0000] to-[#b30000] p-6 text-center text-white shadow-lg sm:flex-row sm:p-8 sm:text-left">
        <PlayLogo className="h-16 w-auto shrink-0 text-white drop-shadow sm:h-20" />
        <div className="flex-1">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">Watch HugosToyz on YouTube</h2>
          <p className="mt-1 text-white/90">New Shorts of our fidgets and toys in action. Subscribe so you never miss one!</p>
        </div>
        <a
          href={youtubeUrl}
          {...linkProps}
          className="shrink-0 rounded-full bg-white px-7 py-3 font-display text-lg font-bold text-[#cc0000] shadow transition-transform hover:scale-105 active:scale-95"
        >
          ▶ Subscribe
        </a>
      </div>
    </section>
  );
}
