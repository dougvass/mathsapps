// Toyz Bot: a free helper for shoppers. It isn't a paid AI: it matches what
// people type against the shop's own toys, FAQs and rules, and points to the
// Help page when it doesn't know.
import type { CategoryDef, Faq, Product } from "./product-types";
import { FILE_PRINT_ID, GIFT_CARD_ID, MYSTERY_BAG_ID } from "./product-types";
import {
  CHANGE_OF_MIND_RETURN_DAYS,
  CONTACT_EMAIL,
  FAULTY_ITEM_REPORT_DAYS,
  FREE_SHIPPING_THRESHOLD_AUD_CENTS,
  STANDARD_SHIPPING_AUD_CENTS,
} from "./site";
import { BUNDLE_MIN_TOYS, BUNDLE_PERCENT_OFF, GIFT_WRAP_CENTS } from "./deals";
import { BIRTHDAY_POINTS, REDEEM_POINTS, REDEEM_VALUE_CENTS, REFERRAL_POINTS, REVIEW_POINTS, SIGNUP_POINTS } from "./rewards-rules";
import { PRINT_MIN_CENTS } from "./print-pricing";

export type BotShop = {
  products: Product[];
  categories: CategoryDef[];
  faqs: Faq[];
  signInEnabled: boolean;
  storageOffline: boolean;
};

export type BotLink = { label: string; href: string };
export type BotReply = { text: string; products?: Product[]; links?: BotLink[] };

export const BOT_SUGGESTIONS = ["Find a toy under $10", "How long is shipping?", "What deals are on?", "How do custom names work?", "Track my order"];

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const FREE_SHIP = dollars(FREE_SHIPPING_THRESHOLD_AUD_CENTS);

const STOP = new Set([
  "a", "an", "the", "i", "me", "my", "for", "to", "of", "and", "or", "is", "are", "do", "you", "your", "have", "has", "any", "some", "something",
  "want", "need", "looking", "find", "show", "get", "buy", "please", "can", "what", "which", "with", "toy", "toys", "one", "ones", "that", "it", "in", "on", "under",
  "below", "less", "than", "cheap", "cheapest", "best", "good", "great", "cool", "new", "sell", "got", "there", "like", "likes", "would", "who", "how", "much", "cost", "price",
  "make", "made", "does", "not", "will", "be", "my", "his", "her", "their", "brother", "sister", "friend", "son", "daughter", "kid", "dollar", "dollars",
]);

function words(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
}

const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(es|s)$/, "");

// Extra words that should find a toy even if they aren't in its name.
const SYNONYMS: Record<string, string[]> = {
  quiet: ["quiet", "silent", "classroom", "school"],
  loud: ["loud", "click", "clicky", "sound"],
  animal: ["animal", "dragon", "octopus", "snake", "fox", "axolotl", "creature"],
  spin: ["spin", "spinner", "spinning"],
  name: ["name", "personalised", "personalized", "keychain", "custom"],
  gift: ["gift", "present", "birthday", "christmas", "stocking"],
};

// Toys that match the words people typed, best first (only ones on sale in the shop).
export function searchToys(shop: BotShop, text: string, maxPrice?: number): Product[] {
  let wanted = words(text).map(stem);
  for (const [key, list] of Object.entries(SYNONYMS)) {
    // Only the general word ("animal", "quiet") brings in its list, so "octopus" stays just the octopus.
    if (wanted.includes(stem(key))) wanted = [...wanted, ...list.map(stem)];
  }
  const category = shop.categories.find((c) => wanted.some((w) => stem(c.label.toLowerCase()).includes(w) || stem(c.value) === w));
  const forSale = shop.products.filter((p) => p.active && p.id !== FILE_PRINT_ID);
  const scored = forSale
    .map((p) => {
      const split = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).map(stem);
      const hits = (hay: string[]) => new Set(wanted.filter((w) => w.length > 2 && hay.some((h) => h === w || (w.length > 3 && h.startsWith(w))))).size;
      // A word in the toy's name counts most; one stray word in a description isn't enough.
      const inName = hits(split(p.name));
      const inText = hits(split(`${p.description} ${p.category}`));
      let score = inName * 3 + (inName > 0 || inText >= 2 ? inText : 0);
      if (category && p.category === category.value) score += 2;
      return { p, score };
    })
    .filter(({ p, score }) => (maxPrice === undefined || p.price <= maxPrice) && (score > 0 || (maxPrice !== undefined && wanted.length === 0)))
    .sort((a, b) => b.score - a.score || Number(a.p.stock === "out-of-stock") - Number(b.p.stock === "out-of-stock") || a.p.price - b.p.price);
  return scored.map((s) => s.p);
}

function faqAnswer(shop: BotShop, text: string): string | null {
  const wanted = words(text).map(stem).filter((w) => w.length > 2);
  if (wanted.length === 0) return null;
  let best: { faq: Faq; score: number } | null = null;
  for (const faq of shop.faqs) {
    const q = words(faq.question).map(stem);
    const score = wanted.filter((w) => q.includes(w)).length;
    if (score > (best?.score ?? 0)) best = { faq, score };
  }
  return best && best.score >= Math.min(2, wanted.length) ? best.faq.answer : null;
}

