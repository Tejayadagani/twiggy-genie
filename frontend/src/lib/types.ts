export interface Dish {
  id: string;
  name: string;
  price: number;
  veg_type: "veg" | "nonveg" | "egg" | string;
  spice_level: number;
  allergens: string[];
  jain_friendly?: boolean | null;
  dish_rating?: number | null;
  restaurant_id: string;
  restaurant: string;
  rating: number;
  eta: number | null;
}

export interface Restaurant {
  id: string;
  name: string;
  rating: number;
  cuisine?: string | null;
  city?: string | null;
  price_band?: number | null;
  open_hours?: string | null;
  is_open?: boolean;
  dish_count?: number;
  min_eta?: number | null;
  start_price?: number | null;
  max_spice?: number | null;
  has_jain?: boolean;
  has_veg?: boolean;
  has_nonveg?: boolean;
  dishes: Dish[];
}

export interface CartItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface CartState {
  items: CartItem[];
  total: number;
  budget: number | null;
  eta: number | null;
}

export interface UserProfile {
  diet: "veg" | "nonveg" | "jain" | "eggetarian" | string;
  allergens: string[];
  avoid?: string[];
  city: string;
  budget: number | null;
  address: string;
  name?: string;
  user_id?: string;
  login_id?: string;
  phone?: string;
  email?: string;
}

export interface OrderRecord {
  order_id: string;
  status: string;
  total: number;
  items: CartItem[];
  restaurant: string;
  created?: number;
  eta?: number | null;
  start: [number, number] | null;
  end: [number, number] | null;
  tracking_available: boolean;
  simulated: boolean;
}

export function formatOrderTime(epochSec?: number | null): string {
  if (!epochSec) return "";
  return new Date(epochSec * 1000).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export interface ChatEntry {
  kind: "msg" | "tool" | "preview" | "alts";
  text?: string;
  cls?: "me" | "bot" | "err";
  name?: string;
  args?: string;
  ok?: boolean;
  total?: number;
  eta?: number | null;
  items?: CartItem[];
  needsSecond?: boolean;
  alternatives?: Dish[];
}

export const DIETS = [
  { v: "nonveg", label: "Any" },
  { v: "veg", label: "Veg" },
  { v: "jain", label: "Jain" },
  { v: "eggetarian", label: "Eggetarian" },
];

export function dietLabel(diet?: string | null): string {
  if (!diet || diet === "nonveg") return "Any";
  if (diet === "veg") return "Veg";
  if (diet === "jain") return "Jain";
  if (diet === "eggetarian") return "Eggetarian";
  return diet;
}

export const BUDGETS = [
  { v: "", label: "Any" },
  { v: "200", label: "₹200" },
  { v: "300", label: "₹300" },
  { v: "500", label: "₹500" },
  { v: "800", label: "₹800" },
];

export const ALLERGENS = [
  { v: "dairy", label: "Dairy" },
  { v: "gluten", label: "Gluten" },
  { v: "soy", label: "Soy" },
  { v: "peanut", label: "Peanut" },
  { v: "tree_nut", label: "Tree Nut" },
  { v: "egg", label: "Egg" },
  { v: "shellfish", label: "Shellfish" },
];

export const QUICK_AVOID = [
  { v: "paneer", label: "Paneer" },
  { v: "chicken", label: "Chicken" },
  { v: "fish", label: "Fish" },
  { v: "prawn", label: "Prawn" },
  { v: "butter", label: "Butter" },
];

const ALLERGEN_ALIASES: Record<string, string[]> = {
  dairy: ["dairy"], milk: ["dairy"], lactose: ["dairy"], cheese: ["dairy"],
  butter: ["dairy"], cream: ["dairy"], paneer: ["dairy"], ghee: ["dairy"],
  curd: ["dairy"], yogurt: ["dairy"],
  gluten: ["gluten"], wheat: ["gluten"], flour: ["gluten"], maida: ["gluten"], barley: ["gluten"],
  soy: ["soy"], soya: ["soy"], "soy sauce": ["soy"], "soya sauce": ["soy"], soybean: ["soy"], tofu: ["soy"],
  peanut: ["peanut"], peanuts: ["peanut"], groundnut: ["peanut"], groundnuts: ["peanut"],
  tree_nut: ["tree_nut"], "tree nut": ["tree_nut"], cashew: ["tree_nut"], cashews: ["tree_nut"],
  almond: ["tree_nut"], almonds: ["tree_nut"], walnut: ["tree_nut"], walnuts: ["tree_nut"],
  pistachio: ["tree_nut"], pistachios: ["tree_nut"], hazelnut: ["tree_nut"],
  nuts: ["peanut", "tree_nut"],
  egg: ["egg"], eggs: ["egg"],
  shellfish: ["shellfish"], prawn: ["shellfish"], prawns: ["shellfish"],
  shrimp: ["shellfish"], shrimps: ["shellfish"], crab: ["shellfish"], lobster: ["shellfish"],
};

function squashDups(s: string): string {
  return s.toLowerCase().trim().replace(/(.)\1+/g, "$1");
}

function editDistance(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function resolveAllergenAlias(raw: string): string[] | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  if (ALLERGEN_ALIASES[key]) return ALLERGEN_ALIASES[key];
  const sq = squashDups(key);
  for (const [alias, canon] of Object.entries(ALLERGEN_ALIASES)) {
    if (alias.includes(" ") || key.includes(" ")) continue;
    if (key.length >= 4 && alias.length >= 4 && sq === squashDups(alias)) return canon;
    if (key.length >= 6 && alias.length >= 6 && editDistance(key, alias) <= 1) return canon;
    if (key.length >= 8 && alias.length >= 8 && editDistance(key, alias) <= 2) return canon;
  }
  return null;
}

export const ORDER_STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
