// The admin Helper: a free, built-in assistant that understands set phrases
// ("make the infinity cube $9", "turn reviews off") and turns them into a
// list of small changes for a person to approve. It is not a paid AI: it runs
// in the admin page and only knows the phrases below.
import type { CategoryDef, Product, ProductBadge, StockLevel } from "./product-types";
import { BADGE_LABELS, FILE_PRINT_ID, GIFT_CARD_ID, MAX_STOCK } from "./product-types";
import type { SeasonSetting } from "./season";

// The parts of the shop the Helper reads and may change.
export type HelperShop = {
  products: Product[];
  categories: CategoryDef[];
  reviewSettings: { enabled: boolean };
  holiday: { enabled: boolean; message: string };
  season: SeasonSetting;
  toyOfWeek: { productId: string; blurb: string };
  banner: { enabled: boolean; headline: string; subtext: string };
  homeText: { heroHeadline: string; heroHighlight: string; heroIntro: string; aboutTitle: string; aboutText: string };
};

// Everything the Helper is allowed to change. Anything else is off limits.
export const PRODUCT_FIELDS = ["name", "price", "wasPrice", "active", "stock", "badge", "description"] as const;
export const SETTING_PATHS = [
  "reviewSettings.enabled",
  "holiday.enabled",
  "season",
  "toyOfWeek.productId",
  "banner.enabled",
  "banner.headline",
  "banner.subtext",
  "homeText.heroHeadline",
  "homeText.heroHighlight",
  "homeText.heroIntro",
  "homeText.aboutTitle",
  "homeText.aboutText",
] as const;
export type ProductField = (typeof PRODUCT_FIELDS)[number];
export type SettingPath = (typeof SETTING_PATHS)[number];

export type Change =
  | { kind: "product"; id: string; field: ProductField; from: unknown; to: unknown; label: string }
  | { kind: "setting"; path: SettingPath; from: unknown; to: unknown; label: string };

export type HelperReply = { text: string; changes?: Change[] };

const NAME_MAX = 80;
const TEXT_MAX = 300;

// ---------- applying and undoing ----------

function getPath(shop: HelperShop, path: SettingPath): unknown {
  const [a, b] = path.split(".");
  const top = (shop as unknown as Record<string, unknown>)[a];
  return b ? (top as Record<string, unknown>)[b] : top;
}

function setPath<T extends HelperShop>(shop: T, path: SettingPath, value: unknown): T {
  const [a, b] = path.split(".");
  if (!b) return { ...shop, [a]: value };
  const top = (shop as unknown as Record<string, Record<string, unknown>>)[a];
  return { ...shop, [a]: { ...top, [b]: value } };
}

// Applies changes (or, with undo, puts their old values back). A change whose
// product is gone is skipped. Only allowed fields can ever be touched.
export function applyChanges<T extends HelperShop>(shop: T, changes: Change[], undo = false): T {
  let next = shop;
  for (const change of changes) {
    const value = undo ? change.from : change.to;
    if (change.kind === "product") {
      if (!PRODUCT_FIELDS.includes(change.field)) continue;
      next = { ...next, products: next.products.map((p) => (p.id === change.id ? { ...p, [change.field]: value } : p)) };
    } else if (SETTING_PATHS.includes(change.path)) {
      next = setPath(next, change.path, value);
    }
  }
  return next;
}

// ---------- understanding what was typed ----------

const STOP_WORDS = new Set(["the", "a", "an", "my", "our", "of", "for", "on", "to", "please", "pls", "plz", "and", "toy", "it", "is"]);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9$%. ]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter((w) => w && !STOP_WORDS.has(w));
}

type Match = { product: Product } | { choices: Product[] } | { none: true };

