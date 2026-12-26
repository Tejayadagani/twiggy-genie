"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LogOut, MapPin, Package, ShieldCheck, User, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AllergyChips, RadioChips } from "@/components/ToggleChips";
import { ALLERGENS, BUDGETS, DIETS, QUICK_AVOID, formatOrderTime, resolveAllergenAlias, type UserProfile } from "@/lib/types";

export default function ProfilePage() {
  const { token, profile, orders, cities, apiCall, setProfileDirect, refreshAll, resetChat, logout, showToast } = useApp();
  const [section, setSection] = useState<"details" | "preferences" | "orders">("details");

  // Personal details
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");

  // Food preferences
  const [diet, setDiet] = useState("nonveg");
  const [budget, setBudget] = useState("");
  const [customBudget, setCustomBudget] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [avoid, setAvoid] = useState<string[]>([]);
  const [avoidInput, setAvoidInput] = useState("");

  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || "");
    setPhone(profile.phone || "");
    setEmail(profile.email || "");
    setCity(profile.city);
    setAddress(profile.address || "");
    setDiet(profile.diet);
    const bStr = profile.budget ? String(Math.round(profile.budget)) : "";
    setBudget(BUDGETS.some((b) => b.v === bStr) ? bStr : "");
    setCustomBudget(bStr);
    setAllergens([...(profile.allergens || [])]);
    setAvoid([...(profile.avoid || [])]);
  }, [profile]);

  function addCustomAvoid() {
    const clean = avoidInput.trim().toLowerCase();
    if (!clean) return;
    const mapped = resolveAllergenAlias(clean);
    if (mapped) {
      setAllergens((prev) => Array.from(new Set([...prev, ...mapped])));
      showToast(`Blocked ${mapped.map((m) => m.replace("_", " ")).join(" & ")} (matched "${clean}")`);
    } else {
      setAvoid((prev) => (prev.includes(clean) || prev.length >= 20 ? prev : [...prev, clean]));
    }
    setAvoidInput("");
  }

  if (!token) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-2xl border border-black/[0.06] bg-white p-8 text-center shadow-sm">
        <p className="mb-4 text-sm text-[#686b78]">Sign in to view your account.</p>
        <Link href="/auth" className="rounded-full bg-[#fc8019] px-6 py-2.5 text-sm font-bold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const displayName = (profile?.name || "").trim() || "Twiggy User";
  const initial = displayName.charAt(0).toUpperCase();
  const contactLine = [profile?.phone, profile?.email].filter(Boolean).join("  •  ") || profile?.login_id || "";

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const res = await apiCall<UserProfile & { detail?: string }>("profile", {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      city,
      address: address.trim(),
    });
    setBusy(false);
    if (res.status !== 200) {
      setErr(res.data.detail || "Could not update personal details.");
      return;
    }
    const cityChanged = profile?.city && res.data.city !== profile.city;
    setProfileDirect(res.data);
    if (cityChanged) resetChat(`Switched to ${res.data.city}. Ask me anything for restaurants in ${res.data.city}!`);
    await refreshAll();
    showToast("Personal details saved");
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const bVal = customBudget.trim() ? Number(customBudget) : budget ? Number(budget) : null;
    const res = await apiCall<UserProfile & { detail?: string }>("profile", {
      diet,
      allergens,
      avoid,
      budget: bVal,
    });
    setBusy(false);
    if (res.status !== 200) {
      setErr(res.data.detail || "Could not update preferences.");
      return;
    }
    setProfileDirect(res.data);
    await refreshAll();
    showToast("Food preferences updated");
  }

  const navItem = (id: "details" | "preferences" | "orders", label: string, Icon: typeof User) => (
    <button
      type="button"
      onClick={() => {
        setSection(id);
        setErr("");
      }}
      className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold transition ${
        section === id
          ? "bg-white text-[#16181d] shadow-sm ring-1 ring-black/[0.06]"
          : "text-[#686b78] hover:bg-white/60 hover:text-[#16181d]"
      }`}
    >
      <Icon className={`h-4 w-4 ${section === id ? "text-[#fc8019]" : "text-[#686b78]"}`} />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="mx-auto grid max-w-[1040px] gap-6 pb-16">
      {/* Swiggy-style Dark Account Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#282c3f] px-7 py-6 text-white shadow-md">
        <div className="flex items-center gap-4">
          <div className="grid h-16 w-16 flex-none place-items-center rounded-full bg-[#fc8019] text-2xl font-extrabold text-white shadow-lg shadow-orange-500/30">
            {initial}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{displayName}</h1>
            <p className="mt-0.5 text-sm text-white/80">{contactLine || "Add your mobile or email"}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-white/70">
              <MapPin className="h-3.5 w-3.5 text-[#fc8019]" />
              {profile?.city}
              {profile?.address ? ` • ${profile.address}` : ""}
              <span>•</span>
              <span>{orders.length} order{orders.length === 1 ? "" : "s"}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <LogOut className="h-3.5 w-3.5" /> Log out
        </button>
      </div>

      {/* Swiggy-style Sidebar + Main Panel */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_1fr]">
        <aside className="flex flex-row gap-2 overflow-x-auto md:flex-col">
          {navItem("details", "Personal Details", User)}
          {navItem("preferences", "Food Preferences", ShieldCheck)}
          {navItem("orders", "Past Orders", Package)}
        </aside>

        <section className="rounded-3xl border border-black/[0.06] bg-white p-6 shadow-sm sm:p-7">
          {section === "details" && (
            <form onSubmit={saveDetails} className="grid gap-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#16181d]">Personal Details</h2>
                <p className="mt-0.5 text-xs text-[#686b78]">Keep your contact info and delivery address up to date.</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-bold text-[#3d4152]">
                  Full name
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="rounded-xl border border-[#d6d9e0] px-3.5 py-2.5 text-sm font-medium text-[#16181d] focus:border-[#16181d] focus:outline-none"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold text-[#3d4152]">
                  Mobile number
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="rounded-xl border border-[#d6d9e0] px-3.5 py-2.5 text-sm font-medium text-[#16181d] focus:border-[#16181d] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-bold text-[#3d4152]">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rounded-xl border border-[#d6d9e0] px-3.5 py-2.5 text-sm font-medium text-[#16181d] focus:border-[#16181d] focus:outline-none"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-bold text-[#3d4152]">
                  City
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="rounded-xl border border-[#d6d9e0] bg-white px-3.5 py-2.5 text-sm font-medium text-[#16181d] focus:border-[#16181d] focus:outline-none"
                  >
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="grid gap-1.5 text-xs font-bold text-[#3d4152]">
                Delivery address
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Flat / house no., street, landmark"
                  className="rounded-xl border border-[#d6d9e0] px-3.5 py-2.5 text-sm font-medium text-[#16181d] focus:border-[#16181d] focus:outline-none"
                />
              </label>

              {err && <p role="alert" className="text-xs font-bold text-[#d93025]">{err}</p>}

              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#fc8019] px-7 py-3 text-sm font-bold text-white shadow-sm shadow-orange-500/25 transition hover:bg-[#e86e0c] disabled:opacity-50"
                >
                  {busy ? "Saving…" : "Save Details"}
                </button>
              </div>
            </form>
          )}

          {section === "preferences" && (
            <form onSubmit={savePreferences} className="grid gap-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#16181d]">Food Preferences</h2>
                <p className="mt-0.5 text-xs text-[#686b78]">Changing diet, budget, or allergies clears any active cart for safety.</p>
              </div>

              <RadioChips legend="Diet" name="prof_diet" options={DIETS} value={diet} onChange={setDiet} />
              <RadioChips
                legend="Budget"
                name="prof_budget"
                options={BUDGETS}
                value={budget}
                onChange={(v) => {
                  setBudget(v);
                  setCustomBudget(v);
                }}
              />
              <label className="grid max-w-xs gap-1.5 text-xs font-bold text-[#3d4152]">
                Custom budget (₹)
                <input
                  type="number"
                  min={1}
                  value={customBudget}
                  onChange={(e) => {
                    setCustomBudget(e.target.value);
                    setBudget(BUDGETS.some((b) => b.v === e.target.value) ? e.target.value : "");
                  }}
                  placeholder="Optional"
                  className="rounded-xl border border-[#d6d9e0] px-3.5 py-2.5 text-sm font-medium focus:border-[#16181d] focus:outline-none"
                />
              </label>
              <AllergyChips legend="Allergies to block" name="prof_allergen" options={ALLERGENS} values={allergens} onChange={setAllergens} />

              <AllergyChips legend="Avoid items" name="prof_quick_avoid" options={QUICK_AVOID} values={avoid} onChange={setAvoid} />

              <div className="grid max-w-md gap-2">
                <label htmlFor="prof-avoid-input" className="text-xs font-bold text-[#3d4152]">
                  Other dish or ingredient to avoid
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="prof-avoid-input"
                    type="text"
                    value={avoidInput}
                    onChange={(e) => setAvoidInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomAvoid();
                      }
                    }}
                    placeholder="e.g. biryani, dosa, paratha"
                    className="min-w-0 flex-1 rounded-xl border border-[#d6d9e0] px-3.5 py-2 text-sm font-medium focus:border-[#16181d] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomAvoid}
                    className="flex-none rounded-xl bg-[#16181d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#2a2d36]"
                  >
                    Add
                  </button>
                </div>
                {avoid.filter((x) => !QUICK_AVOID.some((q) => q.v === x)).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {avoid
                      .filter((x) => !QUICK_AVOID.some((q) => q.v === x))
                      .map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1 rounded-full border border-[#f5c2be] bg-[#fff3f2] px-3 py-1 text-xs font-bold capitalize text-[#b91c1c]"
                      >
                        No {item}
                        <button
                          type="button"
                          aria-label={`Remove ${item}`}
                          onClick={() => setAvoid((prev) => prev.filter((x) => x !== item))}
                          className="rounded-full p-0.5 hover:bg-[#fde2e0]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {err && <p role="alert" className="text-xs font-bold text-[#d93025]">{err}</p>}

              <div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#fc8019] px-7 py-3 text-sm font-bold text-white shadow-sm shadow-orange-500/25 transition hover:bg-[#e86e0c] disabled:opacity-50"
                >
                  {busy ? "Saving…" : "Save Preferences"}
                </button>
              </div>
            </form>
          )}

          {section === "orders" && (
            <div className="grid gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-[#16181d]">Past Orders</h2>
                <Link href="/orders" className="text-xs font-bold text-[#fc8019] hover:underline">
                  View all →
                </Link>
              </div>
              {orders.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#686b78]">No orders placed yet.</p>
              ) : (
                <div className="grid gap-2.5">
                  {orders.slice(0, 5).map((o) => (
                    <Link
                      key={o.order_id}
                      href={`/orders/${o.order_id}`}
                      className="flex items-center justify-between rounded-2xl border border-black/[0.06] bg-[#fafafa] px-4 py-3 transition hover:border-[#fc8019]"
                    >
                      <div>
                        <div className="text-sm font-bold text-[#16181d]">{o.restaurant}</div>
                        <div className="text-xs text-[#686b78]">
                          ₹{o.total} • {o.status.replaceAll("_", " ")} • #{o.order_id}
                          {o.created ? ` • ${formatOrderTime(o.created)} IST` : ""}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-[#686b78]" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
