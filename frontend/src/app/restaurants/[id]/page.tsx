"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ShoppingBag, Star } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { DishRow } from "@/components/DishRow";
import { dishImage } from "@/lib/images";
import type { Dish } from "@/lib/types";

export default function RestaurantMenuPage() {
  const { id } = useParams<{ id: string }>();
  const { token, cart, apiCall } = useApp();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [vegOnly, setVegOnly] = useState(false);

  useEffect(() => {
    if (!token || !id) return;
    setLoading(true);
    apiCall<{ ok: boolean; message?: string; data?: { dishes: Dish[] } }>("get_menu", { restaurant_id: id }).then((res) => {
      setLoading(false);
      if (!res.data.ok) {
        setErr(res.data.message || "Restaurant unavailable");
        setDishes([]);
      } else {
        setErr("");
        setDishes(res.data.data?.dishes || []);
      }
    });
  }, [token, id, apiCall]);

  if (!token) {
    return (
      <div className="mx-auto my-12 max-w-md rounded-2xl border border-black/[0.06] bg-white p-8 text-center shadow-sm">
        <p className="mb-4 text-sm text-[#686b78]">Please sign in to view this menu.</p>
        <Link href="/auth" className="rounded-full bg-[#fc8019] px-6 py-2.5 text-sm font-bold text-white">
          Sign in
        </Link>
      </div>
    );
  }

  const shown = vegOnly ? dishes.filter((d) => d.veg_type === "veg") : dishes;
  const meta = dishes[0];
  const heroSrc = meta ? dishImage(meta.name) : "/images/biryani.jpg";

  return (
    <div className="mx-auto grid max-w-[820px] gap-6 pb-20">
      <div className="flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3d4152] hover:text-[#fc8019]">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        {cart.items.length > 0 && (
          <Link
            href="/cart"
            className="inline-flex items-center gap-2 rounded-full bg-[#1ba672] px-4 py-2 text-xs font-bold text-white shadow-md"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> View Cart • ₹{cart.total}
          </Link>
        )}
      </div>

      {/* Editorial Restaurant Hero Card */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/[0.06]">
        <div className="relative h-48 w-full overflow-hidden sm:h-56">
          <img src={heroSrc} alt={meta?.restaurant || id} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {meta ? meta.restaurant : `Restaurant ${id}`}
              </h1>
              {meta && (
                <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-white/90">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#1ba672] px-1.5 py-0.5 text-[11px] font-bold">
                    <Star className="h-3 w-3 fill-white" /> {meta.rating}
                  </span>
                  {meta.eta != null && <span>• {meta.eta} mins</span>}
                  <span>• {shown.length} items</span>
                </div>
              )}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#16181d] shadow has-[:checked]:bg-[#1ba672] has-[:checked]:text-white">
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="sr-only" />
              Pure Veg
            </label>
          </div>
        </div>

        <div className="px-6 py-2">
          {loading ? (
            <p className="py-10 text-center text-sm text-[#686b78]">Loading menu…</p>
          ) : err ? (
            <p className="py-10 text-center text-sm font-semibold text-[#d93025]">{err}</p>
          ) : shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#686b78]">No dishes match your current filters.</p>
          ) : (
            shown.map((d) => <DishRow key={d.id} dish={d} showRestaurant={false} />)
          )}
        </div>
      </div>
    </div>
  );
}