type Topic = { test: RegExp; reply: (shop: BotShop) => BotReply };

const HELP_LINK: BotLink = { label: "❓ Help page", href: "/help" };

const TOPICS: Topic[] = [
  {
    test: /^(hi|hello|hey|g'?day|yo|sup|howdy)\b/,
    reply: () => ({ text: "G'day! 👋 I'm Toyz Bot. I can help you find a toy, or answer questions about shipping, returns, deals and custom orders. What are you after?" }),
  },
  {
    test: /\b(who are you|what are you|are you (a )?(real|robot|human|person|ai|bot))\b/,
    reply: () => ({
      text: "I'm Toyz Bot 🤖, HugosToyz's little helper. I'm not a person or a full AI: I know about our toys, shipping, returns and deals. For anything else, the Help page or an email to Hugo is best.",
      links: [HELP_LINK],
    }),
  },
  {
    test: /\b(track|where('?s| is) my (order|parcel|package|toy)|order number|htz-)\b/,
    reply: () => ({
      text: "You can track your order with your order number (it starts with HTZ- and was shown after you paid, and in your email receipt).",
      links: [{ label: "📦 Track my order", href: "/track" }],
    }),
  },
  {
    test: /\b(ship|shipping|deliver|delivery|post|postage|arrive|how long|when will|pick ?up|overseas|international|outside australia)\b/,
    reply: () => ({
      text: `🚚 We ship Australia-wide (not overseas yet).\n• Standard shipping is ${dollars(STANDARD_SHIPPING_AUD_CENTS)}, and FREE on orders over ${FREE_SHIP}.\n• Most orders are printed and posted in 3–5 business days, then take 3–7 business days with Australia Post.\n• Free local pickup is also an option at checkout.`,
      links: [{ label: "🛍️ Shop all", href: "/shop" }],
    }),
  },
  {
    test: /\b(return|returns|refund|exchange|broken|faulty|damaged|wrong item|doesn'?t work)\b/,
    reply: () => ({
      text: `↩️ Changed your mind? Return unused toys within ${CHANGE_OF_MIND_RETURN_DAYS} days for a refund (you pay the return postage).\n🛠️ Faulty or broken? Tell us within ${FAULTY_ITEM_REPORT_DAYS} days and we'll repair, replace or refund it.\nCustom-made items can't be returned for a change of mind.\nEmail ${CONTACT_EMAIL} with your order number to start a return.`,
      links: [HELP_LINK],
    }),
  },
  {
    test: /\b(gift ?cards?|voucher)\b/,
    reply: (shop) => ({
      text: "🎟️ HugosToyz Gift Cards come in $10, $20 or $50. The code shows straight after paying, so they're perfect last-minute presents.",
      products: shop.products.filter((p) => p.id === GIFT_CARD_ID && p.active),
    }),
  },
  {
    test: /\b(mystery|surprise)\b/,
    reply: (shop) => ({
      text: "🎁 The Mystery Bag has 3–5 of our toys picked by hand. Tell us what you like when you order and we'll match it.",
      products: shop.products.filter((p) => p.id === MYSTERY_BAG_ID && p.active),
    }),
  },
  {
    test: /\b(spin|wheel|prize)\b/,
    reply: (shop) => ({
      text: shop.storageOffline
        ? "The prize wheel is having a rest right now. Check back soon!"
        : "🎡 Spin the wheel once for a prize: up to 10% off, free shipping or rewards points. Look for the Spin & win button, or find it on the Deals page.",
      links: [{ label: "💸 Deals page", href: "/deals" }],
    }),
  },
  {
    test: /\b(points?|rewards?|sign ?up|account|log ?in|member)\b/,
    reply: (shop) =>
      shop.signInEnabled
        ? {
            text: `🎁 Join HugosToyz Rewards (free):\n• ${SIGNUP_POINTS} points just for joining\n• 1 point for every $1 you spend\n• ${REVIEW_POINTS} points for a review, ${BIRTHDAY_POINTS} on your birthday, ${REFERRAL_POINTS} for referring a friend\nEvery ${REDEEM_POINTS} points = ${dollars(REDEEM_VALUE_CENTS)} off.`,
            links: [{ label: "🎁 Join Rewards", href: "/account" }],
          }
        : { text: "Rewards accounts aren't open right now, but keep an eye on the Deals page for discounts!", links: [{ label: "💸 Deals page", href: "/deals" }] },
  },
  {
    test: /\b(deals?|discounts?|sales?|specials?|offers?|codes?|coupons?|promo|bundle|save money|cheaper)\b/,
    reply: (shop) => {
      const onSale = shop.products.filter((p) => p.active && p.wasPrice > p.price);
      return {
        text: `💸 Deals right now:\n• Buy ${BUNDLE_MIN_TOYS}+ toys, get ${BUNDLE_PERCENT_OFF}% off them (it comes off automatically)\n• FREE shipping on orders over ${FREE_SHIP}\n• Gift wrap for just ${dollars(GIFT_WRAP_CENTS)}\n• Have a code? Enter it on the payment page under “Add promotion code”.${onSale.length ? "\n\nOn sale now:" : ""}`,
        products: onSale.slice(0, 4),
        links: [{ label: "💸 All deals", href: "/deals" }],
      };
    },
  },
  {
    test: /\b(stl|3d file|file print|print (my|your|a) (own )?(file|design|model)|upload)\b/,
    reply: (shop) => ({
      text: `🖨️ Print your own 3D file: upload an STL file and you get an instant price (from ${dollars(PRINT_MIN_CENTS)}). We print it in PLA and post it to you.`,
      products: shop.products.filter((p) => p.id === FILE_PRINT_ID && p.active),
    }),
  },
  {
    test: /\b(custom|personali[sz]ed?|names?|keychain|design (my|your) own|build[- ]your[- ]own|colou?rs?|choose (a|the) colou?r)\b/,
    reply: (shop) => ({
      text: "🎨 Design Your Own toys let you pick the colour, and the name keychain prints any name (up to 30 characters, printed exactly as you type it, so check the spelling!). Custom items can take a little longer to make.",
      products: shop.products.filter((p) => p.active && p.category === "custom" && p.id !== FILE_PRINT_ID).slice(0, 4),
    }),
  },
  {
    test: /\b(pay|payment|afterpay|paypal|card|apple pay|google pay|secure)\b/,
    reply: () => ({ text: "💳 You pay securely at checkout through Stripe, by card (Apple Pay and Google Pay work on devices that have them). We never see your card details." }),
  },
  {
    test: /\b(age|ages|old|kids?|toddler|baby|safe|choking)\b/,
    reply: () => ({ text: "👶 Our toys are for ages 3 and up. They're not suitable for children under 3 because they have small parts that could be a choking hazard." }),
  },
  {
    test: /\b(contact|email|talk to|speak to|human|person|hugo)\b/,
    reply: () => ({ text: `✉️ Email Hugo at ${CONTACT_EMAIL}. We usually reply within a day.`, links: [{ label: "✉️ Send an email", href: `mailto:${CONTACT_EMAIL}` }] }),
  },
  {
    test: /\b(quiz|which fidget|what should i (get|buy))\b/,
    reply: () => ({ text: "🧩 Not sure what to get? Take the fidget quiz and find your perfect toy!", links: [{ label: "🧩 Take the quiz", href: "/quiz" }] }),
  },
];

export function botReply(shop: BotShop, input: string): BotReply {
  const text = input.trim();
  const lower = text.toLowerCase();
  if (!text) return { text: "Type a question, or tap one of the buttons below." };

  // "under $10", "below 15 dollars", "cheap"
  const priceMatch = lower.match(/\b(?:under|below|less than|max|up to|cheaper than)\s*\$?\s*(\d{1,4})/) ?? lower.match(/\$(\d{1,4})\s*(?:or less|and under|max)/);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : /\b(cheap|cheapest|budget|pocket money)\b/.test(lower) ? 8 : undefined;

  // Asking about a toy's price, or looking for one.
  const findWords = /\b(find|looking for|recommend|suggest|show me|have you got|do you (have|sell)|any|gift for|present for|something|which toy|best toy|what toys?)\b/;
  if (maxPrice !== undefined || findWords.test(lower)) {
    const toys = searchToys(shop, text, maxPrice);
    if (toys.length > 0) {
      return {
        text: maxPrice !== undefined ? `Here are some toys for $${maxPrice} or less:` : "Here's what I found:",
        products: toys.slice(0, 4),
        links: toys.length > 4 ? [{ label: "🛍️ See all toys", href: "/shop" }] : undefined,
      };
    }
    if (maxPrice !== undefined) return { text: `Sorry, nothing's $${maxPrice} or less right now. Have a look at the whole shop!`, links: [{ label: "🛍️ Shop all", href: "/shop" }] };
  }

  for (const topic of TOPICS) if (topic.test.test(lower)) return topic.reply(shop);

  // A question the shop's own FAQs answer.
  const faq = faqAnswer(shop, text);
  if (faq) return { text: faq };

  // Maybe they typed a toy's name.
  const toys = searchToys(shop, text);
  if (toys.length > 0) {
    const [first] = toys;
    const price = `$${first.price.toFixed(2)}${first.wasPrice > first.price ? ` (on sale, normally $${first.wasPrice.toFixed(2)})` : ""}`;
    return {
      text: toys.length === 1 || /\b(how much|price|cost)\b/.test(lower) ? `${first.name.trim()} is ${price}.` : "Here's what I found:",
      products: toys.slice(0, 4),
    };
  }

  return {
    text: "Hmm, I'm not sure about that one 🤔 The Help page has lots of answers, and our FAQ might help too.",
    links: [HELP_LINK],
  };
}
