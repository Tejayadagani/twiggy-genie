"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, MapPin, ShoppingBag, Sparkles } from "lucide-react";
import { useApp } from "./AppProvider";
import type { UserProfile } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const { token, profile, cities, cart, apiCall, setProfileDirect, refreshAll, resetChat, showToast } = useApp();
  const [locOpen, setLocOpen] = useState(false);
  const [addrInput, setAddrInput] = useState("");
  const [savingLoc, setSavingLoc] = useState(false);
  const locWrapRef = useRef<HTMLDivElement | null>(null);
  const locBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  const count = cart.items.reduce((sum, i) => sum + i.quantity, 0);
  const initial = (profile?.name || profile?.city || "U").charAt(0).toUpperCase();

  useEffect(() => {
    setAddrInput(profile?.address || "");
  }, [profile?.address, locOpen]);

  useEffect(() => {
    if (!locOpen) return;
    function onDocClick(e: MouseEvent) {
      if (locWrapRef.current && !locWrapRef.current.contains(e.target as Node)) {
        setLocOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLocOpen(false);
        locBtnRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [locOpen]);

  async function selectCity(city: string) {
    if (!profile || savingLoc) return;
    if (city === profile.city) {
      setLocOpen(false);
      return;
    }
    setSavingLoc(true);
    const res = await apiCall<UserProfile>("profile", { city });
    setSavingLoc(false);
    if (res.status === 200 && res.data.city) {
      setProfileDirect(res.data);
      resetChat(`Switched to ${res.data.city}. Ask me anything for restaurants in ${res.data.city}!`);
      await refreshAll();
      showToast(`Location set to ${res.data.city}`);
      setLocOpen(false);
      locBtnRef.current?.focus();
    } else {
      showToast("Could not update location. Try again.");
    }
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || savingLoc) return;
    setSavingLoc(true);
    const res = await apiCall<UserProfile>("profile", { address: addrInput.trim() });
    setSavingLoc(false);
    if (res.status === 200 && res.data.city) {
      setProfileDirect(res.data);
      showToast(addrInput.trim() ? "Delivery address saved" : "Delivery address cleared");
      setLocOpen(false);
      locBtnRef.current?.focus();
    } else {
      showToast("Could not save address. Try again.");
    }
  }

  const navLink = (active: boolean) =>
    `relative px-1 py-2 text-[13px] font-semibold transition ${
      active ? "text-[#fc8019]" : "text-[#3d4152] hover:text-[#16181d]"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-6">
          <Link href="/" className="flex flex-none items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#fc8019] text-base font-extrabold text-white shadow-sm shadow-orange-500/30 sm:h-9 sm:w-9 sm:text-lg">
              T
            </span>
            <span className="hidden text-[17px] font-extrabold tracking-tight text-[#16181d] min-[400px]:inline sm:text-[19px]">
              twiggy<span className="text-[#fc8019]">.</span>
            </span>
          </Link>

          {profile && (
            <div ref={locWrapRef} className="relative min-w-0 border-l border-black/10 pl-2 sm:pl-5">
              <button
                ref={locBtnRef}
                type="button"
                aria-expanded={locOpen}
                aria-controls={panelId}
                onClick={() => setLocOpen((o) => !o)}
                className="group flex max-w-full items-center gap-1 rounded-xl px-1 py-1.5 text-left text-xs transition hover:bg-[#f6f7f9] sm:gap-1.5 sm:px-1.5"
              >
                <MapPin className="h-3.5 w-3.5 flex-none text-[#fc8019]" />
                <span className="max-w-[82px] truncate font-bold text-[#16181d] underline decoration-[#fc8019] decoration-2 underline-offset-4 sm:max-w-none">
                  {profile.city}
                </span>
                <span className="hidden max-w-[190px] truncate text-[#686b78] sm:inline">
                  {profile.address || "Set delivery address"}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 flex-none text-[#fc8019] transition-transform duration-150 ${
                    locOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {locOpen && (
                <div
                  id={panelId}
                  className="fixed left-4 right-4 top-[68px] z-50 rounded-2xl border border-black/[0.08] bg-white p-4 shadow-[0_20px_50px_rgba(22,24,29,0.16)] sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2 sm:w-[320px]"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">
                      Choose city
                    </span>
                    {count > 0 && (
                      <span className="text-[10px] font-semibold text-[#c62828]">
                        Changing city clears cart
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {cities.map((c) => {
                      const active = c === profile.city;
                      return (
                        <button
                          key={c}
                          type="button"
                          disabled={savingLoc}
                          aria-pressed={active}
                          onClick={() => selectCity(c)}
                          className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                            active
                              ? "border-[#fc8019] bg-[#fff3e8] text-[#16181d]"
                              : "border-black/[0.07] bg-white text-[#3d4152] hover:border-[#fc8019]/50 hover:bg-[#fffaf5]"
                          } disabled:opacity-60`}
                        >
                          <span className="truncate">{c}</span>
                          {active && <Check className="h-3.5 w-3.5 flex-none text-[#fc8019]" />}
                        </button>
                      );
                    })}
                  </div>

                  <form onSubmit={saveAddress} className="mt-3.5 border-t border-black/[0.06] pt-3">
                    <label
                      htmlFor={`${panelId}-addr`}
                      className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]"
                    >
                      Delivery address
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`${panelId}-addr`}
                        type="text"
                        value={addrInput}
                        onChange={(e) => setAddrInput(e.target.value)}
                        placeholder="Flat, street, landmark"
                        className="min-w-0 flex-1 rounded-xl border border-black/[0.10] bg-[#fafafa] px-3 py-2 text-xs font-medium text-[#16181d] placeholder:text-[#8c909c] focus:border-[#fc8019] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingLoc}
                        className="flex-none rounded-xl bg-[#16181d] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#2a2d36] disabled:opacity-60"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>

        {token ? (
          <nav aria-label="Primary navigation" className="flex flex-none items-center gap-2.5 sm:gap-5">
            <Link href="/" className={`hidden sm:inline-block ${navLink(pathname === "/" || pathname.startsWith("/restaurants"))}`}>
              Restaurants
            </Link>
            <Link href="/genie" className={`inline-flex items-center gap-1 ${navLink(pathname === "/genie")}`}>
              <Sparkles className="h-3.5 w-3.5 text-[#fc8019]" /> <span className="hidden min-[380px]:inline">Genie</span>
            </Link>
            <Link href="/orders" className={`hidden sm:inline-block ${navLink(pathname.startsWith("/orders"))}`}>
              Orders
            </Link>
            <Link
              href="/profile"
              aria-label="Profile"
              className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold transition ${
                pathname === "/profile"
                  ? "bg-[#fc8019] text-white"
                  : "bg-[#f2f3f5] text-[#16181d] hover:bg-[#e5e7ec]"
              }`}
            >
              {initial}
            </Link>
            <Link
              href="/cart"
              aria-label="Cart"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#16181d] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#2a2d36] sm:gap-2 sm:px-4"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cart</span>
              {count > 0 && (
                <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-[#fc8019] px-1 text-[10px] font-extrabold text-white">
                  {count}
                </span>
              )}
            </Link>
          </nav>
        ) : (
          <div className="flex items-center gap-3">
            <Link
              href="/auth"
              className="rounded-full bg-[#16181d] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#2a2d36]"
            >
              Sign in
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
