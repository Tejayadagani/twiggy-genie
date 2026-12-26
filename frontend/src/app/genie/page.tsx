"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  IceCreamBowl,
  MapPin,
  Mic,
  Minus,
  Plus,
  RotateCcw,
  Salad,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { DishRow } from "@/components/DishRow";
import { ALLERGENS, BUDGETS, DIETS, QUICK_AVOID, dietLabel, resolveAllergenAlias, type ChatEntry, type UserProfile } from "@/lib/types";

const QUICK_PROMPTS = [
  {
    icon: Flame,
    tone: "from-orange-500 to-amber-500",
    bg: "bg-orange-50",
    title: "Something spicy under ₹300",
    sub: "Quick delivery near me",
    prompt: "Order something spicy under ₹300 that arrives in 30 minutes",
  },
  {
    icon: Salad,
    tone: "from-emerald-500 to-teal-500",
    bg: "bg-emerald-50",
    title: "What's open right now?",
    sub: "Top picks for my diet",
    prompt: "Show me the best dishes available right now",
  },
  {
    icon: IceCreamBowl,
    tone: "from-pink-500 to-rose-500",
    bg: "bg-rose-50",
    title: "Sweet cravings",
    sub: "Top desserts under ₹200",
    prompt: "Show me top rated desserts under ₹200",
  },
  {
    icon: Utensils,
    tone: "from-violet-500 to-indigo-500",
    bg: "bg-violet-50",
    title: "Crispy veg dosa",
    sub: "Under ₹250, ready fast",
    prompt: "Find me a veg dosa under ₹250",
  },
];

const FOLLOW_UP_CHIPS = [
  "What else is open?",
  "Something under ₹200",
  "Fastest delivery",
  "Where is my order?",
  "Cancel my order",
];

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searched restaurants",
  get_menu: "Checked menu",
  add_to_cart: "Added to cart",
  view_cart: "Checked cart",
  preview_order: "Prepared preview",
  place_order: "Placed order",
  track_order: "Tracked order",
  cancel_order: "Cancelled order",
};

function renderInline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-[#16181d]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={i} className="italic text-[#323642]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded-md bg-[#f2f3f5] px-1.5 py-0.5 text-[12px] font-semibold text-[#16181d]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isSeparatorRow(line: string): boolean {
  const t = line.trim();
  return t.includes("|") && /^\|?[\s:\-|]+\|?$/.test(t) && t.includes("-");
}

