// server.js — Hospitality-first, Multilingual, Pricing, Customer Profiles, Fast Router, SSML, Square

const express = require("express");
const dotenv = require("dotenv");
const axios = require("axios");
const twilio = require("twilio");
const OpenAI = require("openai");
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const cors = require("cors");

dotenv.config();

const app = express();

// CORS Configuration - Allow all origins for development
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true);

    // Allow all Lovable domains and localhost
    if (origin.includes('lovableproject.com') ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1')) {
      return callback(null, true);
    }

    // Allow all other origins (you can restrict this later)
    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Optional Twilio webhook validation (enable with TWILIO_VALIDATE=true)
const twilioWebhookAuth =
  process.env.TWILIO_VALIDATE === "true"
    ? twilio.webhook({ validate: true })
    : (req, res, next) => next();

// Keep-alive for lower network latency
axios.defaults.httpAgent = new http.Agent({ keepAlive: true });
axios.defaults.httpsAgent = new https.Agent({ keepAlive: true });

// ==== OpenAI client ====
const openaiApiKey = process.env.OPENAI_API_KEY;
let openai = null;
if (openaiApiKey) {
  openai = new OpenAI({ apiKey: openaiApiKey });
} else {
  console.warn("WARNING: OPENAI_API_KEY is missing. AI features will be degraded.");
}

// ==== Square config ====
const squareAccessToken = process.env.SQUARE_ACCESS_TOKEN;
const squareLocationId = process.env.SQUARE_LOCATION_ID;
const SQUARE_BASE_URL = "https://connect.squareupsandbox.com/v2";

// ==== Files ====
const audioDir = path.join(__dirname, "audio-responses");
if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir);
app.use("/audio", express.static(audioDir));

// ==== API Routes ====
const authRoutes = require('./src/routes/auth');
const setupRoutes = require('./src/routes/setup');
const tenantRoutes = require('./src/routes/tenants');
const menuRoutes = require('./src/routes/menu');
const callRoutes = require('./src/routes/calls');
const adminRoutes = require('./src/routes/admin');

