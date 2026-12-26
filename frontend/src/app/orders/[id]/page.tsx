"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import DeliveryMap from "@/components/DeliveryMap";
import { ORDER_STEPS, formatOrderTime } from "@/lib/types";

export default function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const { token, orders, refreshOrdersOnly, apiCall, showToast } = useApp();

  useEffect(() => {
    if (!token) return;
    refreshOrdersOnly();
    const timer = setInterval(refreshOrdersOnly, 5000);
    return () => clearInterval(timer);
  }, [token, refreshOrdersOnly]);

  if (!token) {
    return (
      <div className="rounded-2xl border border-[#e5e7ec] bg-white p-8 text-center">
        <p className="mb-3 text-sm text-[#686b78]">Sign in to track your order.</p>
        <Link href="/auth" className="rounded-xl bg-[#fc8019] px-5 py-2.5 text-sm font-extrabold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const order = orders.find((o) => o.order_id === id);

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#e5e7ec] bg-white p-8 text-center shadow-sm">
        <p className="text-sm text-[#686b78]">Order #{id} not found or still loading…</p>
        <Link href="/orders" className="mt-4 inline-block text-xs font-extrabold text-[#fc8019]">
          ← Back to Orders
        </Link>
      </div>
    );
  }

  const idx = ORDER_STEPS.indexOf(order.status);

  return (
    <div className="mx-auto max-w-3xl grid gap-4">
      <Link href="/orders" className="inline-flex w-fit items-center gap-1.5 text-xs font-extrabold text-[#3d4152] hover:text-[#fc8019]">
        <ArrowLeft className="h-4 w-4" /> Back to Orders
      </Link>

      <div className="grid gap-4 rounded-2xl border border-[#e5e7ec] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-extrabold">
              <MapPin className="h-5 w-5 text-[#fc8019]" /> {order.restaurant}
            </h1>
            <p className="text-xs text-[#686b78]">
              Order #{order.order_id} • Total ₹{order.total} • ETA ~{order.eta != null ? `${order.eta} min` : "n/a"}
            </p>
            {order.created && (
              <p className="mt-0.5 text-[11px] font-semibold text-[#8c909c]">
                Ordered on {formatOrderTime(order.created)} IST
              </p>
            )}
          </div>
          {["PLACED", "ACCEPTED"].includes(order.status) && (
            <button
              type="button"
              onClick={async () => {
                const r = await apiCall<{ ok: boolean; message?: string }>("cancel_order", { order_id: order.order_id });
                if (!r.data.ok) showToast(r.data.message || "Could not cancel");
                else showToast("Order cancelled");
                refreshOrdersOnly();
              }}
              className="rounded-xl border border-[#f2b8b3] bg-white px-4 py-2 text-xs font-extrabold text-[#d93025]"
            >
              Cancel Order
            </button>
          )}
        </div>

        {order.status === "CANCELLED" ? (
          <div className="rounded-xl bg-[#fdeceb] px-4 py-3 text-sm font-extrabold text-[#d93025]">
            This order was cancelled.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {ORDER_STEPS.map((st, i) => (
              <div
                key={st}
                className={`rounded-xl px-2.5 py-2 text-center text-[11px] font-extrabold ${
                  i < idx
                    ? "bg-[#e8f8f1] text-[#0f6c48]"
                    : i === idx
                      ? "bg-[#fc8019] text-white shadow-sm"
                      : "bg-[#f4f5f7] text-[#686b78]"
                }`}
              >
                <div>{st.replaceAll("_", " ")}</div>
                {order.created && i <= idx && (
                  <div className={`mt-0.5 text-[9px] font-medium ${i === idx ? "text-white/90" : "text-[#0f6c48]/80"}`}>
                    {formatOrderTime(order.created + i * 30).split(", ").pop()}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <DeliveryMap order={order} />

        <div className="border-t border-[#e5e7ec] pt-3">
          <h2 className="mb-2 text-sm font-extrabold">Items Ordered</h2>
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between py-1 text-sm">
              <span>
                {item.quantity}× {item.name}
              </span>
              <span className="font-bold">₹{item.price * item.quantity}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