function FormattedReply({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (line.startsWith("|") && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2.5 overflow-x-auto rounded-2xl border border-black/[0.07] bg-white shadow-[0_2px_10px_rgba(22,24,29,0.04)]"
        >
          <table className="w-full min-w-[440px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-black/[0.07] bg-gradient-to-r from-[#fff8f1] to-[#fafafa]">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="whitespace-nowrap px-3.5 py-2.5 text-[10px] font-extrabold uppercase tracking-wider text-[#686b78]"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-black/[0.05] transition-colors last:border-b-0 hover:bg-[#fffaf4]">
                  {headers.map((_, ci) => {
                    const cell = r[ci] || "";
                    const isPrice = /^₹\d/.test(cell);
                    const isRating = /^\d\.\d★?$/.test(cell) || /^⭐?\s*\d\.\d/.test(cell);
                    return (
                      <td
                        key={ci}
                        className={`px-3.5 py-2.5 align-middle ${
                          isPrice ? "whitespace-nowrap font-extrabold tabular-nums text-[#16181d]" : "text-[#323642]"
                        } ${ci === 1 ? "font-semibold text-[#16181d]" : ""}`}
                      >
                        {isRating ? (
                          <span className="inline-flex items-center rounded-full bg-[#e8f8f1] px-2 py-0.5 text-[11px] font-bold text-[#0f6c48]">
                            ★ {cell.replace(/[★⭐\s]/g, "")}
                          </span>
                        ) : (
                          renderInline(cell)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (!line) {
      blocks.push(<div key={`sp-${i}`} className="h-1.5" />);
      i++;
      continue;
    }

    if (/^-{3,}$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-2 border-t border-black/[0.08]" />);
      i++;
      continue;
    }

    const headMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headMatch) {
      blocks.push(
        <p key={`h-${i}`} className="mt-1 text-[13px] font-extrabold text-[#16181d]">
          {renderInline(headMatch[1])}
        </p>,
      );
      i++;
      continue;
    }

    const numMatch = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (numMatch) {
      blocks.push(
        <div key={`num-${i}`} className="flex items-start gap-2.5 py-0.5">
          <span className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-[10px] font-extrabold text-white shadow-sm shadow-orange-400/25">
            {numMatch[1]}
          </span>
          <span className="flex-1">{renderInline(numMatch[2])}</span>
        </div>,
      );
      i++;
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("• ") || line.startsWith("* ")) {
      blocks.push(
        <div key={`bul-${i}`} className="flex items-start gap-2.5 pl-1 py-0.5">
          <span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-[#fc8019]" />
          <span className="flex-1">{renderInline(line.slice(2))}</span>
        </div>,
      );
      i++;
      continue;
    }

    blocks.push(<p key={`p-${i}`}>{renderInline(line)}</p>);
    i++;
  }

  return <div className="grid gap-1 text-[14px] leading-[1.6] text-[#2c303a]">{blocks}</div>;
}

type ToolGroupEntry = { name: string; ok: boolean; count: number; allArgs: string[] };
type RenderItem =
  | { kind: "tool_group"; tools: ToolGroupEntry[] }
  | (ChatEntry & { kind: "msg" | "preview" | "alts" });

export default function GeniePage() {
  const { token, profile, cart, chatLog, sending, sendChat, resetChat, setDishQty, apiCall, setProfileDirect, refreshAll, showToast } = useApp();
  const [input, setInput] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fDiet, setFDiet] = useState("nonveg");
  const [fBudget, setFBudget] = useState("");
  const [fAllergens, setFAllergens] = useState<string[]>([]);
  const [fAvoid, setFAvoid] = useState<string[]>([]);
  const [avoidInput, setAvoidInput] = useState("");
  const [savingFilters, setSavingFilters] = useState(false);
  const [cartBusyId, setCartBusyId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFDiet(profile.diet || "nonveg");
    const bStr = profile.budget ? String(Math.round(profile.budget)) : "";
    setFBudget(BUDGETS.some((b) => b.v === bStr) ? bStr : "");
    setFAllergens([...(profile.allergens || [])]);
    setFAvoid([...(profile.avoid || [])]);
    setAvoidInput("");
  }, [profile, filtersOpen]);

  function toggleAllergen(val: string) {
    setFAllergens((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  }

  function toggleAvoid(val: string) {
    setFAvoid((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  }

  function addCustomAvoid() {
    const clean = avoidInput.trim().toLowerCase();
    if (!clean) return;
    const mapped = resolveAllergenAlias(clean);
    if (mapped) {
      setFAllergens((prev) => Array.from(new Set([...prev, ...mapped])));
      showToast(`Blocked ${mapped.map((m) => m.replace("_", " ")).join(" & ")} (matched "${clean}")`);
    } else {
      setFAvoid((prev) => (prev.includes(clean) || prev.length >= 20 ? prev : [...prev, clean]));
    }
    setAvoidInput("");
  }

  async function applyInlineFilters() {
    setSavingFilters(true);
    const res = await apiCall<UserProfile & { detail?: string }>("profile", {
      diet: fDiet,
      allergens: fAllergens,
      avoid: fAvoid,
      budget: fBudget ? Number(fBudget) : null,
    });
    setSavingFilters(false);
    if (res.status !== 200 || !res.data.city) {
      showToast(res.data.detail || "Could not update filters");
      return;
    }
    setProfileDirect(res.data);
    await refreshAll();
    setFiltersOpen(false);
    showToast("Filters updated");
  }

  async function updateCartQty(dishId: string, nextQty: number) {
    if (cartBusyId) return;
    setCartBusyId(dishId);
    await setDishQty(dishId, Math.max(0, nextQty));
    setCartBusyId(null);
  }

  function renderInlineFilterEditor() {
    return (
      <div className="grid gap-3 pt-1">
        <div>
          <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#686b78]">Diet</div>
          <div className="flex flex-wrap gap-1.5">
            {DIETS.map((d) => {
              const active = fDiet === d.v;
              return (
                <button
                  key={d.v}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFDiet(d.v)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                    active
                      ? "border-[#fc8019] bg-[#fff3e8] text-[#d96206]"
                      : "border-black/[0.08] bg-white text-[#3d4152] hover:border-[#fc8019]/50"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#686b78]">Budget</div>
          <div className="flex flex-wrap gap-1.5">
            {BUDGETS.map((b) => {
              const active = fBudget === b.v;
              return (
                <button
                  key={b.v || "any"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFBudget(b.v)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                    active
                      ? "border-[#1ba672] bg-[#eefaf4] text-[#0f6c48]"
                      : "border-black/[0.08] bg-white text-[#3d4152] hover:border-[#1ba672]/50"
                  }`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#686b78]">Block allergies</div>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => {
              const active = fAllergens.includes(a.v);
              return (
                <button
                  key={a.v}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleAllergen(a.v)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                    active
                      ? "border-[#d93025] bg-[#fdeceb] text-[#c62828]"
                      : "border-black/[0.08] bg-white text-[#3d4152] hover:border-[#d93025]/40"
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5">
            <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#686b78]">Avoid items</div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AVOID.map((q) => {
                const active = fAvoid.includes(q.v);
                return (
                  <button
                    key={q.v}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAvoid(q.v)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                      active
                        ? "border-[#d93025] bg-[#fdeceb] text-[#c62828]"
                        : "border-black/[0.08] bg-white text-[#3d4152] hover:border-[#d93025]/40"
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              type="text"
              value={avoidInput}
              onChange={(e) => setAvoidInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomAvoid();
                }
              }}
              placeholder="Other dish or item to avoid"
              className="min-w-0 flex-1 rounded-full border border-black/[0.10] bg-[#fafafa] px-3 py-1.5 text-[11px] font-medium text-[#16181d] placeholder:text-[#8c909c] focus:border-[#d93025] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={addCustomAvoid}
              className="flex-none rounded-full bg-[#16181d] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#2a2d36] active:scale-95"
            >
              Add
            </button>
          </div>
          {fAvoid.filter((x) => !QUICK_AVOID.some((q) => q.v === x)).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {fAvoid
                .filter((x) => !QUICK_AVOID.some((q) => q.v === x))
                .map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1 rounded-full border border-[#f5c2be] bg-[#fff3f2] px-2.5 py-0.5 text-[11px] font-bold capitalize text-[#b91c1c]"
                >
                  No {item}
                  <button
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() => setFAvoid((prev) => prev.filter((x) => x !== item))}
                    className="rounded-full p-0.5 hover:bg-[#fde2e0]"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {cartCount > 0 && (
          <p className="text-[10px] font-semibold text-[#c62828]">
            Changing filters clears your current cart for safety.
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] pt-2.5">
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-bold text-[#3d4152] transition hover:bg-[#f4f5f7]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingFilters}
            onClick={applyInlineFilters}
            className="rounded-full bg-[#fc8019] px-4 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-[#e86e0c] active:scale-95 disabled:opacity-55"
          >
            {savingFilters ? "Saving…" : "Apply"}
          </button>
        </div>
      </div>
    );
  }

  // Combine consecutive tool events into a sleek step-trail row
  const timeline = useMemo<RenderItem[]>(() => {
    const out: RenderItem[] = [];
    for (const entry of chatLog) {
      if (entry.kind === "tool") {
        const last = out[out.length - 1];
        const tName = entry.name || "tool";
        const tOk = Boolean(entry.ok);
        const tArg = entry.args || "{}";
        if (last && last.kind === "tool_group") {
          const prevTool = last.tools[last.tools.length - 1];
          if (prevTool && prevTool.name === tName && prevTool.ok === tOk) {
            prevTool.count += 1;
            prevTool.allArgs.push(tArg);
          } else {
            last.tools.push({ name: tName, ok: tOk, count: 1, allArgs: [tArg] });
          }
        } else {
          out.push({
            kind: "tool_group",
            tools: [{ name: tName, ok: tOk, count: 1, allArgs: [tArg] }],
          });
        }
      } else {
        out.push(entry as RenderItem);
      }
    }
    return out;
  }, [chatLog]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline, sending]);

  if (!token) {
    return (
      <div className="mx-auto my-14 max-w-md rounded-3xl border border-black/[0.06] bg-white p-9 text-center shadow-[0_20px_50px_rgba(22,24,29,0.08)]">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-white shadow-lg shadow-orange-400/30">
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-[#16181d]">Meet Genie</h1>
        <p className="mt-1.5 mb-6 text-sm text-[#686b78]">
          Sign in to discover restaurants, build your cart, and place orders effortlessly.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center gap-2 rounded-full bg-[#fc8019] px-7 py-3 text-sm font-bold text-white shadow-md shadow-orange-400/30 transition hover:bg-[#e86e0c] active:scale-[0.98]"
        >
          Sign in <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  function startVoice() {
    const w = window as unknown as {
      SpeechRecognition?: new () => { lang: string; onresult: (e: { results: { transcript: string }[][] }) => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: { transcript: string }[][] }) => void; start: () => void };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-IN";
    rec.onresult = async (ev) => {
      const rep = await sendChat(ev.results[0][0].transcript);
      if (rep && "speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(rep));
    };
    rec.start();
  }

  const isFresh = chatLog.length <= 1;
  const cartCount = cart.items.reduce((s, i) => s + i.quantity, 0);
  const firstName = profile?.name ? profile.name.split(" ")[0] : "";

  return (
    <div className="mx-auto grid h-[calc(100dvh-82px)] max-w-[1180px] grid-cols-1 gap-4 pb-1 sm:h-[calc(100dvh-104px)] sm:gap-5 sm:pb-3 lg:grid-cols-[1fr_300px]">
      {/* Main Studio Conversation Card */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-black/[0.07] bg-white shadow-[0_18px_50px_rgba(22,24,29,0.08)] sm:rounded-[28px]">
        {/* Studio Header */}
        <header className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-gradient-to-r from-[#fff8f1] via-white to-white px-3.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex-none">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-white shadow-md shadow-orange-400/35">
                <Sparkles className="h-4 w-4" />
              </div>
              <span
                aria-hidden="true"
                className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                  sending ? "animate-pulse bg-[#fc8019]" : "bg-[#1ba672]"
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[15px] font-extrabold tracking-tight text-[#16181d]">Genie</h1>
                <span className="rounded-full bg-[#e8f8f1] px-2 py-0.5 text-[10px] font-bold text-[#0f6c48]">
                  {sending ? "Working…" : "Online"}
                </span>
              </div>
              <p className="truncate text-[11px] font-medium text-[#686b78]">
                {profile
                  ? `${profile.city} • ${dietLabel(profile.diet)}${profile.allergens.length ? ` • No ${profile.allergens.join(", ")}` : ""}${profile.budget ? ` • ₹${profile.budget}` : ""}`
                  : "Your personal food assistant"}
              </p>
            </div>
          </div>

          <div className="flex flex-none items-center gap-2">
            {!isFresh && (
              <button
                type="button"
                onClick={() => resetChat(`Fresh chat started for ${profile?.city || "you"}. What are you craving?`, true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-bold text-[#3d4152] shadow-sm transition hover:border-[#fc8019] hover:text-[#16181d] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019]"
              >
                <RotateCcw className="h-3 w-3" /> <span className="hidden sm:inline">New chat</span>
              </button>
            )}
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-sm transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019] ${
                filtersOpen
                  ? "border-[#fc8019] bg-[#fff3e8] text-[#d96206]"
                  : "border-black/[0.08] bg-white text-[#3d4152] hover:border-[#fc8019]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#1ba672]" /> Filters
            </button>
            {cartCount > 0 && (
              <Link
                href="/cart"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1ba672] px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:brightness-95 active:scale-95 lg:hidden"
              >
                <ShoppingBag className="h-3 w-3" /> {cartCount} • ₹{cart.total}
              </Link>
            )}
          </div>
        </header>

        {/* Compact Inline Filters Drawer on Mobile / Tablet */}
        {filtersOpen && (
          <div className="msg-in border-b border-black/[0.06] bg-[#fffcf8] px-5 py-3.5 lg:hidden">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">Quick Filters</span>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setFiltersOpen(false)}
                className="rounded-full p-1 text-[#686b78] hover:bg-black/[0.05]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {renderInlineFilterEditor()}
          </div>
        )}

        {/* Scrollable Conversation Canvas */}
        <div className="genie-canvas no-scrollbar flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {isFresh ? (
            <div className="flex min-h-full flex-col items-center justify-center py-6 text-center">
              <div className="relative mb-5">
                <div aria-hidden="true" className="absolute -inset-4 rounded-full bg-orange-400/20 blur-xl" />
                <div className="relative grid h-16 w-16 place-items-center rounded-[22px] bg-gradient-to-br from-[#fc8019] via-[#ff6b1a] to-[#ff4d1a] text-white shadow-xl shadow-orange-400/35">
                  <Sparkles className="h-8 w-8" />
                </div>
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#16181d] sm:text-[32px]">
                What are you craving{firstName ? `, ${firstName}` : ""}?
              </h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#686b78]">
                Ask me to find dishes, build your cart, prepare an order preview, or track and cancel orders — all in one place.
              </p>

              <div className="mt-8 grid w-full max-w-xl grid-cols-1 gap-3 text-left sm:grid-cols-2">
                {QUICK_PROMPTS.map((q) => {
                  const Icon = q.icon;
                  return (
                    <button
                      key={q.title}
                      type="button"
                      disabled={sending}
                      onClick={() => sendChat(q.prompt)}
                      className="group flex items-center gap-3.5 rounded-2xl border border-black/[0.07] bg-white/95 p-4 shadow-[0_4px_18px_rgba(22,24,29,0.04)] backdrop-blur-sm transition duration-150 hover:-translate-y-0.5 hover:border-[#fc8019]/60 hover:shadow-[0_12px_28px_rgba(252,128,25,0.12)] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019]"
                    >
                      <div
                        className={`grid h-10 w-10 flex-none place-items-center rounded-xl bg-gradient-to-br ${q.tone} text-white shadow-sm transition group-hover:scale-105`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-[#16181d]">{q.title}</div>
                        <div className="mt-0.5 truncate text-[11px] font-medium text-[#686b78]">{q.sub}</div>
                      </div>
                      <ChevronRight className="h-4 w-4 flex-none text-[#b0b4c0] transition group-hover:translate-x-0.5 group-hover:text-[#fc8019]" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-[780px] flex-col gap-4 pb-2">
              {timeline.map((entry, idx) => {
                if (entry.kind === "tool_group") {
                  return (
                    <div key={idx} className="msg-in flex flex-col items-start gap-1.5 pl-11">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.tools.map((t, ti) => {
                          const key = `${idx}-${ti}`;
                          const open = expandedKey === key;
                          const label = TOOL_LABELS[t.name] || t.name;
                          return (
                            <React.Fragment key={key}>
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => setExpandedKey(open ? null : key)}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019] ${
                                  t.ok
                                    ? "border-[#cceadd] bg-[#f1faf5] text-[#0f6c48] hover:bg-[#e5f5ec]"
                                    : "border-[#f6c8c4] bg-[#fdf1f0] text-[#c62828] hover:bg-[#fbe4e2]"
                                }`}
                              >
                                {t.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                <span>
                                  {label}
                                  {t.count > 1 ? ` ×${t.count}` : ""}
                                </span>
                              </button>
                              {ti < entry.tools.length - 1 && (
                                <ChevronRight className="h-3 w-3 text-[#b0b4c0]" aria-hidden="true" />
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                      {entry.tools.map((t, ti) => {
                        const key = `${idx}-${ti}`;
                        if (expandedKey !== key || !t.allArgs.length) return null;
                        return (
                          <div key={`args-${key}`} className="grid max-w-full gap-1">
                            {t.allArgs.map((a, ai) => (
                              <code
                                key={ai}
                                className="max-w-full break-all rounded-xl border border-black/[0.06] bg-white px-3 py-1.5 text-[10px] text-[#3d4152] shadow-sm"
                              >
                                {a}
                              </code>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                if (entry.kind === "preview") {
                  return (
                    <div
                      key={idx}
                      className="msg-in ml-11 max-w-md overflow-hidden rounded-[22px] border border-[#f5cfa0] bg-white shadow-[0_12px_32px_rgba(252,128,25,0.12)]"
                    >
                      <div className="flex items-center justify-between bg-gradient-to-r from-[#fff3e4] to-[#fffaf4] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#fc8019] text-white">
                            <ShoppingBag className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[13px] font-extrabold text-[#16181d]">Ready to order</span>
                        </div>
                        {entry.eta != null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f8f1] px-2.5 py-0.5 text-[11px] font-bold text-[#0f6c48]">
                            <Clock className="h-3 w-3" /> ~{entry.eta} mins
                          </span>
                        )}
                      </div>
                      <div className="px-4 py-3">
                        <div className="grid gap-1.5 border-b border-dashed border-black/15 pb-3 text-[13px]">
                          {(entry.items || []).map((i) => (
                            <div key={i.id} className="flex items-center justify-between gap-2 text-[#2c303a]">
                              <span className="font-medium">
                                <strong className="text-[#fc8019]">{i.quantity}×</strong> {i.name}
                              </span>
                              <span className="font-bold tabular-nums text-[#16181d]">₹{i.price * i.quantity}</span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#686b78]">Total</div>
                            <div className="text-xl font-extrabold tabular-nums text-[#16181d]">₹{entry.total}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => sendChat("yes")}
                            disabled={sending}
                            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1ba672] to-[#159365] px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/25 transition hover:brightness-105 active:scale-[0.97] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1ba672]"
                          >
                            {entry.needsSecond ? "Confirm again (>₹2,000)" : "Confirm & Place Order"}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (entry.kind === "alts") {
                  return (
                    <div
                      key={idx}
                      className="msg-in ml-11 overflow-hidden rounded-2xl border border-black/[0.07] bg-white px-4 shadow-[0_6px_22px_rgba(22,24,29,0.06)]"
                    >
                      <div className="border-b border-black/[0.06] py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">
                        Safe alternatives for you
                      </div>
                      {(entry.alternatives || []).map((d) => (
                        <DishRow key={d.id} dish={d} />
                      ))}
                    </div>
                  );
                }

                if (entry.cls === "me") {
                  return (
                    <div key={idx} className="msg-in flex justify-end">
                      <div className="max-w-[78%] rounded-[22px] rounded-br-md bg-gradient-to-br from-[#1f232d] to-[#12141a] px-4 py-2.5 text-[14px] font-medium leading-relaxed text-white shadow-[0_6px_18px_rgba(18,20,26,0.18)]">
                        {entry.text}
                      </div>
                    </div>
                  );
                }

                if (entry.cls === "err") {
                  return (
                    <div key={idx} className="msg-in flex items-start gap-2.5">
                      <div className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-[#fdeceb] text-[#d93025]">
                        <XCircle className="h-4 w-4" />
                      </div>
                      <div className="max-w-[82%] rounded-2xl rounded-tl-md border border-[#f5c2be] bg-[#fff3f2] px-4 py-2.5 text-[13px] font-semibold text-[#b91c1c] shadow-sm">
                        {entry.text}
                      </div>
                    </div>
                  );
                }

                const hasTable = (entry.text || "").includes("|---") || (entry.text || "").includes("| ---");
                return (
                  <div key={idx} className="msg-in flex items-start gap-3">
                    <div className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-white shadow-sm shadow-orange-400/30">
                      <Sparkles className="h-3.5 w-3.5" />
                    </div>
                    <div
                      className={`${
                        hasTable ? "w-full max-w-[92%]" : "max-w-[85%]"
                      } rounded-[22px] rounded-tl-md border border-black/[0.06] bg-white px-4 py-3 shadow-[0_4px_20px_rgba(22,24,29,0.05)]`}
                    >
                      <FormattedReply text={entry.text || ""} />
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="msg-in flex items-center gap-3">
                  <div className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-white shadow-sm">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white px-4 py-2 shadow-sm">
                    <div className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#fc8019] [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#fc8019] [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#fc8019]" />
                    </div>
                    <span className="text-[11px] font-semibold text-[#686b78]">Finding the best match…</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer Dock */}
        <div className="border-t border-black/[0.06] bg-white/95 px-4 pb-3.5 pt-2.5 backdrop-blur-md sm:px-5">
          {!isFresh && (
            <div className="no-scrollbar mb-2.5 flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-0.5">
              {FOLLOW_UP_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sending}
                  onClick={() => sendChat(chip)}
                  className="flex-none snap-start rounded-full border border-black/[0.08] bg-[#fafafa] px-3 py-1 text-[11px] font-semibold text-[#3d4152] transition hover:border-[#fc8019] hover:bg-[#fff6ed] hover:text-[#16181d] active:scale-95 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#fc8019]"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex items-center gap-2 rounded-full border border-black/[0.10] bg-[#fafafa] p-1.5 pl-4 transition focus-within:border-[#fc8019] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#fc8019]/15"
            onSubmit={(e) => {
              e.preventDefault();
              const t = input;
              setInput("");
              sendChat(t);
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
              }}
              placeholder="Ask Genie to find, add, order, or track food…"
              className="min-w-0 flex-1 bg-transparent py-2 text-[16px] font-medium text-[#16181d] placeholder:text-[#8c909c] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={startVoice}
              aria-label="Voice input"
              className="grid h-10 w-10 flex-none place-items-center rounded-full text-[#686b78] transition hover:bg-black/[0.05] hover:text-[#16181d] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019]"
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="grid h-10 w-10 flex-none place-items-center rounded-full bg-gradient-to-br from-[#fc8019] to-[#ff5e1a] text-white shadow-md shadow-orange-400/35 transition hover:brightness-105 active:scale-95 disabled:bg-[#e5e7ec] disabled:from-[#e5e7ec] disabled:to-[#e5e7ec] disabled:text-[#989ca8] disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019]"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </form>
        </div>
      </section>

      {/* Desktop Live Order Tray Sidebar */}
      <aside className="hidden min-h-0 flex-col gap-4 lg:flex">
        {/* Active Preferences Card */}
        <div className="rounded-[24px] border border-black/[0.07] bg-white p-4 shadow-[0_12px_32px_rgba(22,24,29,0.05)]">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">Your Filters</span>
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((o) => !o)}
              className="text-[11px] font-bold text-[#fc8019] transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fc8019]"
            >
              {filtersOpen ? "Close" : "Edit"}
            </button>
          </div>
          {filtersOpen ? (
            <div className="msg-in">{renderInlineFilterEditor()}</div>
          ) : (
            <div className="grid gap-2 text-xs">
              <div className="flex items-center gap-2 rounded-xl bg-[#fafafa] px-3 py-2">
                <MapPin className="h-3.5 w-3.5 flex-none text-[#fc8019]" />
                <span className="truncate font-bold text-[#16181d]">{profile?.city || "—"}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="inline-flex items-center rounded-full bg-[#fff3e8] px-2.5 py-1 text-[11px] font-bold text-[#d96206]">
                  {dietLabel(profile?.diet)}
                </span>
                {profile?.budget ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f1faf5] px-2.5 py-1 text-[11px] font-bold text-[#0f6c48]">
                    <Wallet className="h-3 w-3" /> ≤ ₹{profile.budget}
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-[#f4f5f7] px-2.5 py-1 text-[11px] font-semibold text-[#686b78]">
                    Any budget
                  </span>
                )}
                {(profile?.allergens || []).map((a) => (
                  <span
                    key={a}
                    className="inline-flex items-center rounded-full bg-[#fdeceb] px-2.5 py-1 text-[11px] font-bold capitalize text-[#c62828]"
                  >
                    No {a.replace("_", " ")}
                  </span>
                ))}
                {(profile?.avoid || []).map((a) => (
                  <span
                    key={`avoid-${a}`}
                    className="inline-flex items-center rounded-full bg-[#fff3f2] px-2.5 py-1 text-[11px] font-bold capitalize text-[#b91c1c] ring-1 ring-[#f5c2be]"
                  >
                    No {a}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Cart Card */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-black/[0.07] bg-white shadow-[0_12px_32px_rgba(22,24,29,0.05)]">
          <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-[#16181d]" />
              <span className="text-xs font-extrabold text-[#16181d]">Live Cart</span>
            </div>
            {cartCount > 0 && (
              <span className="rounded-full bg-[#fc8019] px-2 py-0.5 text-[10px] font-extrabold text-white">
                {cartCount}
              </span>
            )}
          </div>

          {cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-5 py-6 text-center">
              <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-[#fafafa] text-[#b0b4c0]">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <p className="text-xs font-bold text-[#16181d]">Your cart is empty</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#686b78]">
                Ask Genie to order any dish and it will appear right here.
              </p>
              <button
                type="button"
                disabled={sending}
                onClick={() => sendChat("Order something spicy under ₹300")}
                className="mt-4 rounded-full bg-[#fff3e8] px-3.5 py-1.5 text-[11px] font-bold text-[#fc8019] transition hover:bg-[#ffe8d4] active:scale-95"
              >
                Try a spicy pick →
              </button>
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex-1 overflow-y-auto px-4 py-3">
                <div className="grid gap-2.5">
                  {cart.items.map((item) => {
                    const busy = cartBusyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 rounded-2xl border border-black/[0.06] bg-[#fafafa] p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 font-bold leading-snug text-[#16181d]">{item.name}</div>
                          <span className="flex-none font-extrabold tabular-nums text-[#16181d]">
                            ₹{item.price * item.quantity}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-medium text-[#686b78]">₹{item.price} each</span>
                          <div className="flex items-center gap-1.5">
                            <div className="inline-flex items-center overflow-hidden rounded-full border border-[#1ba672]/40 bg-white shadow-sm">
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={`Decrease quantity of ${item.name}`}
                                onClick={() => updateCartQty(item.id, item.quantity - 1)}
                                className="grid h-6 w-6 place-items-center text-[#0f6c48] transition hover:bg-[#eefaf4] active:scale-90 disabled:opacity-40"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-[20px] text-center text-[11px] font-extrabold tabular-nums text-[#0f6c48]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                aria-label={`Increase quantity of ${item.name}`}
                                onClick={() => updateCartQty(item.id, item.quantity + 1)}
                                className="grid h-6 w-6 place-items-center text-[#0f6c48] transition hover:bg-[#eefaf4] active:scale-90 disabled:opacity-40"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Remove ${item.name}`}
                              onClick={() => updateCartQty(item.id, 0)}
                              className="grid h-6 w-6 place-items-center rounded-full text-[#8c909c] transition hover:bg-[#fdeceb] hover:text-[#c62828] active:scale-90 disabled:opacity-40"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="border-t border-black/[0.06] bg-[#fafafa] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#686b78]">Total</div>
                    <div className="text-lg font-extrabold tabular-nums text-[#16181d]">₹{cart.total}</div>
                  </div>
                  {cart.eta != null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f8f1] px-2.5 py-1 text-[10px] font-bold text-[#0f6c48]">
                      <Clock className="h-3 w-3" /> {cart.eta} min
                    </span>
                  )}
                </div>
                <Link
                  href="/cart"
                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#1ba672] py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-95 active:scale-[0.98]"
                >
                  Go to Checkout <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
