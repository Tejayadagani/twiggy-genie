"use client";

import React, { useEffect, useState } from "react";
import { ALLERGENS, BUDGETS, DIETS, type UserProfile } from "@/lib/types";
import { AllergyChips, RadioChips } from "./ToggleChips";
import { useApp } from "./AppProvider";

export function PrefsBar({ onApplied }: { onApplied?: () => void }) {
  const { profile, apiCall, setProfileDirect, refreshAll, showToast } = useApp();
  const [diet, setDiet] = useState("nonveg");
  const [budget, setBudget] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDiet(profile.diet);
    const bStr = profile.budget ? String(Math.round(profile.budget)) : "";
    setBudget(BUDGETS.some((b) => b.v === bStr) ? bStr : "");
    setAllergens([...(profile.allergens || [])]);
  }, [profile]);

  if (!profile) return null;
  const curBudgetStr = profile.budget ? String(Math.round(profile.budget)) : "";
  const isCustomMatch = Boolean(profile.budget && !BUDGETS.some((b) => b.v === curBudgetStr) && budget === "");
  const dirty =
    diet !== profile.diet ||
    (!isCustomMatch && (budget ? Number(budget) : null) !== (profile.budget ? Math.round(profile.budget) : null)) ||
    JSON.stringify([...allergens].sort()) !== JSON.stringify([...(profile.allergens || [])].sort());

  async function apply() {
    setSaving(true);
    const res = await apiCall<UserProfile & { detail?: string }>("profile", {
      diet,
      allergens,
      budget: budget ? Number(budget) : null,
    });
    setSaving(false);
    if (res.status !== 200) return showToast(res.data.detail || "Could not update filters");
    setProfileDirect(res.data);
    await refreshAll();
    showToast("Filters applied");
    onApplied?.();
  }

  return (
    <section className="grid gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-3.5 shadow-sm">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.05fr_1fr_1.6fr]">
        <RadioChips legend="Diet" name="pbar_diet" options={DIETS} value={diet} onChange={setDiet} />
        <RadioChips legend="Budget" name="pbar_budget" options={BUDGETS} value={budget} onChange={setBudget} />
        <AllergyChips legend="Allergies" name="pbar_allergen" options={ALLERGENS} values={allergens} onChange={setAllergens} />
      </div>
      {dirty && (
        <div className="flex items-center justify-end gap-2 border-t border-[#f0f1f4] pt-2.5">
          <button
            type="button"
            onClick={() => {
              setDiet(profile.diet);
              setBudget(BUDGETS.some((b) => b.v === curBudgetStr) ? curBudgetStr : "");
              setAllergens([...(profile.allergens || [])]);
            }}
            className="rounded-lg border border-[#e5e7ec] bg-[#f5f6f8] px-3 py-1.5 text-xs font-bold text-[#3d4152]"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={apply}
            className="rounded-lg bg-[#fc8019] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#e06b0a] disabled:opacity-45"
          >
            {saving ? "Saving…" : "Apply"}
          </button>
        </div>
      )}
    </section>
  );
}
