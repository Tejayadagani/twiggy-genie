"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck, ShoppingBag } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function CartPage() {
  const router = useRouter();
  const { token, cart, setDishQty, apiCall, refreshAll, showToast } = useApp();
  const [preview, setPreview] = useState<{
    confirmation_id: string;
    total: number;
    eta: number | null;
    needsAgain: boolean;
    originallyLarge: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (!token) {
    return (
      <div className="rounded-2xl border border-[#e5e7ec] bg-white p-8 text-center">
        <p className="mb-3 text-sm text-[#686b78]">Sign in to view your cart.</p>
        <Link href="/auth" className="rounded-xl bg-[#fc8019] px-5 py-2.5 text-sm font-extrabold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const overBudget = Boolean(cart.budget && cart.total > cart.budget);
  const pct = cart.budget ? Math.min(100, Math.round((cart.total / cart.budget) * 100)) : 0;

  async function doPreview() {
    setErr("");
    setBusy(true);
    const res = await apiCall<{
      ok: boolean;
      message?: string;
      data?: { confirmation_id: string; total: number; eta: number | null; needs_second_confirmation: boolean };
    }>("preview_order", {});
    setBusy(false);
    if (!res.data.ok || !res.data.data) {
      setErr(res.data.message || "Could not preview order.");
      return;
    }
    setPreview({
      confirmation_id: res.data.data.confirmation_id,
      total: res.data.data.total,
      eta: res.data.data.eta,
      needsAgain: res.data.data.needs_second_confirmation,
      originallyLarge: res.data.data.needs_second_confirmation,
    });
  }

  async function doPlace() {
    if (!preview) return;
    if (preview.needsAgain) {
      setPreview({ ...preview, needsAgain: false });
      return;
    }
    setErr("");
    setBusy(true);
    const res = await apiCall<{ ok: boolean; message?: string; data?: { order_id: string } }>("place_order", {
      confirmation_id: preview.confirmation_id,
      confirm_large_order: preview.originallyLarge,
    });
    setBusy(false);
    if (!res.data.ok || !res.data.data) {
      setErr(res.data.message || "Could not place order.");
      setPreview(null);
      return;
    }
    const oid = res.data.data.order_id;
    setPreview(null);
    showToast(`Order placed! #${oid}`);
    await refreshAll();
    router.push(`/orders/${oid}`);
  }

  return (
    <div className="mx-auto max-w-2xl grid gap-4">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold">
        <ShoppingBag className="h-6 w-6 text-[#fc8019]" /> Your Cart &amp; Checkout
      </h1>

      {cart.items.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e7ec] bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-[#686b78]">Your cart is empty.</p>
          <div className="mt-4 flex justify-center gap-2.5">
            <Link href="/" className="rounded-xl bg-[#fc8019] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#e06b0a]">
              Browse Restaurants
            </Link>
            <Link href="/genie" className="rounded-xl border border-[#e5e7ec] bg-[#f5f6f8] px-5 py-2.5 text-xs font-extrabold text-[#3d4152]">
              Ask Genie AI
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 rounded-2xl border border-[#e5e7ec] bg-white p-5 shadow-sm">
          <div>
            {cart.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 border-b border-[#f0f1f4] py-3 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold">{item.name}</div>
                  <div className="text-xs text-[#686b78]">
                    ₹{item.price} × {item.quantity} = ₹{item.price * item.quantity}
                  </div>
                </div>
                <div className="inline-flex items-center overflow-hidden rounded-lg border-[1.5px] border-[#1ba672] bg-white">
                  <button
                    type="button"
                    onClick={() => {
                      setPreview(null);
                      setDishQty(item.id, item.quantity - 1);
                    }}
                    className="px-3 py-1 text-base font-extrabold text-[#1ba672] hover:bg-[#e8f8f1]"
                  >
                    −
                  </button>
                  <span className="min-w-[26px] text-center text-xs font-extrabold text-[#1ba672]">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreview(null);
                      setDishQty(item.id, item.quantity + 1);
                    }}
                    className="px-3 py-1 text-base font-extrabold text-[#1ba672] hover:bg-[#e8f8f1]"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#fafbfc] p-4 border border-[#e5e7ec]">
            <div className="flex items-center justify-between text-base font-extrabold">
              <span>To Pay</span>
              <span>₹{cart.total}</span>
            </div>
            <p className="mt-1 text-xs text-[#686b78]">Estimated delivery: ~{cart.eta != null ? `${cart.eta} min` : "n/a"}</p>
            {cart.budget && (
              <div className="mt-3">
                <div className={`text-xs font-bold ${overBudget ? "text-[#d93025]" : "text-[#1ba672]"}`}>
                  ₹{cart.total} of ₹{cart.budget} budget ({pct}%)
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e5e7ec]">
                  <div className={`h-full rounded-full ${overBudget ? "bg-[#d93025]" : "bg-[#1ba672]"}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#e8f8f1] px-3.5 py-2.5 text-xs font-semibold text-[#0f6c48]">
            <ShieldCheck className="h-4 w-4 flex-none" />
            All items are re-validated against your diet, allergies, open hours, and budget at checkout.
          </div>

          {err && <p role="alert" className="text-xs font-bold text-[#d93025]">{err}</p>}

          {!preview ? (
            <button
              type="button"
              disabled={busy}
              onClick={doPreview}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#fc8019] py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#e06b0a] disabled:opacity-50"
            >
              Preview Order &amp; Continue <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="grid gap-2 rounded-xl border-[1.5px] border-[#f7b971] bg-[#fffaf0] p-4">
              <div className="text-sm font-extrabold">Confirm your order of ₹{preview.total}</div>
              <p className="text-xs text-[#686b78]">
                Single-use secure confirmation ID generated (expires in 5 minutes).
                {preview.originallyLarge ? " Orders over ₹2,000 require a second confirmation click." : ""}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={doPlace}
                className="w-full rounded-xl bg-[#1ba672] py-3 text-sm font-extrabold text-white shadow-sm hover:brightness-95 disabled:opacity-50"
              >
                {preview.needsAgain ? "Over ₹2,000 — Click Again to Confirm" : `Confirm & Place Order • ₹${preview.total}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
