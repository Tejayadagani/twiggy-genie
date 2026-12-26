"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function AuthPage() {
  const router = useRouter();
  const { cities, apiCall, setTokenAndStart, showToast } = useApp();

  const [tab, setTab] = useState<"login" | "signup">("login");
  const [method, setMethod] = useState<"otp" | "password">("otp");
  const [step, setStep] = useState<"form" | "verify">("form");

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");

  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function switchTab(next: "login" | "signup") {
    setTab(next);
    setStep("form");
    setOtp("");
    setDemoOtp("");
    setErr("");
  }

  async function sendOtp() {
    setErr("");
    setBusy(true);
    const res = await apiCall<{ ok?: boolean; detail?: string; demo_otp?: string }>(
      "auth/otp/send",
      { identifier: identifier.trim(), mode: tab },
      "",
    );
    setBusy(false);
    if (!res.data.ok) {
      setErr(res.data.detail || "Could not send OTP.");
      return;
    }
    setDemoOtp(res.data.demo_otp || "");
    setStep("verify");
    setOtp("");
    setCooldown(30);
    showToast("OTP sent");
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const res = await apiCall<{ token?: string; detail?: string; name?: string }>(
      "auth/otp/verify",
      {
        identifier: identifier.trim(),
        otp: otp.trim(),
        mode: tab,
        name: name.trim(),
        city,
        address: address.trim(),
      },
      "",
    );
    setBusy(false);
    if (!res.data.token) {
      setErr(res.data.detail || "Verification failed.");
      return;
    }
    setTokenAndStart(res.data.token);
    showToast(tab === "signup" ? `Welcome${res.data.name ? `, ${res.data.name}` : ""}` : "Welcome back");
    router.push("/");
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const res = await apiCall<{ token?: string; detail?: string }>(
      `auth/${tab}`,
      { email: identifier.trim(), password, name: name.trim(), city, address: address.trim() },
      "",
    );
    setBusy(false);
    if (!res.data.token) {
      setErr(res.data.detail || "Authentication failed.");
      return;
    }
    setTokenAndStart(res.data.token);
    router.push("/");
  }

  return (
    <div className="mx-auto my-6 grid max-w-[960px] grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-[0_20px_60px_rgba(22,24,29,0.10)] ring-1 ring-black/[0.06] md:grid-cols-[1.05fr_1fr]">
      {/* Left Editorial Photography Panel */}
      <div className="relative hidden min-h-[560px] overflow-hidden md:block">
        <img src="/images/auth-hero.jpg" alt="Fresh Indian dining spread" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="absolute bottom-8 left-8 right-8 text-white">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold backdrop-blur-md">
            Fresh from top kitchens near you
          </div>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
            Delicious meals, delivered fast.
          </h2>
        </div>
      </div>

      {/* Right Clean Auth Form */}
      <div className="flex flex-col justify-center p-8 sm:p-10">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#16181d]">
          {tab === "login" ? "Sign in" : "Create account"}
        </h1>
        <p className="mt-1 text-sm text-[#686b78]">
          {tab === "login" ? "New to Twiggy? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchTab(tab === "login" ? "signup" : "login")}
            className="font-semibold text-[#fc8019] hover:underline"
          >
            {tab === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>

        {/* Subtle underline tabs */}
        <div className="mt-6 flex gap-6 border-b border-black/[0.08]">
          <button
            type="button"
            onClick={() => {
              setMethod("otp");
              setStep("form");
              setErr("");
            }}
            className={`-mb-px pb-2.5 text-xs font-bold uppercase tracking-wider transition ${
              method === "otp" ? "border-b-2 border-[#16181d] text-[#16181d]" : "text-[#686b78] hover:text-[#16181d]"
            }`}
          >
            OTP
          </button>
          <button
            type="button"
            onClick={() => {
              setMethod("password");
              setStep("form");
              setErr("");
            }}
            className={`-mb-px pb-2.5 text-xs font-bold uppercase tracking-wider transition ${
              method === "password" ? "border-b-2 border-[#16181d] text-[#16181d]" : "text-[#686b78] hover:text-[#16181d]"
            }`}
          >
            Password
          </button>
        </div>

        <div className="mt-6">
          {method === "otp" && step === "form" && (
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                sendOtp();
              }}
            >
              {tab === "signup" && (
                <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                  Full name
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Enter your name"
                    className="rounded-xl border border-[#d6d9e0] px-4 py-3 text-sm text-[#16181d] transition focus:border-[#16181d] focus:outline-none"
                  />
                </label>
              )}

              <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                Mobile number or email
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  placeholder="9876543210 or you@example.com"
                  className="rounded-xl border border-[#d6d9e0] px-4 py-3 text-sm text-[#16181d] transition focus:border-[#16181d] focus:outline-none"
                />
              </label>

              {tab === "signup" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                    City
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="rounded-xl border border-[#d6d9e0] bg-white px-3.5 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                    >
                      {cities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                    Address
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      autoComplete="street-address"
                      placeholder="Area, landmark"
                      className="rounded-xl border border-[#d6d9e0] px-3.5 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {err && <p role="alert" className="text-xs font-semibold text-[#d93025]">{err}</p>}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#fc8019] py-3.5 text-sm font-bold text-white shadow-sm shadow-orange-500/25 transition hover:bg-[#e86e0c] disabled:opacity-50"
              >
                {busy ? "Sending…" : "Continue with OTP"} <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {method === "otp" && step === "verify" && (
            <form className="grid gap-4" onSubmit={verifyOtp}>
              <p className="text-xs text-[#686b78]">
                Code sent to <span className="font-semibold text-[#16181d]">{identifier}</span>{" "}
                <button type="button" onClick={() => setStep("form")} className="ml-1 font-semibold text-[#fc8019] hover:underline">
                  Edit
                </button>
              </p>

              {demoOtp && (
                <div className="flex items-center justify-between rounded-xl bg-[#fff8ec] px-3.5 py-2.5 text-xs text-[#8a5a00] ring-1 ring-[#f3d9a4]">
                  <span>Dev preview code</span>
                  <span className="font-mono text-sm font-extrabold tracking-widest text-[#16181d]">{demoOtp}</span>
                </div>
              )}

              <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                6-digit OTP
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="rounded-xl border border-[#d6d9e0] px-4 py-3.5 text-center font-mono text-xl font-bold tracking-[0.5em] text-[#16181d] focus:border-[#16181d] focus:outline-none"
                />
              </label>

              {err && <p role="alert" className="text-xs font-semibold text-[#d93025]">{err}</p>}

              <button
                type="submit"
                disabled={busy || otp.length !== 6}
                className="w-full rounded-xl bg-[#16181d] py-3.5 text-sm font-bold text-white transition hover:bg-[#2a2d36] disabled:opacity-45"
              >
                {busy ? "Verifying…" : tab === "signup" ? "Verify & create account" : "Verify & sign in"}
              </button>

              <div className="text-center text-xs text-[#686b78]">
                {cooldown > 0 ? (
                  `Resend in ${cooldown}s`
                ) : (
                  <button type="button" onClick={sendOtp} className="font-semibold text-[#fc8019] hover:underline">
                    Resend code
                  </button>
                )}
              </div>
            </form>
          )}

          {method === "password" && (
            <form className="grid gap-4" onSubmit={submitPassword}>
              {tab === "signup" && (
                <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                  Full name
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Enter your name"
                    className="rounded-xl border border-[#d6d9e0] px-4 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                  />
                </label>
              )}
              <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                Email
                <input
                  type="email"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="username"
                  placeholder="you@example.com"
                  className="rounded-xl border border-[#d6d9e0] px-4 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                />
              </label>
              <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                Password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={tab === "signup" ? "new-password" : "current-password"}
                  placeholder="8+ characters"
                  className="rounded-xl border border-[#d6d9e0] px-4 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                />
              </label>
              {tab === "signup" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                    City
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="rounded-xl border border-[#d6d9e0] bg-white px-3.5 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                    >
                      {cities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-xs font-semibold text-[#3d4152]">
                    Address
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      autoComplete="street-address"
                      placeholder="Area, landmark"
                      className="rounded-xl border border-[#d6d9e0] px-3.5 py-3 text-sm text-[#16181d] focus:border-[#16181d] focus:outline-none"
                    />
                  </label>
                </div>
              )}
              {err && <p role="alert" className="text-xs font-semibold text-[#d93025]">{err}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-[#fc8019] py-3.5 text-sm font-bold text-white shadow-sm shadow-orange-500/25 transition hover:bg-[#e86e0c] disabled:opacity-50"
              >
                {busy ? "Please wait…" : tab === "signup" ? "Create account" : "Sign in"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
