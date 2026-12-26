"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Flame, Search, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PrefsBar } from "@/components/PrefsBar";
import { cuisineImage } from "@/lib/images";
import type { Restaurant } from "@/lib/types";

const CUISINE_LIST = [
  "Biryani",
  "South Indian",
  "North Indian",
  "Chinese",
  "Street Food",
  "Healthy",
  "Desserts",
  "Seafood",
];

export default function HomePage() {
  const router = useRouter();
  const { ready, token, profile, cuisines, apiCall } = useApp();
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [minSpice, setMinSpice] = useState("0");
  const [vegOnly, setVegOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  const displayCuisines = cuisines.length ? cuisines : CUISINE_LIST;

  const fetchRestaurants = useCallback(
    async (overrideCuisine?: string) => {
      if (!token) return;
      setLoading(true);
      const c = overrideCuisine !== undefined ? overrideCuisine : cuisine;
      const res = await apiCall<{ ok: boolean; message?: string; data?: { restaurants: Restaurant[] } }>(
        "restaurants",
        {
          query: query.trim() || null,
          cuisine: c || null,
          max_price: maxPrice ? Number(maxPrice) : null,
          max_eta: maxEta ? Number(maxEta) : null,
          min_spice: Number(minSpice) || 0,
          veg: vegOnly ? true : null,
          include_closed: true,
        },
      );
      setLoading(false);
      if (!res.data.ok) {
        setRestaurants([]);
        setMsg(res.data.message || "Could not load restaurants.");
        return;
      }
      const list = res.data.data?.restaurants || [];
      setRestaurants(list);
      setMsg(list.length ? "" : "No open restaurants match your filters.");
    },
    [token, apiCall, query, cuisine, maxPrice, maxEta, minSpice, vegOnly],
  );

  useEffect(() => {
    if (token) fetchRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, profile?.city]);

  if (!ready) return <p className="py-16 text-center text-sm text-[#686b78]">Loading…</p>;

  // Clean editorial logged-out landing page
  if (!token) {
    return (
      <div className="grid gap-10 pb-10">
        <section className="relative overflow-hidden rounded-3xl shadow-[0_24px_60px_rgba(22,24,29,0.14)]">
          <img src="/images/auth-hero.jpg" alt="Indian dining spread" className="h-[440px] w-full object-cover sm:h-[480px]" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center px-8 sm:px-14">
            <h1 className="max-w-lg text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl">
              Great food, delivered to your door.
            </h1>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/auth"
                className="inline-flex items-center gap-2 rounded-full bg-[#fc8019] px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/30 transition hover:bg-[#e86e0c]"
              >
                Order now <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section className="min-w-0">
          <h2 className="mb-5 text-xl font-extrabold tracking-tight text-[#16181d]">Explore cuisines</h2>
          <div className="no-scrollbar flex w-full max-w-full snap-x snap-mandatory gap-5 overflow-x-auto touch-pan-x pb-2">
            {CUISINE_LIST.map((c) => (
              <Link key={c} href="/auth" className="group flex flex-none flex-col items-center gap-2.5">
                <div className="h-28 w-28 overflow-hidden rounded-full shadow-md ring-1 ring-black/[0.06] transition duration-300 group-hover:scale-105">
                  <img src={cuisineImage(c)} alt={c} className="h-full w-full object-cover" />
                </div>
                <span className="text-xs font-bold text-[#3d4152] group-hover:text-[#fc8019]">{c}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="grid gap-8 pb-12">
      {/* Clean Search Row */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <form
          className="flex min-w-[260px] flex-1 items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-1.5 shadow-sm focus-within:border-[#fc8019]"
          onSubmit={(e) => {
            e.preventDefault();
            fetchRestaurants();
          }}
        >
          <Search className="h-4 w-4 flex-none text-[#686b78]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for restaurants and food"
            className="w-full bg-transparent py-1.5 text-sm font-medium text-[#16181d] placeholder:text-[#8c909c] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-[#fc8019] px-5 py-1.5 text-xs font-bold text-white transition hover:bg-[#e86e0c]"
          >
            Search
          </button>
        </form>
        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
            showFilters
              ? "border-[#16181d] bg-[#16181d] text-white"
              : "border-black/[0.08] bg-white text-[#16181d] shadow-sm hover:border-black/20"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" /> Preferences
        </button>
        <button
          type="button"
          onClick={() => router.push("/genie")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#16181d] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#2a2d36]"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#fc8019]" /> Ask Genie
        </button>
      </div>

      {/* Expandable Diet / Budget / Allergy Toggle Panel */}
      {showFilters && (
        <div className="grid gap-3">
          <PrefsBar onApplied={() => fetchRestaurants()} />
          <div className="grid grid-cols-2 items-center gap-2 rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-sm sm:grid-cols-5">
            <input
              type="number"
              min={1}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹"
              className="rounded-xl border border-[#d6d9e0] px-3 py-2 text-xs font-medium focus:border-[#16181d] focus:outline-none"
            />
            <input
              type="number"
              min={1}
              value={maxEta}
              onChange={(e) => setMaxEta(e.target.value)}
              placeholder="Max mins"
              className="rounded-xl border border-[#d6d9e0] px-3 py-2 text-xs font-medium focus:border-[#16181d] focus:outline-none"
            />
            <select
              value={minSpice}
              onChange={(e) => setMinSpice(e.target.value)}
              className="rounded-xl border border-[#d6d9e0] bg-white px-3 py-2 text-xs font-medium focus:border-[#16181d] focus:outline-none"
            >
              <option value="0">Any spice</option>
              <option value="1">Spice 1+</option>
              <option value="2">Spice 2+</option>
              <option value="3">Spice 3+</option>
              <option value="4">Spice 4+</option>
              <option value="5">Spice 5</option>
            </select>
            <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[#d6d9e0] px-3 py-2 text-xs font-bold text-[#3d4152] has-[:checked]:border-[#1ba672] has-[:checked]:bg-[#e8f8f1] has-[:checked]:text-[#0f6c48]">
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="sr-only" />
              Pure Veg
            </label>
            <button
              type="button"
              onClick={() => fetchRestaurants()}
              className="rounded-xl bg-[#16181d] px-3 py-2 text-xs font-bold text-white hover:bg-[#2a2d36]"
            >
              Apply
            </button>
          </div>
        </div>
      )}

      {/* Swiggy-style Circular Cuisine Carousel */}
      <section className="min-w-0">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight text-[#16181d]">What’s on your mind?</h2>
          {cuisine && (
            <button
              type="button"
              onClick={() => {
                setCuisine("");
                fetchRestaurants("");
              }}
              className="text-xs font-bold text-[#fc8019] hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="no-scrollbar flex w-full max-w-full snap-x snap-mandatory gap-4 overflow-x-auto touch-pan-x pb-2 sm:gap-6">
          {displayCuisines.map((c) => {
            const active = cuisine === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  const next = active ? "" : c;
                  setCuisine(next);
                  fetchRestaurants(next);
                }}
                className="group flex flex-none flex-col items-center gap-2"
              >
                <div
                  className={`h-24 w-24 overflow-hidden rounded-full transition duration-300 group-hover:scale-105 ${
                    active ? "ring-[3px] ring-[#fc8019] ring-offset-2" : "shadow-sm ring-1 ring-black/[0.06]"
                  }`}
                >
                  <img src={cuisineImage(c)} alt={c} className="h-full w-full object-cover" />
                </div>
                <span className={`text-xs font-bold ${active ? "text-[#fc8019]" : "text-[#3d4152]"}`}>{c}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Swiggy-style 3-Column Restaurant Photo Cards */}
      <section>
        <h2 className="mb-5 text-xl font-extrabold tracking-tight text-[#16181d]">
          {cuisine ? `${cuisine} restaurants` : "All restaurants"}
          {!loading && restaurants.length > 0 && (
            <span className="ml-2 text-sm font-semibold text-[#686b78]">({restaurants.length})</span>
          )}
        </h2>
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="animate-pulse">
                <div className="aspect-[16/10] rounded-2xl bg-[#eceef1]" />
                <div className="mt-3 h-4 w-2/3 rounded bg-[#eceef1]" />
                <div className="mt-2 h-3 w-1/2 rounded bg-[#eceef1]" />
              </div>
            ))}
          </div>
        ) : msg ? (
          <div className="rounded-2xl border border-black/[0.06] bg-white p-12 text-center text-sm text-[#686b78]">
            {msg}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((r) => {
              const openNow = r.is_open !== false;
              const minEta = r.min_eta ?? r.dishes.reduce<number | null>(
                (acc, d) => (d.eta != null && (acc === null || d.eta < acc) ? d.eta : acc),
                null,
              );
              const startPrice = r.start_price ?? r.dishes.reduce<number | null>(
                (acc, d) => (acc === null || d.price < acc ? d.price : acc),
                null,
              );
              const priceBand = r.price_band ? "₹".repeat(Math.min(3, Math.max(1, r.price_band))) : null;
              return (
                <Link
                  key={r.id}
                  href={`/restaurants/${r.id}`}
                  className={`group flex min-w-0 w-full items-center gap-3.5 rounded-2xl border border-black/[0.06] bg-white p-2.5 shadow-[0_2px_10px_rgba(22,24,29,0.04)] transition hover:shadow-md sm:block sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:hover:shadow-none ${openNow ? "" : "opacity-65 grayscale-[45%]"}`}
                >
                  <div className="relative h-28 w-28 flex-none overflow-hidden rounded-xl bg-[#f0f1f4] shadow-sm ring-1 ring-black/[0.05] sm:h-48 sm:w-full sm:rounded-2xl">
                    <img
                      src={cuisineImage(r.cuisine)}
                      alt={r.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent sm:h-20" />
                    <span
                      className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide shadow sm:right-3 sm:top-3 sm:px-2.5 sm:text-[10px] ${
                        openNow ? "bg-[#1ba672] text-white" : "bg-[#16181d]/85 text-white"
                      }`}
                    >
                      {openNow ? "Open" : "Closed"}
                    </span>
                    {openNow && startPrice != null && (
                      <div className="absolute bottom-1.5 left-2 text-[11px] font-extrabold tracking-tight text-white sm:bottom-3 sm:left-3.5 sm:text-[15px]">
                        AT ₹{startPrice}
                      </div>
                    )}
                    {!openNow && (
                      <div className="absolute bottom-1.5 left-2 text-[10px] font-bold text-white/95 sm:bottom-3 sm:left-3.5 sm:text-[13px]">
                        Opens {r.open_hours}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 sm:mt-3 sm:px-0.5">
                    <h3 className="truncate text-[17px] font-bold tracking-tight text-[#16181d] group-hover:text-[#fc8019]">
                      {r.name}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#16181d]">
                      <span className="inline-grid h-[18px] w-[18px] place-items-center rounded-full bg-[#1ba672]">
                        <Star className="h-2.5 w-2.5 fill-white text-white" />
                      </span>
                      <span>{r.rating}</span>
                      {minEta != null && (
                        <>
                          <span className="text-[#8c909c]">•</span>
                          <span>{minEta} mins</span>
                        </>
                      )}
                      {priceBand && (
                        <>
                          <span className="text-[#8c909c]">•</span>
                          <span className="text-[#686b78]">{priceBand}</span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[13px] text-[#686b78]">
                      {r.cuisine} • {r.open_hours}
                      {openNow && r.dish_count != null ? ` • ${r.dish_count} dishes` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.has_jain && (
                        <span className="rounded-full bg-[#e8f8f1] px-2 py-0.5 text-[10px] font-bold text-[#0f6c48]">
                          Jain
                        </span>
                      )}
                      {r.has_veg && (
                        <span className="rounded-full bg-[#e8f8f1] px-2 py-0.5 text-[10px] font-bold text-[#0f6c48]">
                          Veg
                        </span>
                      )}
                      {r.has_nonveg && (
                        <span className="rounded-full bg-[#fdeceb] px-2 py-0.5 text-[10px] font-bold text-[#c62828]">
                          Non-veg
                        </span>
                      )}
                      {r.max_spice != null && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fff3e8] px-2 py-0.5 text-[10px] font-bold text-[#b54e00]">
                          <Flame className="h-2.5 w-2.5" /> Spice up to {r.max_spice}/5
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
