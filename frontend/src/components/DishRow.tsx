"use client";

import React from "react";
import { Flame, Star } from "lucide-react";
import type { Dish } from "@/lib/types";
import { dishImage } from "@/lib/images";
import { useApp } from "./AppProvider";

export function DishRow({
  dish,
  showRestaurant = true,
  cuisine,
}: {
  dish: Dish;
  showRestaurant?: boolean;
  cuisine?: string | null;
}) {
  const { cart, setDishQty } = useApp();
  const curQty = cart.items.find((i) => i.id === dish.id)?.quantity || 0;
  const border =
    dish.veg_type === "nonveg"
      ? "border-[#e43b4f]"
      : dish.veg_type === "egg"
        ? "border-[#d99a00]"
        : "border-[#1ba672]";
  const dot =
    dish.veg_type === "nonveg" ? "bg-[#e43b4f]" : dish.veg_type === "egg" ? "bg-[#d99a00]" : "bg-[#1ba672]";
  const imgSrc = dishImage(dish.name, cuisine);

  return (
    <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] py-5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`inline-grid h-4 w-4 flex-none place-items-center rounded-[4px] border-[1.5px] bg-white ${border}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          </span>
          {dish.jain_friendly && (
            <span className="rounded bg-[#e8f8f1] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0f6c48]">
              Jain
            </span>
          )}
        </div>
        <h3 className="mt-1.5 text-[15px] font-bold leading-snug text-[#16181d]">{dish.name}</h3>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] font-semibold text-[#16181d]">
          <span>₹{dish.price}</span>
          {dish.dish_rating != null && (
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1ba672]">
              <Star className="h-3 w-3 fill-[#1ba672]" /> {dish.dish_rating}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#686b78]">
          {dish.eta != null && <span>{dish.eta} mins</span>}
          {showRestaurant && <span>• {dish.restaurant}</span>}
          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fff3e8] px-2 py-0.5 text-[10px] font-bold text-[#b54e00]">
            <Flame className="h-2.5 w-2.5" /> Spice {dish.spice_level}/5
          </span>
        </div>
        {dish.allergens.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {dish.allergens.map((a) => (
              <span key={a} className="rounded-full bg-[#fdeceb] px-2 py-0.5 text-[10px] font-bold capitalize text-[#c62828]">
                {a.replace("_", " ")}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="relative flex-none pb-3">
        <img
          src={imgSrc}
          alt={dish.name}
          className="h-[108px] w-[124px] rounded-2xl object-cover shadow-sm ring-1 ring-black/[0.06]"
        />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          {curQty > 0 ? (
            <div className="inline-flex h-9 min-w-[92px] items-center justify-between overflow-hidden rounded-xl border border-black/[0.08] bg-white px-1 shadow-md">
              <button
                type="button"
                onClick={() => setDishQty(dish.id, curQty - 1)}
                className="grid h-7 w-7 place-items-center rounded-lg text-base font-extrabold text-[#1ba672] hover:bg-[#e8f8f1]"
                aria-label={`Decrease ${dish.name}`}
              >
                −
              </button>
              <span className="text-xs font-extrabold text-[#1ba672]">{curQty}</span>
              <button
                type="button"
                onClick={() => setDishQty(dish.id, curQty + 1)}
                className="grid h-7 w-7 place-items-center rounded-lg text-base font-extrabold text-[#1ba672] hover:bg-[#e8f8f1]"
                aria-label={`Increase ${dish.name}`}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDishQty(dish.id, 1)}
              className="h-9 min-w-[92px] rounded-xl border border-black/[0.08] bg-white px-4 text-xs font-extrabold tracking-wide text-[#1ba672] shadow-md transition hover:bg-[#f6fcf9]"
            >
              ADD
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