app.use('/api/auth', authRoutes);
app.use('/api/setup', setupRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/admin', adminRoutes);

// ==== Personas ====
const STYLE = (process.env.HOSPITALITY_STYLE || "cheerful").toLowerCase();
const PERSONAS = {
  cheerful: {
    openers: [
      "Hi there—thanks for calling!",
      "Welcome! Awesome to hear from you.",
      "Hey! Thanks for calling in!"
    ],
    acks: ["Great choice.", "You got it.", "Perfect!", "Absolutely.", "Sounds delicious."],
    followUps: [
      "Anything else I can add?",
      "Would you like any drinks or sides?",
      "Want to make it a combo?"
    ],
    closers: ["Thanks so much!", "Appreciate you!", "You’re all set—thank you!"]
  },
  calm: {
    openers: ["Hello, thanks for calling.", "Welcome. How can I help today?", "Hi—glad to assist."],
    acks: ["Certainly.", "Understood.", "Noted.", "Okay."],
    followUps: ["Anything else today?", "Would you like a drink or side?", "Can I add anything more?"],
    closers: ["Thank you.", "Much appreciated.", "All set—thanks."]
  },
  upscale: {
    openers: [
      "Good day—thank you for calling.",
      "Welcome. It’s a pleasure to assist.",
      "Hello—how may I serve you today?"
    ],
    acks: ["Excellent.", "Very good.", "Of course.", "Absolutely."],
    followUps: [
      "May I offer a side or beverage?",
      "Would you care for a dessert or drink?",
      "Shall I add anything else?"
    ],
    closers: ["Thank you for choosing us.", "We appreciate your call.", "Delighted to assist."]
  }
};
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
const H = PERSONAS[STYLE] || PERSONAS.cheerful;

// ==== Language support ====

const LANGUAGE_OPTIONS = {
  en: { code: "en-US", name: "English", voice: "Polly.Joanna" },
  es: { code: "es-ES", name: "Spanish", voice: "Polly.Lupe" },
  zh: { code: "zh-CN", name: "Chinese", voice: "Polly.Zhiyu" },

  // optional extras (can ignore):
  hi: { code: "hi-IN", name: "Hindi", voice: "Polly.Aditi" },
  ru: { code: "ru-RU", name: "Russian", voice: "Polly.Tatyana" },
  ar: { code: "ar-SA", name: "Arabic", voice: "Polly.Zeina" },
  fr: { code: "fr-FR", name: "French", voice: "Polly.Celine" }
};

const DEFAULT_LANG_KEY = "en";

function detectLanguageKey(text = "") {
  const t = text.toLowerCase();

  // English + Spanish words
  if (/(spanish|espanol|español)/.test(t)) return "es";
  // Chinese / Mandarin
  if (/(chinese|mandarin|mandarín|mandarin chinese)/.test(t)) return "zh";

  // Some extra stuff if you ever use them
  if (/(hindi|हिंदी)/.test(t)) return "hi";
  if (/(russian|русский)/.test(t)) return "ru";
  if (/(arabic|عربي|عربية)/.test(t)) return "ar";
  if (/(french|français|francais)/.test(t)) return "fr";
  if (/(english|inglés|ingles)/.test(t)) return "en";

  return null;
}

// SUPER broad “are we talking about languages?” detector
function mentionsLanguageWords(text = "") {
  const t = text.toLowerCase();
  return /(language|idioma|spanish|espanol|español|chinese|mandarin)/.test(t);
}

function isLanguageQuestion(text = "") {
  const t = text.toLowerCase();
  return (
    /\b(what|which)\s+languages?\s+(do you|can you)?\s*(speak|talk)?\b/.test(t) ||
    /\bdo you speak\b/.test(t) ||
    /\bcan you speak\b/.test(t) ||
    /\bhablas español\b/.test(t) ||
    /你会说中文/.test(t) ||
    /會說中文/.test(t)
  );
}

// ==== Hospitality Composer ====
const MAX_SENTENCE = 95;

function splitShort(text) {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .flatMap((s) => (s.length > MAX_SENTENCE ? s.match(/.{1,90}(?:\s|$)/g) : [s]))
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
}
function composeReply({ lead, ask, upsell }) {
  const parts = [];
  if (lead) parts.push(lead.trim());
  if (ask) parts.push(ask.trim());
  else if (upsell) parts.push(upsell.trim());
  return splitShort(parts.join(" "));
}
function title(s) {
  return (s || "").replace(/\b\w/g, (c) => c.toUpperCase());
}
function sanitizeSSML(s = "") {
  return s.replace(/&/g, "and");
}
function confirmLine(order) {
  const items = (order.items || [])
    .map((i) => `${i.quantity} x ${i.size ? i.size + " " : ""}${title(i.name)}`)
    .join(", ");
  const who = order.name
    ? `Name ${order.name}${order.phone ? `, phone ${order.phone}` : ""}.`
    : order.phone
    ? `Phone ${order.phone}.`
    : "";
  const where =
    order.method === "delivery" && order.deliveryAddress
      ? `Delivering to ${order.deliveryAddress}.`
      : order.method === "pickup"
      ? `Pickup order.`
      : "";
  const base = `To confirm, your order is: ${items}. ${where} ${who}`.replace(
    /\s+/g,
    " "
  ).trim();
  return splitShort(base);
}
function repairLine() {
  const choices = [
    "Give me a second, just writing that down for you.",
    "One moment, I’m getting that into the system.",
    "Thanks—just a second while I note that for you."
  ];
  return pick(choices);
}

// ==== Menu loading & helpers ====
const MENU_PATH = process.env.MENU_PATH || path.join(__dirname, "menu.json");

const DEFAULT_MENU = {
  categories: {
    pizza: {
      sizes: ["small", "medium", "large"],
      items: ["margherita", "pepperoni", "veggie", "hawaiian"]
    },
    drink: {
      sizes: ["small", "medium", "large"],
      items: ["coke", "sprite", "lemonade", "water"]
    },
    sides: { sizes: [], items: ["garlic bread", "salad", "fries"] },
    dessert: { sizes: [], items: ["tiramisu", "cheesecake", "brownie"] }
  }
};

let MENU = loadMenu();
function loadMenu() {
  try {
    if (fs.existsSync(MENU_PATH)) {
      const data = JSON.parse(fs.readFileSync(MENU_PATH, "utf8"));
      console.log("Menu loaded from", MENU_PATH);
      return data;
    }
  } catch (e) {
    console.error("Failed to load menu.json; using default:", e.message);
  }
  return DEFAULT_MENU;
}
function menuAllItems() {
  return Object.values(MENU.categories).flatMap((c) => c.items);
}
function menuSizesFor(item) {
  for (const cfg of Object.values(MENU.categories)) {
    if (cfg.items.includes(item)) return cfg.sizes || [];
  }
  return [];
}
function menuCategoryOf(item) {
  for (const [cat, cfg] of Object.entries(MENU.categories)) {
    if (cfg.items.includes(item)) return cat;
  }
  return null;
}
app.post("/admin/reload-menu", (req, res) => {
  MENU = loadMenu();
  res.json({ ok: true, categories: Object.keys(MENU.categories) });
});

// ==== Pricing (in cents) ====
const PRICE_TABLE = {
  "margherita_small": 1299,
  "margherita_medium": 1599,
  "margherita_large": 1899,

  "pepperoni_small": 1399,
  "pepperoni_medium": 1699,
  "pepperoni_large": 1999,

  "veggie_small": 1399,
  "veggie_medium": 1699,
  "veggie_large": 1999,

  "hawaiian_small": 1399,
  "hawaiian_medium": 1699,
  "hawaiian_large": 1999,

  "coke_small": 249,
  "coke_medium": 299,
  "coke_large": 349,

  "sprite_small": 249,
  "sprite_medium": 299,
  "sprite_large": 349,

  "lemonade_small": 299,
  "lemonade_medium": 349,
  "lemonade_large": 399,

  water: 149,

  "garlic bread": 499,
  salad: 599,
  fries: 499,

  tiramisu: 699,
  cheesecake: 699,
  brownie: 499
};

function priceKey(name, size) {
  const n = (name || "").toLowerCase().trim();
  const s = (size || "").toLowerCase().trim();
  if (!n) return null;
  if (!s) return n;
  return `${n}_${s}`;
}
function getItemPriceCents(name, size) {
  const key = priceKey(name, size);
  if (!key) return 0;
  return PRICE_TABLE[key] || 0;
}
function computeOrderTotalCents(order) {
  if (!order || !Array.isArray(order.items)) return 0;
  return order.items.reduce((sum, item) => {
    const unit = getItemPriceCents(item.name, item.size);
    const qty = item.quantity || 1;
    return sum + unit * qty;
  }, 0);
}
function formatMoney(cents) {
  const dollars = (cents || 0) / 100;
  return dollars.toFixed(2);
}

// ==== System prompt ====
const ASSISTANT_SYSTEM_PROMPT = (langName = "English") => `
You are a friendly restaurant phone assistant. The caller prefers to speak ${langName}.
You can speak English, Spanish, and Chinese (Mandarin). Always respond in natural ${langName}, like a warm human staff member.

If the caller asks "what languages do you speak" or "do you speak Spanish/Chinese", clearly say that you speak English, Spanish, and Chinese, and ask which they prefer.

Rules for hospitality:
- Acknowledge briefly (3–5 words), then act.
- One ask at a time. Short sentences.
- If caller interrupts, immediately stop speaking.
- Prefer confirmations over apologies; no filler.

Goals:
- Take a food/drink order with hospitality.
- Confirm items, sizes, quantities, pickup/delivery, name & phone.
- For delivery, collect street address (and apt if provided).
- Ask ONLY for the next missing detail.
- When complete, confirm the full order clearly and set done=true.

Menu categories (guidance, not verbatim):
${JSON.stringify(MENU.categories)}

Reply ONLY with ONE valid JSON object:
{
 "reply": "string",
 "order": {
   "items": [{ "name": "string", "size": "string|null", "quantity": number, "notes": "string|null" }],
   "method": "pickup" | "delivery" | null,
   "name": "string|null",
   "phone": "string|null",
   "deliveryAddress": "string|null",
   "done": boolean
 }
}
No extra keys. If size is required (pizza/drink) and missing, ask for it. If done=true, include a clear confirmation line in reply.
`;

// ==== Sessions with TTL cleanup ====
const sessions = new Map(); // { messages, order, langKey, languageConfirmed, greetedReturning, lastSeen }

function newSession() {
  return {
    messages: [],
    order: {
      items: [],
      method: null,
      name: null,
      phone: null,
      deliveryAddress: null,
      done: false
    },
    langKey: DEFAULT_LANG_KEY,
    languageConfirmed: false,
    greetedReturning: false,
    lastSeen: Date.now()
  };
}
function getSession(callSid) {
  let s = sessions.get(callSid);
  if (!s) {
    s = newSession();
    sessions.set(callSid, s);
  }
  s.lastSeen = Date.now();
  return s;
}
function clearSession(callSid) {
  sessions.delete(callSid);
}
setInterval(() => {
  const now = Date.now();
  for (const [sid, s] of sessions) {
    if (now - s.lastSeen > 15 * 60 * 1000) sessions.delete(sid);
  }
}, 60 * 1000);

// ==== Returning customer profiles ====
const customers = new Map();

function rememberCustomer(order, langKey, totalCents) {
  if (!order || !order.phone) return;

  const phone = order.phone;
  let profile = customers.get(phone);

  if (!profile) {
    profile = {
      phone,
      name: order.name || null,
      langKey: langKey || DEFAULT_LANG_KEY,
      orders: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  if (order.name) profile.name = order.name;
  if (langKey) profile.langKey = langKey;

  const orderSnapshot = {
    items: order.items || [],
    method: order.method || null,
    name: order.name || null,
    phone: order.phone || null,
    deliveryAddress: order.deliveryAddress || null,
    done: !!order.done,
    totalCents: typeof totalCents === "number" ? totalCents : null,
    totalFormatted:
      typeof totalCents === "number" ? `$${formatMoney(totalCents)}` : null,
    finishedAt: Date.now()
  };

  profile.orders.push(orderSnapshot);
  profile.updatedAt = Date.now();

  customers.set(phone, profile);
}

function findCustomerByPhone(phone) {
  if (!phone) return null;
  return customers.get(phone) || null;
}

function maybeReturningGreeting(session, leadText) {
  const phone = session?.order?.phone;
  if (!phone || session.greetedReturning) return leadText;

  const existing = findCustomerByPhone(phone);
  if (!existing) return leadText;

  session.greetedReturning = true;

  const name = existing.name;
  const greet = name
    ? `Welcome back, ${name}.`
    : "Welcome back, good to hear from you again.";

  return leadText ? `${greet} ${leadText}` : greet;
}

// ==== Entity & text helpers ====
function extractSize(text) {
  const m = text.match(/\b(small|medium|large)\b/i);
  return m ? m[1].toLowerCase() : null;
}
function extractQuantity(text) {
  const m = text.match(/\b(\d+)\b/);
  return m ? Math.max(1, Math.min(parseInt(m[1], 10), 20)) : 1;
}
function extractName(text) {
  const m = text.match(/\b(name is|i'?m|this is)\s+([A-Za-z][A-Za-z\-']+)/i);
  return m ? m[2] : null;
}
function extractPhone(text) {
  const m = text.match(/(\+?\d[\d \-\(\)]{7,}\d)/);
  return m ? m[1].replace(/[^\d\+]/g, "") : null;
}
function extractAddress(text) {
  if (/\d+ .+ (st|street|ave|avenue|rd|road|blvd|lane|ln|dr|drive)\b/i.test(text)) {
    const m = text.match(/(.+?)$/i);
    return m ? m[0].trim() : null;
  }
  return null;
}
function escRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function findMenuItem(text) {
  const lower = text.toLowerCase();
  for (const item of menuAllItems()) {
    const rx = new RegExp(`\\b${escRegex(item).replace(/\s+/g, "\\s+")}\\b`, "i");
    if (rx.test(lower)) return item;
  }
  return null;
}
function needsSize(item) {
  return (menuSizesFor(item) || []).length > 0;
}
function lastItem(order) {
  const arr = order.items || [];
  return arr.length ? arr[arr.length - 1] : null;
}
function setOrder(o, items) {
  return { ...o, items };
}

// Conversation helpers
function userSaidDone(text = "") {
  const t = text.toLowerCase();
  return /\b(that('?s)? (all|it|everything)|all set|no(,|\.)?\s*(that'?s)? (all|it)|no thanks|we'?re good|place it|go ahead|complete|done)\b/.test(
    t
  );
}
function isFollowUpQuestion(reply = "") {
  const t = (reply || "").toLowerCase();
  return /(\?|anything else|will that be all|can i add anything|would you like.*(drink|side|dessert))/i.test(
    t
  );
}

// ==== Decide next missing slot ====
function nextMissingSlot(order) {
  if (!order.method) return { slot: "method", prompt: "Would you like pickup or delivery?" };
  if (order.method === "delivery") {
    if (!order.deliveryAddress)
      return { slot: "deliveryAddress", prompt: "What’s the delivery address?" };
    if (!order.name) return { slot: "name", prompt: "What name should I put on the order?" };
    if (!order.phone) return { slot: "phone", prompt: "What’s the best phone number?" };
  } else {
    if (!order.name) return { slot: "name", prompt: "What name should I put on the order?" };
    if (!order.phone) return { slot: "phone", prompt: "What’s the best phone number?" };
  }
  if (!order.items || order.items.length === 0)
    return { slot: "item", prompt: "What can I get started for you?" };
  for (const it of order.items) {
    if (needsSize(it.name) && !it.size)
      return {
        slot: "size",
        itemName: it.name,
        prompt: `For the ${it.name}, small, medium, or large?`
      };
    if (!it.quantity || it.quantity < 1)
      return {
        slot: "quantity",
        itemName: it.name,
        prompt: `How many ${it.name} would you like?`
      };
  }
  return null;
}

// ==== Upsell ====
const TODAY_SPECIAL = process.env.TODAY_SPECIAL || "spicy wings";

function suggestUpsell(order) {
  const items = order.items || [];
  const categories = items.map((i) => menuCategoryOf(i.name)).filter(Boolean);
  const suggestSides = !categories.includes("sides");
  const suggestDrinks = !categories.includes("drink");
  if (suggestSides && suggestDrinks)
    return `Would you like a side or a drink with that? Our ${TODAY_SPECIAL} has been really popular.`;
  if (suggestSides)
    return `Would you like to add a side, like fries or ${TODAY_SPECIAL}?`;
  if (suggestDrinks)
    return "Can I get you a drink—coke, sprite, or lemonade?";
  return null;
}

// ==== ETA ====
function getEtaText(order) {
  const method = order.method || "pickup";
  const busy = (process.env.BUSY_MODE || "normal").toLowerCase();

  let low, high;
  if (method === "delivery") {
    low = 30; high = 45;
  } else {
    low = 15; high = 25;
  }
  if (busy === "high") {
    low += 10;
    high += 10;
  }
  return `It should be ready in about ${low} to ${high} minutes.`;
}

// ==== Final confirmation & hangup ====
async function finalizeOrderAndHangup({ twiml, session, callSid, pathLabel, log, openaiMs }) {
  const totalCents = computeOrderTotalCents(session.order);
  const T_BEFORE_SQUARE = Date.now();
  const sq = await createSquareOrderForSession(session, callSid);
  const T_AFTER_SQUARE = Date.now();

  rememberCustomer(session.order, session.langKey, totalCents);

  const totalText = totalCents
    ? ` Your total will be $${formatMoney(totalCents)}.`
    : "";
  const etaText = getEtaText(session.order);
  const confirmStr = confirmLine(session.order);

  const closingLine = splitShort(
    `${pick(H.acks)} ${confirmStr} I’ll place that now.${totalText} ${etaText} ${pick(
      H.closers
    )}`
  );

  saySSML(twiml, closingLine, { rate: "90%", session });
  session.messages.push({ role: "assistant", content: closingLine });
  twiml.hangup();

  const logPayload = {
    path: pathLabel,
    square_ms: T_AFTER_SQUARE - T_BEFORE_SQUARE
  };
  if (typeof openaiMs === "number") logPayload.openai_ms = openaiMs;
  if (sq?.order?.id) logPayload.square_order_id = sq.order.id;
  log(logPayload);

  clearSession(callSid);
}

// ==== Fast router (English only) ====
const FAST_ROUTER_ENABLED = process.env.FAST_ROUTER_ENABLED === "true";

function fastRoute(text, order) {
  const lower = text.toLowerCase();

  if (/\b(hours?|open|close)\b/.test(lower))
    return { reply: "We’re open daily 11am to 10pm. What can I start for you?", order };

  if (/\b(address|where|located|location)\b/.test(lower))
    return { reply: "We’re at 123 Main Street. Would you like pickup or delivery today?", order };

  if (/\b(pick\s?up|to\s?go|take\s?out|pickup)\b/.test(lower)) {
    order = { ...order, method: "pickup" };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `Pickup—${pick(H.acks)}`,
        ask: ask ? ask.prompt : "What can I get started?"
      }),
      order
    };
  }

  if (/\b(deliver|delivery)\b/.test(lower)) {
    order = { ...order, method: "delivery" };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `Delivery—${pick(H.acks)}`,
        ask: ask ? ask.prompt : "What’s the delivery address?"
      }),
      order
    };
  }

  const maybeName = extractName(lower);
  if (maybeName && !order.name) {
    order = { ...order, name: maybeName };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Thanks, ${maybeName}.`,
        ask: ask ? ask.prompt : "What can I add for you?"
      }),
      order
    };
  }
  const maybePhone = extractPhone(lower);
  if (maybePhone && !order.phone) {
    order = { ...order, phone: maybePhone };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Got your number.`,
        ask: ask ? ask.prompt : "Anything else for your order?"
      }),
      order
    };
  }
  const maybeAddr = extractAddress(lower);
  if (maybeAddr && !order.deliveryAddress && order.method === "delivery") {
    order = { ...order, deliveryAddress: maybeAddr };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Thanks.`,
        ask: ask ? ask.prompt : "Anything else for the order?"
      }),
      order
    };
  }

  // remove / change size / change quantity
  if (/\b(remove|delete|scratch|cancel)\b/.test(lower)) {
    const which = findMenuItem(lower);
    if (which) {
      const items = [...(order.items || [])];
      const qty = extractQuantity(lower);
      const idx = items.findIndex((i) => i.name === which);
      if (idx >= 0) {
        items[idx].quantity = Math.max(0, (items[idx].quantity || 1) - qty);
        if (items[idx].quantity === 0) items.splice(idx, 1);
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} Removed ${which}.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  if (/\b(change|make (it|that)|switch)\b/.test(lower) && extractSize(lower)) {
    const size = extractSize(lower);
    const which = findMenuItem(lower) || lastItem(order)?.name;
    if (which) {
      const items = [...(order.items || [])];
      const it = items.find((i) => i.name === which);
      if (it && needsSize(which)) {
        it.size = size;
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} ${which} set to ${size}.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  if (/\b(make (it|that)\s+\d+|add (one|another|\d+)|one more|two more|three more|more)\b/.test(
    lower
  )) {
    const qty = extractQuantity(lower);
    const which = findMenuItem(lower) || lastItem(order)?.name;
    if (which) {
      const items = [...(order.items || [])];
      const it = items.find((i) => i.name === which);
      if (it) {
        const m = lower.match(/\bmake (it|that)\s+(\d+)\b/);
        if (m) it.quantity = Math.max(1, parseInt(m[2], 10));
        else it.quantity = Math.max(1, (it.quantity || 1) + qty);
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} ${which} quantity updated.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  if (order.method === "delivery") {
    const maybeNewAddr = extractAddress(lower);
    if (maybeNewAddr && maybeNewAddr !== order.deliveryAddress) {
      order = { ...order, deliveryAddress: maybeNewAddr };
      const ask = nextMissingSlot(order);
      return {
        reply: composeReply({
          lead: `${pick(H.acks)} Updated your address.`,
          ask: ask ? ask.prompt : suggestUpsell(order)
        }),
        order
      };
    }
  }

  const item = findMenuItem(lower);
  if (item) {
    const qty = extractQuantity(lower);
    const size = extractSize(lower);
    const items = [...(order.items || [])];

    const existing = items.find(
      (i) => i.name === item && (!needsSize(item) || i.size === size || i.size === null)
    );
    if (existing) {
      existing.size = existing.size || size || null;
      existing.quantity = (existing.quantity || 1) + qty;
    } else {
      items.push({ name: item, size: size || null, quantity: qty, notes: null });
    }

    order = { ...order, items };
    const ask = nextMissingSlot(order);
    const ups = !ask ? suggestUpsell(order) : null;

    const leadBits = [];
    if (size) leadBits.push(`${size} ${item}—added.`);
    else leadBits.push(`${item}—added.`);
    leadBits.unshift(pick(H.acks));

    const reply = composeReply({
      lead: leadBits.join(" "),
      ask: ask ? ask.prompt : null,
      upsell: ups
    });
    return { reply, order };
  }

  return null;
}

// ==== TTS (optional) ====
async function generateTTS(replyText, callSid) {
  if (!openai) return null;
  try {
    const speechResponse = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      format: "mp3",
      input: replyText
    });
    const buffer = Buffer.from(await speechResponse.arrayBuffer());
    const fileName = `${callSid}-${Date.now()}.mp3`;
    fs.writeFileSync(path.join(audioDir, fileName), buffer);
    return `/audio/${fileName}`;
  } catch (err) {
    console.error("TTS generation error:", err.response?.data || err.message);
    return null;
  }
}

// ==== Square integration ====
async function createSquareOrderForSession(session, callSid) {
  if (!squareAccessToken || !squareLocationId) {
    console.warn("Square not configured, skipping order creation.");
    return null;
  }
  const summary = session.order.items?.length
    ? session.order.items
        .map(
          (i) =>
            `${i.quantity} x ${i.size ? i.size + " " : ""}${i.name}${
              i.notes ? ` (${i.notes})` : ""
            }`
        )
        .join(", ")
    : "Unstructured phone order";

  const methodText = session.order.method || "pickup";
  const orderIdempotencyKey = `order:${callSid}`;
  const paymentIdempotencyKey = `pay:${callSid}`;

  const totalCents = computeOrderTotalCents(session.order) || 100;

  const orderBody = {
    idempotency_key: orderIdempotencyKey,
    order: {
      location_id: squareLocationId,
      reference_id: session.order.name || "Phone Order",
      line_items: [
        {
          name: "Phone Order",
          quantity: "1",
          base_price_money: { amount: totalCents, currency: "USD" },
          note: `Method: ${methodText}. Items: ${summary}. Name: ${
            session.order.name || ""
          }. Phone: ${session.order.phone || ""}. Address: ${
            session.order.deliveryAddress || ""
          }. Total: $${formatMoney(totalCents)}`
        }
      ],
      fulfillments: [
        methodText === "delivery"
          ? {
              type: "SHIPMENT",
              state: "PROPOSED",
              shipment_details: {
                recipient: { display_name: session.order.name || "Guest" },
                shipping_address: session.order.deliveryAddress
                  ? { address_line_1: session.order.deliveryAddress }
                  : undefined
              }
            }
          : {
              type: "PICKUP",
              state: "PROPOSED",
              pickup_details: {
                schedule_type: "ASAP",
                recipient: { display_name: session.order.name || "Guest" }
              }
            }
      ]
    }
  };

  try {
    const orderRes = await axios.post(`${SQUARE_BASE_URL}/orders`, orderBody, {
      headers: {
        Authorization: `Bearer ${squareAccessToken}`,
        "Content-Type": "application/json",
        "Square-Version": process.env.SQUARE_VERSION || "2025-01-15"
      }
    });
    const order = orderRes.data.order;
    console.log("Square order created ✅:", order.id);

    const paymentBody = {
      idempotency_key: paymentIdempotencyKey,
      amount_money: { amount: totalCents, currency: "USD" },
      source_id: "CASH",
      cash_details: { buyer_supplied_money: { amount: totalCents, currency: "USD" } },
      location_id: squareLocationId,
      order_id: order.id
    };
    const payRes = await axios.post(`${SQUARE_BASE_URL}/payments`, paymentBody, {
      headers: {
        Authorization: `Bearer ${squareAccessToken}`,
        "Content-Type": "application/json",
        "Square-Version": process.env.SQUARE_VERSION || "2025-01-15"
      }
    });
    console.log("Square payment created ✅:", payRes.data.payment?.id);
    return { order, payment: payRes.data.payment };
  } catch (err) {
    console.error("Error creating Square order/payment ❌:", err.response?.data || err.message);
    return null;
  }
}

// ==== Twilio helpers ====
function gatherOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = LANGUAGE_OPTIONS[langKey] || LANGUAGE_OPTIONS[DEFAULT_LANG_KEY];

  return {
    input: "speech",
    action: "/twilio/assistant",
    method: "POST",
    timeout: 3, // Reduced from 4s - faster timeout for interrupts
    language: lang.code,
    speechTimeout: "auto",
    bargeIn: true, // Already enabled - customer can interrupt AI
    partialResultCallback: "/twilio/partial-results" // For real-time speech recognition
  };
}

function saySSML(target, text, opts = {}) {
  const { rate = "94%", session, overrideVoice } = opts;
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = LANGUAGE_OPTIONS[langKey] || LANGUAGE_OPTIONS[DEFAULT_LANG_KEY];
  const voice = overrideVoice || lang.voice;

  target.say(
    { voice },
    `<speak><prosody rate="${rate}">${sanitizeSSML(text)}</prosody></speak>`
  );
}

// ==== Health & test ====
app.get("/", (req, res) =>
  res.send(`AI Ordering (style=${STYLE}) is running 🍕☎️`)
);
app.get("/test-square", async (req, res) => {
  try {
    const response = await axios.get(`${SQUARE_BASE_URL}/locations`, {
      headers: { Authorization: `Bearer ${squareAccessToken}`, "Content-Type": "application/json" }
    });
    res.json({ message: "Square Sandbox OK ✅", locations: response.data.locations || [] });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Square error ❌", error: error.response?.data || error.message });
  }
});

// ==== Admin: customers ====
app.get("/admin/customers", (req, res) => {
  const list = Array.from(customers.values()).map((c) => ({
    phone: c.phone,
    name: c.name,
    preferredLanguage: c.langKey || null,
    totalOrders: c.orders.length,
    lastOrderAt: c.updatedAt,
    lastTotal:
      c.orders.length > 0 ? c.orders[c.orders.length - 1].totalFormatted : null
  }));
  res.json({ customers: list });
});

app.get("/admin/customers/:phone", (req, res) => {
  const phone = req.params.phone;
  const profile = findCustomerByPhone(phone);
  if (!profile) {
    return res.status(404).json({ error: "Customer not found" });
  }
  res.json({ customer: profile });
});

// ==== Twilio: Entry ====
app.post("/twilio/voice", twilioWebhookAuth, async (req, res) => {
  const callSid = req.body.CallSid;
  const session = getSession(callSid);

  // Enable call recording
  const twiml = new twilio.twiml.VoiceResponse();
  twiml.record({
    maxLength: 300, // 5 minutes max
    transcribe: false,
    recordingStatusCallback: `${process.env.BASE_URL || ''}/twilio/recording-status`
  });

  const gather = twiml.gather(gatherOpts(session));

  // Start naturally in English - detect language from first response
  saySSML(
    gather,
    `${pick(H.openers)} <break time="200ms"/> What can I get started for you today?`,
    { rate: "94%", session }
  );

  res.type("text/xml").send(twiml.toString());
});

// ==== Twilio: Recording Status Callback ====
app.post("/twilio/recording-status", twilioWebhookAuth, (req, res) => {
  const { RecordingSid, RecordingUrl, CallSid, RecordingStatus } = req.body;

  if (RecordingStatus === 'completed') {
    console.log(JSON.stringify({
      event: 'recording_completed',
      callSid: CallSid,
      recordingSid: RecordingSid,
      url: RecordingUrl
    }));
    // Could save to database here
  }

  res.status(200).send('OK');
});

// ==== Twilio: Partial Results (for faster interrupts) ====
app.post("/twilio/partial-results", twilioWebhookAuth, (req, res) => {
  const { CallSid, UnstableSpeechResult, Stability } = req.body;

  // Log partial speech for debugging/analytics
  if (UnstableSpeechResult && Stability > 0.5) {
    console.log(JSON.stringify({
      event: 'partial_speech',
      callSid: CallSid,
      text: UnstableSpeechResult,
      stability: Stability
    }));
  }

  res.status(200).send('OK');
});

// ==== Response Cache for Common Phrases ====
const responseCache = new Map();
function getCachedResponse(key) {
  return responseCache.get(key);
}
function setCachedResponse(key, value) {
  responseCache.set(key, value);
  // Limit cache size to 100 entries
  if (responseCache.size > 100) {
    const firstKey = responseCache.keys().next().value;
    responseCache.delete(firstKey);
  }
}

// ==== Twilio: Assistant ====
const OPENAI_TIMEOUT_MS = parseInt(process.env.OPENAI_TIMEOUT_MS || "1800", 10); // Reduced for lower latency

app.post("/twilio/assistant", twilioWebhookAuth, async (req, res) => {
  const T0 = Date.now();
  const callSid = req.body.CallSid;
  const speech = (req.body.SpeechResult || "").trim();
  const twiml = new twilio.twiml.VoiceResponse();
  const session = getSession(callSid);

  const log = (extra = {}) =>
    console.log(JSON.stringify({ callSid, latency_ms: Date.now() - T0, ...extra }));

  if (!speech) {
    const gather = twiml.gather(gatherOpts(session));
    saySSML(gather, repairLine(), { session });
    log({ path: "no_speech" });
    return res.type("text/xml").send(twiml.toString());
  }

  session.messages.push({ role: "user", content: speech });

  // === Auto-detect language from first utterance ===
  if (!session.languageConfirmed) {
    const detected = detectLanguageKey(speech);

    // Default to English if no specific language detected
    session.langKey = detected || 'en';
    session.languageConfirmed = true;

    log({ path: "language_auto_detected", lang: session.langKey });
    // Continue to normal order processing - no explicit language confirmation
  }

  // === Mid-call language switch ===
  const maybeSwitch = detectLanguageKey(speech);
  if (maybeSwitch && maybeSwitch !== session.langKey && LANGUAGE_OPTIONS[maybeSwitch]) {
    session.langKey = maybeSwitch;

    const gather = twiml.gather(gatherOpts(session));
    let switchReply;
    if (maybeSwitch === "es") {
      switchReply =
        "Claro, podemos continuar en español. ¿Qué te gustaría pedir o cambiar de tu orden?";
    } else if (maybeSwitch === "zh") {
      switchReply =
        "好的，我们可以用中文继续。请问您想点什么，或者需要更改订单吗？";
    } else {
      switchReply =
        "No problem, we can continue in English. What would you like to order or change?";
    }

    saySSML(gather, switchReply, { rate: "92%", session });
    session.messages.push({ role: "assistant", content: switchReply });

    log({ path: "switch_language", lang: maybeSwitch });
    return res.type("text/xml").send(twiml.toString());
  }

  // === Direct language-question handler (runs BEFORE LLM) ===
  if (isLanguageQuestion(speech) || (mentionsLanguageWords(speech) && !findMenuItem(speech))) {
    const gather = twiml.gather(gatherOpts(session));
    let reply;
    if (session.langKey === "es") {
      reply =
        "Puedo hablar inglés, español y chino. ¿En cuál prefieres que sigamos?";
    } else if (session.langKey === "zh") {
      reply =
        "我会说英文、西班牙文和中文。您想用哪一种语言继续？";
    } else {
      reply =
        "I can speak English, Spanish, and Chinese. Which language would you like to use?";
    }
    saySSML(gather, reply, { rate: "92%", session });
    session.messages.push({ role: "assistant", content: reply });

    log({ path: "language_question" });
    return res.type("text/xml").send(twiml.toString());
  }

  // === Main flow ===

  // Fast router (English only)
  let quick = null;
  if (FAST_ROUTER_ENABLED && (session.langKey || DEFAULT_LANG_KEY) === "en") {
    quick = fastRoute(speech, session.order);
    if (!quick) {
      const missing = nextMissingSlot(session.order);
      if (missing && /^(yes|yeah|yup|sure|okay|ok|alright)\b/i.test(speech)) {
        quick = {
          reply: composeReply({ lead: pick(H.acks), ask: missing.prompt }),
          order: session.order
        };
      }
    }
  }

  if (quick) {
    session.order = quick.order;
    const pending = nextMissingSlot(session.order);
    const callerIsDone = userSaidDone(speech);

    if (!pending && session.order.items.length > 0 && callerIsDone) {
      session.order.done = true;

      await finalizeOrderAndHangup({
        twiml,
        session,
        callSid,
        pathLabel: "fast",
        log
      });

      return res.type("text/xml").send(twiml.toString());
    } else {
      const ups = !pending ? suggestUpsell(session.order) : null;
      const lead = maybeReturningGreeting(session, quick.reply);
      const reply = composeReply({
        lead,
        ask: pending?.prompt || null,
        upsell: ups
      });

      const gather = twiml.gather(gatherOpts(session));
      saySSML(gather, reply, { session });
      session.messages.push({ role: "assistant", content: reply });

      log({ path: "fast_continue" });
      return res.type("text/xml").send(twiml.toString());
    }
  }

  // ===== LLM path =====
  if (!openai) {
    const need = nextMissingSlot(session.order);
    const fallbackReply = composeReply({
      lead: pick(H.acks),
      ask: need ? need.prompt : suggestUpsell(session.order) || "What else can I add?"
    });

    const gather = twiml.gather(gatherOpts(session));
    saySSML(gather, fallbackReply, { session });
    session.messages.push({ role: "assistant", content: fallbackReply });

    log({ path: "router_only" });
    return res.type("text/xml").send(twiml.toString());
  }

  const langKey = session.langKey || DEFAULT_LANG_KEY;
  const langName = LANGUAGE_OPTIONS[langKey]?.name || "English";

  const openaiCall = async () => {
    const T_OPENAI_START = Date.now();
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.15,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: ASSISTANT_SYSTEM_PROMPT(langName) },
        { role: "system", content: `Current order state: ${JSON.stringify(session.order)}` },
        session.messages[session.messages.length - 1]
      ],
      max_tokens: 150
    });
    return { completion, dur_ms: Date.now() - T_OPENAI_START };
  };

  const timeout = new Promise((resolve) =>
    setTimeout(() => resolve({ timeout: true }), OPENAI_TIMEOUT_MS)
  );

  let result;
  try {
    result = await Promise.race([openaiCall(), timeout]);
  } catch (e) {
    result = { error: e };
  }

  if (result?.timeout) {
    const gather = twiml.gather(gatherOpts(session));
    const hedge = repairLine();
    saySSML(gather, hedge, { session });
    session.messages.push({ role: "assistant", content: hedge });

    log({ path: "llm_timeout_hedge", hedge_ms: OPENAI_TIMEOUT_MS });
    return res.type("text/xml").send(twiml.toString());
  }

  if (result?.error) {
    const status = result.error?.response?.status;
    if (status === 429) {
      const need = nextMissingSlot(session.order);
      const fallbackReply = composeReply({
        lead: "I’m a bit busy, but let’s keep going.",
        ask: need ? need.prompt : suggestUpsell(session.order) || "What else can I add?"
      });

      const gather = twiml.gather(gatherOpts(session));
      saySSML(gather, fallbackReply, { session });
      session.messages.push({ role: "assistant", content: fallbackReply });

      log({ path: "error_openai_429_backoff" });
      return res.type("text/xml").send(twiml.toString());
    }

    saySSML(
      twiml,
      "Sorry, I’m having trouble right now. Please try again later.",
      { session }
    );
    session.messages.push({
      role: "assistant",
      content: "Sorry, I’m having trouble right now. Please try again later."
    });
    twiml.hangup();
    clearSession(callSid);

    log({ path: "error_openai_other" });
    return res.type("text/xml").send(twiml.toString());
  }

  const { completion, dur_ms } = result;

  const raw = completion.choices?.[0]?.message?.content || "{}";
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = {
      reply: "Got it—could you repeat that just once more?",
      order: session.order
    };
  }

  const newOrder = parsed.order || session.order;
  const mergedItems = Array.isArray(newOrder.items)
    ? newOrder.items.map((i) => ({
        name: (i.name || "").toLowerCase(),
        size: i.size ? i.size.toString().toLowerCase() : null,
        quantity:
          typeof i.quantity === "number" ? Math.max(1, Math.min(i.quantity, 20)) : 1,
        notes: i.notes ? i.notes.toString() : null
      }))
    : session.order.items;

  session.order = {
    items: mergedItems,
    method: typeof newOrder.method === "string" ? newOrder.method : session.order.method,
    name: typeof newOrder.name === "string" ? newOrder.name : session.order.name,
    phone: typeof newOrder.phone === "string" ? newOrder.phone : session.order.phone,
    deliveryAddress:
      typeof newOrder.deliveryAddress === "string"
        ? newOrder.deliveryAddress
        : session.order.deliveryAddress,
    done:
      typeof newOrder.done === "boolean"
        ? newOrder.done
        : session.order.done
  };

  let replyOut = parsed.reply || "Got it. What else can I add?";
  const need = nextMissingSlot(session.order);
  if (!session.order.done && need) {
    replyOut = composeReply({ lead: parsed.reply, ask: need.prompt });
  }

  for (const it of session.order.items) {
    if (needsSize(it.name) && !it.size) {
      session.order.done = false;
      replyOut = composeReply({
        lead: replyOut,
        ask: `For the ${it.name}, small, medium, or large?`
      });
      break;
    }
  }

  if (isFollowUpQuestion(parsed.reply)) {
    session.order.done = false;
  }

  if (session.order.done && userSaidDone(speech) && !isFollowUpQuestion(parsed.reply)) {
    session.order.done = true;

    await finalizeOrderAndHangup({
      twiml,
      session,
      callSid,
      pathLabel: "llm_done",
      log,
      openaiMs: dur_ms
    });

    return res.type("text/xml").send(twiml.toString());
  } else {
    const ups = suggestUpsell(session.order);
    const lead = maybeReturningGreeting(session, replyOut);
    const reply = composeReply({ lead, ask: null, upsell: ups });

    const gather = twiml.gather(gatherOpts(session));
    saySSML(gather, reply, { session });
    session.messages.push({ role: "assistant", content: reply });

    log({ path: "llm_continue", openai_ms: dur_ms });
    return res.type("text/xml").send(twiml.toString());
  }
});

// ==== Startup ====
const PORT = process.env.PORT || 3000;
console.log("OpenAI key present:", !!openaiApiKey);
console.log("Square token present:", !!squareAccessToken);
console.log("Square location ID:", squareLocationId || "MISSING");
console.log("Hospitality style:", STYLE);
console.log(
  "Twilio validation:",
  process.env.TWILIO_VALIDATE === "true" ? "ENABLED" : "DISABLED"
);
console.log("Fast router enabled:", FAST_ROUTER_ENABLED);
console.log("OpenAI timeout (ms):", OPENAI_TIMEOUT_MS);
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
