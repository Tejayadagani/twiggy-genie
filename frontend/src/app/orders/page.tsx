"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, Package } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ORDER_STEPS, formatOrderTime } from "@/lib/types";

export default function OrdersPage() {
  const { token, orders, refreshOrdersOnly, apiCall, showToast } = useApp();

  useEffect(() => {
    if (token) refreshOrdersOnly();
  }, [token, refreshOrdersOnly]);

  if (!token) {
    return (
      <div className="rounded-2xl border border-[#e5e7ec] bg-white p-8 text-center">
        <p className="mb-3 text-sm text-[#686b78]">Sign in to view your orders.</p>
        <Link href="/auth" className="rounded-xl bg-[#fc8019] px-5 py-2.5 text-sm font-extrabold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <h1 className="flex items-center gap-2 text-2xl font-extrabold">
        <Package className="h-6 w-6 text-[#fc8019]" /> Order History
      </h1>
      {orders.length === 0 ? (
        <div className="rounded-2xl border border-[#e5e7ec] bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-[#686b78]">You haven’t placed any orders yet.</p>
          <Link href="/" className="mt-4 inline-block rounded-xl bg-[#fc8019] px-5 py-2.5 text-xs font-extrabold text-white">
            Explore Restaurants
          </Link>
        </div>
      ) : (
        <div className="grid gap-3">
          {orders.map((o) => {
            const idx = ORDER_STEPS.indexOf(o.status);
            return (
              <div key={o.order_id} className="rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link href={`/orders/${o.order_id}`} className="text-base font-extrabold hover:text-[#fc8019]">
                      {o.restaurant}
                    </Link>
                    <p className="text-xs text-[#686b78]">
                      ₹{o.total} • #{o.order_id} • {o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                    </p>
                    {o.created && (
                      <p className="mt-0.5 text-[11px] font-medium text-[#8c909c]">
                        Ordered on {formatOrderTime(o.created)} IST
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {["PLACED", "ACCEPTED"].includes(o.status) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await apiCall<{ ok: boolean; message?: string }>("cancel_order", { order_id: o.order_id });
                          if (!r.data.ok) showToast(r.data.message || "Cannot cancel");
                          else showToast("Order cancelled");
                          refreshOrdersOnly();
                        }}
                        className="rounded-lg border border-[#f2b8b3] bg-white px-3 py-1.5 text-xs font-bold text-[#d93025]"
                      >
                        Cancel
                      </button>
                    )}
                    <Link
                      href={`/orders/${o.order_id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#fc8019] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#e06b0a]"
                    >
                      Track <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
                {o.status === "CANCELLED" ? (
                  <span className="mt-2 inline-block rounded-full bg-[#fdeceb] px-2.5 py-0.5 text-[11px] font-bold text-[#d93025]">
                    CANCELLED
                  </span>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {ORDER_STEPS.map((st, i) => (
                      <span
                        key={st}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          i < idx ? "bg-[#e8f8f1] text-[#0f6c48]" : i === idx ? "bg-[#fc8019] text-white" : "bg-[#eaedf2] text-[#686b78]"
                        }`}
                      >
                        {st.replaceAll("_", " ")}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