// Finds the product a phrase names ("the cube", "loud clicker").
export function findProduct(products: Product[], phrase: string): Match {
  const wanted = words(phrase).map((w) => w.replace(/s$/, ""));
  if (wanted.length === 0) return { none: true };
  const exact = products.filter((p) => p.name.trim().toLowerCase() === phrase.trim().toLowerCase());
  if (exact.length === 1) return { product: exact[0] };
  const scored = products
    .map((product) => {
      const name = words(`${product.name} ${product.id.replace(/-/g, " ")}`).map((w) => w.replace(/s$/, ""));
      const score = wanted.filter((w) => name.some((n) => n === w || (w.length >= 4 && n.startsWith(w)))).length;
      return { product, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0) return { none: true };
  const best = scored.filter((s) => s.score === scored[0].score);
  return best.length === 1 ? { product: best[0].product } : { choices: best.map((s) => s.product) };
}

function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

function stockText(stock: StockLevel): string {
  return stock === "out-of-stock" ? "out of stock" : stock === "made-to-order" ? "made to order" : `${stock} in stock`;
}

function quote(text: string): string {
  const short = text.length > 60 ? `${text.slice(0, 57)}…` : text;
  return `“${short}”`;
}

function cleanText(text: string, max: number): string {
  return text.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().replace(/^["“']|["”']$/g, "").slice(0, max);
}

const OFF_LIMITS =
  "Sorry, that's on my off-limits list. I can't delete products or add new ones, change the admin password, or touch orders, payments, refunds, members or the website's code. You can still do it yourself in the admin panel (or ask a grown-up).";

export const HELPER_EXAMPLES = [
  "Make the infinity cube $9",
  "Put the snake 20% off",
  "Put all fidgets 10% off",
  "End the sale on everything",
  "Hide the loud clicker",
  "Quiet clicker has 5 left",
  "Mark the octopus as new",
  "Make the benchy toy of the week",
  "Turn reviews off",
  "Christmas decorations on",
  "Change the homepage headline to Fidgets for everyone",
];

export const ABOUT_QUESTIONS = ["What can you do?", "Is it safe?", "How much does it cost?", "Who made you?"];

function whatCanYouDo(): string {
  return [
    "I'm the HugosToyz Helper. I can change these for you, and I always ask before I change anything:",
    "• Prices and sales (one toy, a whole category or everything)",
    "• Hide or show a toy, stock, New/Bestseller badges",
    "• A toy's name or description",
    "• Toy of the week, reviews on/off, holiday mode, Christmas/Halloween decorations",
    "• Homepage headline, intro, About text and the sale banner",
    "",
    "Try: " + HELPER_EXAMPLES.slice(0, 4).map((e) => `“${e}”`).join(", "),
    "",
    "I only understand phrases like those. I'm not a full AI, so if I get confused just say it a different way.",
  ].join("\n");
}

const IS_IT_SAFE = [
  "Yes. I have three safety rules:",
  "1. I never change anything until you press Approve. I show you exactly what will change first.",
  "2. Undo: after a change, press Undo to put things back the way they were.",
  "3. Off-limits list: I can't delete toys, change the password, touch orders, payments or members, or change the website's code.",
  "Only people logged in to the admin panel can use me.",
].join("\n");

function howMuch(used: number): string {
  return [
    "I'm free! I run right here in the admin page. I'm not a paid AI, so there's no bill.",
    `Changes approved on this device this month: ${used}.`,
    "Each approved change saves the shop once, the same as pressing Save, so it uses a tiny bit of the free Vercel storage allowance. Big batches of tiny changes add up, so group them when you can.",
  ].join("\n");
}

const WHO_MADE_YOU =
  "Claude, an AI made by Anthropic, wrote my code for HugosToyz. But I'm not Claude: I'm a simple built-in helper that understands set phrases and runs for free. For bigger jobs (like changing how the website looks), ask Claude in the Claude app.";

// ---------- the commands ----------

type Ctx = { shop: HelperShop; text: string; lower: string };
type Command = (ctx: Ctx) => HelperReply | null;

// These two work out their price when ordering, so the Helper leaves their price alone.
const FIXED_PRICE_IDS = [GIFT_CARD_ID, FILE_PRINT_ID];
const FIXED_PRICE =
  "I can't change the price of the gift card or file printing: their prices are worked out when someone orders. Change them yourself in the Products tab if you really need to.";

function onPricedProduct(shop: HelperShop, phrase: string, act: (p: Product) => HelperReply): HelperReply {
  return onProduct(shop, phrase, (p) => (FIXED_PRICE_IDS.includes(p.id) ? { text: FIXED_PRICE } : act(p)));
}

function onProduct(shop: HelperShop, phrase: string, act: (p: Product) => HelperReply): HelperReply {
  const match = findProduct(shop.products, phrase);
  if ("product" in match) return act(match.product);
  if ("choices" in match) {
    return { text: `Which one did you mean? ${match.choices.slice(0, 6).map((p) => `“${p.name.trim()}”`).join(", ")}. Try again using more of its name.` };
  }
  return { text: `I couldn't find a toy called “${phrase.trim()}”. Check the spelling, or look in the Products tab for its exact name.` };
}

function productChange(p: Product, field: ProductField, to: unknown, label: string): Change {
  return { kind: "product", id: p.id, field, from: p[field], to, label };
}

function priceChanges(p: Product, price: number): Change[] {
  // A new normal price ends any sale on it.
  const changes = [productChange(p, "price", price, `${p.name.trim()}: price ${money(p.price)} → ${money(price)}${p.wasPrice > 0 ? " (sale ended)" : ""}`)];
  if (p.wasPrice > 0) changes.push(productChange(p, "wasPrice", 0, ""));
  return changes;
}

function saleChanges(p: Product, percent: number): Change[] {
  const original = p.wasPrice > 0 ? p.wasPrice : p.price;
  const price = Math.round(original * (100 - percent)) / 100;
  const changes: Change[] = [];
  // The old price shows crossed out; the label is on the price line only.
  if (p.wasPrice !== original) changes.push(productChange(p, "wasPrice", original, ""));
  changes.push(productChange(p, "price", price, `${p.name.trim()}: ${percent}% off, ${money(original)} → ${money(price)}`));
  return changes;
}

function endSaleChanges(p: Product): Change[] {
  if (!(p.wasPrice > 0)) return [];
  return [
    productChange(p, "price", p.wasPrice, `${p.name.trim()}: sale ended, back to ${money(p.wasPrice)}`),
    productChange(p, "wasPrice", 0, ""),
  ];
}

// "fidgets", "all fidgets", "everything", "all toys"
function groupFrom(shop: HelperShop, phrase: string): { label: string; products: Product[] } | null {
  const w = phrase.toLowerCase().replace(/\b(all|the|of|every|our)\b/g, " ").trim();
  if (/^(everything|toys?|products?|items?|shop|store|)$/.test(w.replace(/\s+/g, " "))) {
    return { label: "the shop", products: shop.products.filter((p) => !FIXED_PRICE_IDS.includes(p.id)) };
  }
  const singular = w.replace(/s$/, "");
  const category = shop.categories.find((c) => {
    const label = c.label.toLowerCase();
    return label === w || label.replace(/s$/, "") === singular || c.value === w || c.value.replace(/s$/, "") === singular;
  });
  return category
    ? { label: category.label, products: shop.products.filter((p) => p.category === category.value && !FIXED_PRICE_IDS.includes(p.id)) }
    : null;
}

function setting(shop: HelperShop, path: SettingPath, to: unknown, label: string): Change | null {
  const from = getPath(shop, path);
  return from === to ? null : { kind: "setting", path, from, to, label };
}

function propose(changes: (Change | null)[], already: string): HelperReply {
  const real = changes.filter((c): c is Change => c !== null);
  if (real.length === 0) return { text: already };
  const shown = real.filter((c) => c.label).length;
  return { text: shown === 1 ? "Here's the change I'll make:" : `Here are the ${shown} changes I'll make:`, changes: real };
}

function onOff(lower: string): boolean | null {
  if (/\b(off|disable|stop|hide|end)\b/.test(lower)) return false;
  if (/\b(on|enable|start|show|turn on|switch on)\b/.test(lower)) return true;
  return null;
}

const COMMANDS: Command[] = [
  // Questions about the Helper itself.
  ({ lower }) => (/\b(what can you do|help|commands|how do (i|you) use)\b/.test(lower) ? { text: whatCanYouDo() } : null),
  ({ lower }) => (/\b(safe|mess (it )?up|break)\b/.test(lower) && /\b(you|it|helper|ai)\b/.test(lower) ? { text: IS_IT_SAFE } : null),
  ({ lower }) => (/^is it safe/.test(lower) ? { text: IS_IT_SAFE } : null),
  ({ lower }) => (/\bwho (made|built|created|are) you\b|\bare you (an? )?(ai|claude|robot|real)\b/.test(lower) ? { text: WHO_MADE_YOU } : null),

  // Words people choose (checked first, so their text can't trigger other commands).
  // Sale banner words.
  ({ shop, text }) => {
    const m = text.match(/\bbanner\s+(headline|title|heading|subtext|sub text|small text|text)\s+(?:to|=|:)\s+(.+)/i);
    if (!m) return null;
    const path: SettingPath = /head|title/i.test(m[1]) ? "banner.headline" : "banner.subtext";
    const value = cleanText(m[2], NAME_MAX);
    if (!value) return { text: "What should the banner say?" };
    return propose([setting(shop, path, value, `Sale banner ${path === "banner.headline" ? "headline" : "small text"}: ${quote(value)}`)], "The banner already says that.");
  },
  // Homepage text.
  ({ shop, text }) => {
    const m = text.match(/\b(?:change|set|make)\s+(?:the\s+)?(?:home\s?page\s+)?(headline|big text|title|highlight|coloured text|colored text|intro|introduction|about title|about text|about)\s+(?:to|say|says)\s+(.+)/i);
    if (!m) return null;
    const what = m[1].toLowerCase();
    const path: SettingPath =
      what === "about title" ? "homeText.aboutTitle"
      : what.startsWith("about") ? "homeText.aboutText"
      : /intro/.test(what) ? "homeText.heroIntro"
      : /highlight|colou?red/.test(what) ? "homeText.heroHighlight"
      : "homeText.heroHeadline";
    const value = cleanText(m[2], path === "homeText.aboutText" || path === "homeText.heroIntro" ? TEXT_MAX * 2 : NAME_MAX);
    if (!value) return { text: "What should it say?" };
    const names: Record<string, string> = {
      "homeText.heroHeadline": "Homepage headline",
      "homeText.heroHighlight": "Homepage coloured word",
      "homeText.heroIntro": "Homepage intro",
      "homeText.aboutTitle": "About title",
      "homeText.aboutText": "About text",
    };
    return propose([setting(shop, path, value, `${names[path]}: ${quote(value)}`)], "It already says that.");
  },

  // Rename and description.
  ({ shop, text }) => {
    const m = text.match(/\b(?:rename|call)\s+(.+?)\s+(?:to|as)\s+(.+)/i) ?? text.match(/\bchange\s+(?:the\s+)?name\s+of\s+(.+?)\s+to\s+(.+)/i);
    if (!m) return null;
    const name = cleanText(m[2], NAME_MAX);
    if (!name) return { text: "What should the new name be?" };
    return onProduct(shop, m[1], (p) => propose([p.name === name ? null : productChange(p, "name", name, `Rename “${p.name.trim()}” → “${name}”`)], "It already has that name."));
  },
  ({ shop, text }) => {
    const m = text.match(/\b(?:change|set)\s+(?:the\s+)?description\s+(?:of|for)\s+(.+?)\s+to\s+(.+)/i);
    if (!m) return null;
    const description = cleanText(m[2], TEXT_MAX);
    if (!description) return { text: "What should the description say?" };
    return onProduct(shop, m[1], (p) => propose([productChange(p, "description", description, `${p.name.trim()}: description ${quote(description)}`)], "It already says that."));
  },

  // Things the Helper must never do.
  ({ lower }) =>
    /\b(delete|remove|get rid of)\b/.test(lower) && !/\b(badge|sale|label)\b/.test(lower)
      ? { text: OFF_LIMITS }
      : null,
  ({ lower }) => (/\b(password|(?<!to )orders?|refunds?|payments?|stripe|members?|accounts?|add (a )?(new )?(product|toy))\b/.test(lower) ? { text: OFF_LIMITS } : null),
  ({ lower }) =>
    /\b(code|layout|fonts?|css|html|buttons?)\b|\b(website|site|page)\b.*\b(looks?|colou?rs?|style|design)\b|\b(looks?|colou?rs?|style|design)\b.*\b(website|site|page)\b|\badd (a )?(new )?page\b/.test(lower)
      ? { text: "I can't change the website's code or how it looks. That's on my off-limits list, so I can't break the site. For changes like that, ask Claude in the Claude app (with a grown-up)." }
      : null,

  // Reviews on/off (before "hide/show", so "hide reviews" means all reviews).
  ({ shop, lower }) => {
    if (!/\breviews?\b/.test(lower) || /\bdelete\b/.test(lower)) return null;
    const on = onOff(lower);
    if (on === null) return null;
    return propose([setting(shop, "reviewSettings.enabled", on, `Reviews & star ratings: ${on ? "ON (shown)" : "OFF (hidden)"}`)], `Reviews are already ${on ? "on" : "off"}.`);
  },

  // Holiday mode.
  ({ shop, lower }) => {
    if (!/\bholiday\b/.test(lower)) return null;
    const on = onOff(lower);
    if (on === null) return null;
    return propose([setting(shop, "holiday.enabled", on, `Holiday mode: ${on ? "ON" : "OFF"}`)], `Holiday mode is already ${on ? "on" : "off"}.`);
  },

  // Sale banner on/off.
  ({ shop, lower }) => {
    if (!/\bbanner\b/.test(lower)) return null;
    const on = onOff(lower);
    if (on === null) return null;
    return propose([setting(shop, "banner.enabled", on, `Sale banner: ${on ? "ON" : "OFF"}`)], `The sale banner is already ${on ? "on" : "off"}.`);
  },

  // Christmas / Halloween decorations.
  ({ shop, lower }) => {
    const m = lower.match(/\b(christmas|xmas|halloween|season|seasonal|decorations?|snow)\b/);
    if (!m || /\bshop\b/.test(lower)) return null;
    let to: SeasonSetting | null = null;
    if (/\bauto(matic)?\b/.test(lower)) to = "auto";
    else if (onOff(lower) === false) to = "off";
    else if (/halloween/.test(lower)) to = "halloween";
    else if (/christmas|xmas|snow/.test(lower)) to = "christmas";
    if (!to) return null;
    const names = { auto: "Automatic", christmas: "Christmas now", halloween: "Halloween now", off: "Off" };
    return propose([setting(shop, "season", to, `Decorations: ${names[shop.season]} → ${names[to]}`)], `Decorations are already set to ${names[to]}.`);
  },

  // Toy of the week.
  ({ shop, text }) => {
    const m = text.match(/\bmake\s+(.+?)\s+(?:the\s+)?toy of the week\b/i) ?? text.match(/\btoy of the week\s+(?:is|to|=|:|should be)\s+(.+)/i);
    if (!m) return null;
    return onProduct(shop, m[1], (p) =>
      propose([setting(shop, "toyOfWeek.productId", p.id, `Toy of the week: ${p.name.trim()}`)], `${p.name.trim()} is already toy of the week.`)
    );
  },

  // End a sale.
  ({ shop, text }) => {
    const m = text.match(/\b(?:end|stop|finish|cancel)\s+(?:the\s+)?sale(?:\s+(?:on|for)\s+(.+))?/i) ?? text.match(/\b(?:take|put)\s+(.+?)\s+off sale\b/i);
    if (!m) return null;
    const target = (m[1] ?? "everything").trim();
    const group = groupFrom(shop, target);
    if (group) {
      const changes = group.products.flatMap(endSaleChanges);
      return propose(changes, `Nothing in ${group.label} is on sale right now.`);
    }
    return onPricedProduct(shop, target, (p) => propose(endSaleChanges(p), `${p.name.trim()} isn't on sale.`));
  },

  // Start a sale: "put X 20% off", "20% off X", "X on sale for 20%".
  ({ shop, text }) => {
    const m =
      text.match(/(?:put\s+|make\s+)?(.+?)\s+(?:on sale\s+)?(?:for\s+)?(\d{1,2})\s*%\s*off\b/i) ??
      text.match(/(\d{1,2})\s*%\s*off\s+(?:on\s+|for\s+)?(.+)/i) ??
      text.match(/(?:put\s+)?(.+?)\s+on sale\s+(?:for\s+|at\s+)?(\d{1,2})\s*%/i);
    if (!m) return null;
    const [phrase, pct] = /^\d+$/.test(m[1]) ? [m[2], Number(m[1])] : [m[1], Number(m[2])];
    if (pct < 1 || pct > 89) return { text: "Sales need to be between 1% and 89% off." };
    const group = groupFrom(shop, phrase.replace(/^(put|make)\s+/i, ""));
    if (group) {
      if (group.products.length === 0) return { text: `There are no toys in ${group.label}.` };
      return propose(group.products.flatMap((p) => saleChanges(p, pct)), "Those are already at that price.");
    }
    return onPricedProduct(shop, phrase, (p) => propose(saleChanges(p, pct), `${p.name.trim()} is already ${pct}% off.`));
  },

  // Set a price.
  ({ shop, text }) => {
    const m =
      text.match(/\b(?:set|change|make)\s+(?:the\s+)?price\s+(?:of|for)\s+(.+?)\s+(?:to|=)\s+\$?(\d+(?:\.\d{1,2})?)/i) ??
      text.match(/\b(?:make|set)\s+(.+?)\s+(?:cost\s+|costs\s+|be\s+|to\s+)?\$(\d+(?:\.\d{1,2})?)/i) ??
      text.match(/^(.+?)\s+(?:should\s+)?(?:cost|costs|be|is now|=)\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:dollars?)?$/i);
    if (!m) return null;
    const price = Number(m[2]);
    if (!(price >= 1 && price <= 1000)) return { text: "Prices need to be between $1 and $1000." };
    return onPricedProduct(shop, m[1], (p) => propose(priceChanges(p, price), `${p.name.trim()} already costs ${money(price)}.`));
  },

  // Stock.
  ({ shop, text }) => {
    const m =
      text.match(/^(.+?)\s+(?:has|have|got)\s+(\d+)\s+left\b/i) ??
      text.match(/\b(?:set\s+)?(?:the\s+)?stock\s+(?:of|for)\s+(.+?)\s+(?:to|=)\s+(\d+)/i) ??
      text.match(/\b(\d+)\s+left\s+(?:of|for)\s+(.+)/i);
    if (!m) return null;
    const [phrase, count] = /^\d+$/.test(m[1]) ? [m[2], Number(m[1])] : [m[1], Number(m[2])];
    if (count === 0) return onProduct(shop, phrase, (p) => propose([productChange(p, "stock", "out-of-stock", `${p.name.trim()}: ${stockText(p.stock)} → out of stock`)], `${p.name.trim()} is already out of stock.`));
    if (count > MAX_STOCK) return { text: `Stock can go up to ${MAX_STOCK}.` };
    return onProduct(shop, phrase, (p) =>
      propose([p.stock === count ? null : productChange(p, "stock", count, `${p.name.trim()}: ${stockText(p.stock)} → ${count} in stock`)], `${p.name.trim()} already has ${count}.`)
    );
  },
  ({ shop, text }) => {
    const m = text.match(/^(?:make\s+|mark\s+|set\s+)?(.+?)\s+(?:is\s+|as\s+|to\s+)?(sold out|out of stock|made to order|back in stock|in stock)$/i);
    if (!m) return null;
    const to: StockLevel = /out/i.test(m[2]) ? "out-of-stock" : "made-to-order";
    return onProduct(shop, m[1], (p) =>
      propose([p.stock === to ? null : productChange(p, "stock", to, `${p.name.trim()}: ${stockText(p.stock)} → ${stockText(to)}`)], `${p.name.trim()} is already ${stockText(to)}.`)
    );
  },

  // Badges.
  ({ shop, text }) => {
    const remove = text.match(/\b(?:remove|take off|clear)\s+(?:the\s+)?(?:badge|label)\s+(?:from|on)\s+(.+)/i);
    if (remove) return onProduct(shop, remove[1], (p) => propose([p.badge ? productChange(p, "badge", "", `${p.name.trim()}: badge removed`) : null], `${p.name.trim()} has no badge.`));
    const m = text.match(/\b(?:mark|make|label|tag)\s+(.+?)\s+(?:as\s+)?(?:a\s+)?(new|best\s?seller)\b/i);
    if (!m) return null;
    const badge: ProductBadge = /new/i.test(m[2]) ? "new" : "bestseller";
    return onProduct(shop, m[1], (p) =>
      propose([p.badge === badge ? null : productChange(p, "badge", badge, `${p.name.trim()}: badge “${BADGE_LABELS[badge]}”`)], `${p.name.trim()} already has that badge.`)
    );
  },

  // Hide or show a toy.
  ({ shop, text }) => {
    const m = text.match(/^(?:please\s+)?(hide|show|unhide)\s+(.+)/i);
    if (!m) return null;
    const show = !/^hide$/i.test(m[1]);
    return onProduct(shop, m[2], (p) =>
      propose([p.active === show ? null : productChange(p, "active", show, `${p.name.trim()}: ${show ? "shown in the shop" : "hidden from the shop"}`)], `${p.name.trim()} is already ${show ? "showing" : "hidden"}.`)
    );
  },

  // Questions about a toy ("how much is the dragon?").
  ({ shop, text }) => {
    const m = text.match(/\b(?:how much (?:is|does|are)|what(?:'s| is) the price of|price of)\s+(.+?)(?:\s+cost)?\??$/i);
    if (!m) return null;
    return onProduct(shop, m[1], (p) => ({
      text: `${p.name.trim()} costs ${money(p.price)}${p.wasPrice > 0 ? ` (on sale, normally ${money(p.wasPrice)})` : ""}. It's ${stockText(p.stock)}${p.active ? "" : " and hidden from the shop"}.`,
    }));
  },
];

// Works out a reply to what was typed. `used` is how many changes were approved this month.
export function helperReply(shop: HelperShop, input: string, used = 0): HelperReply {
  const text = input.trim().replace(/[!?.]+$/, "");
  const lower = text.toLowerCase();
  if (!text) return { text: "Type what you'd like to change, or tap a question below." };
  if (/\b(cost|price|free|pay|money)\b/.test(lower) && /\b(you|helper|ai|this|it)\b/.test(lower) && !/\b(make|set|change|put|of)\b/.test(lower)) {
    return { text: howMuch(used) };
  }
  for (const command of COMMANDS) {
    const reply = command({ shop, text, lower });
    if (reply) return reply;
  }
  return {
    text: `Sorry, I didn't understand that. I only know set phrases. Try one of these:\n${HELPER_EXAMPLES.slice(0, 6).map((e) => `• ${e}`).join("\n")}\n\nOr ask “What can you do?”`,
  };
}
