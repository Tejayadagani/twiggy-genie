"use client";

import React from "react";
import { Check, X } from "lucide-react";

interface Option {
  v: string;
  label: string;
}

interface RadioChipsProps {
  legend: string;
  name: string;
  options: Option[];
  value: string;
  onChange: (val: string) => void;
  tone?: "brand" | "green";
}

export function RadioChips({ legend, name, options, value, onChange, tone = "brand" }: RadioChipsProps) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const id = `${name}-${opt.v || "any"}`;
          const checked = value === opt.v;
          const activeCls =
            tone === "green"
              ? "border-[#1ba672] bg-[#e8f8f1] text-[#0f6c48] font-bold shadow-sm"
              : "border-[#fc8019] bg-[#fff3e8] text-[#b54e00] font-bold shadow-sm";
          return (
            <div key={id} className="relative inline-flex">
              <input
                type="radio"
                id={id}
                name={name}
                value={opt.v}
                checked={checked}
                onChange={() => onChange(opt.v)}
                className="chip-input"
              />
              <label
                htmlFor={id}
                className={`inline-flex min-h-[34px] cursor-pointer select-none items-center gap-1 rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-semibold transition ${
                  checked ? activeCls : "border-[#e5e7ec] bg-white text-[#3d4152] hover:border-[#c6cad4]"
                }`}
              >
                {checked && <Check className="h-3.5 w-3.5" />}
                {opt.label}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

interface CheckboxChipsProps {
  legend: string;
  name: string;
  options: Option[];
  values: string[];
  onChange: (next: string[]) => void;
}

export function AllergyChips({ legend, name, options, values, onChange }: CheckboxChipsProps) {
  const toggle = (v: string) => {
    if (values.includes(v)) onChange(values.filter((x) => x !== v));
    else onChange([...values, v]);
  };
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#686b78]">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const id = `${name}-${opt.v}`;
          const checked = values.includes(opt.v);
          return (
            <div key={id} className="relative inline-flex">
              <input
                type="checkbox"
                id={id}
                name={name}
                value={opt.v}
                checked={checked}
                onChange={() => toggle(opt.v)}
                className="chip-input"
              />
              <label
                htmlFor={id}
                className={`inline-flex min-h-[34px] cursor-pointer select-none items-center gap-1 rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-semibold transition ${
                  checked
                    ? "border-[#d93025] bg-[#fdeceb] font-bold text-[#9f1f17] shadow-sm"
                    : "border-[#e5e7ec] bg-white text-[#3d4152] hover:border-[#c6cad4]"
                }`}
              >
                {checked && <X className="h-3.5 w-3.5" />}
                {opt.label}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
