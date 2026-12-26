export const CUISINE_IMAGE: Record<string, string> = {
  Biryani: "/images/biryani.jpg",
  "South Indian": "/images/south-indian.jpg",
  "North Indian": "/images/north-indian.jpg",
  Chinese: "/images/chinese.jpg",
  Desserts: "/images/desserts.jpg",
  "Street Food": "/images/street-food.jpg",
  Healthy: "/images/healthy.jpg",
  Seafood: "/images/seafood.jpg",
};

export function cuisineImage(cuisine?: string | null): string {
  if (cuisine && CUISINE_IMAGE[cuisine]) return CUISINE_IMAGE[cuisine];
  return "/images/biryani.jpg";
}

export function dishImage(name: string, fallbackCuisine?: string | null): string {
  const n = name.toLowerCase();
  if (/(biryani|pulao|jeera rice|rice)/.test(n)) return "/images/biryani.jpg";
  if (/(dosa|idli|uttapam|vada|sambar|pongal|appam)/.test(n)) return "/images/south-indian.jpg";
  if (/(gulab|jamun|kheer|halwa|brownie|cake|ice cream|custard|payasam|laddu|barfi|rasmalai|sweet)/.test(n)) return "/images/desserts.jpg";
  if (/(noodle|hakka|manchurian|chilli|fried rice|momos|schezwan|spring roll|tofu)/.test(n)) return "/images/chinese.jpg";
  if (/(prawn|fish|crab|seafood|lobster|squid)/.test(n)) return "/images/seafood.jpg";
  if (/(puri|chaat|pav bhaji|bhel|samosa|kachori|kathi|roll|pakora)/.test(n)) return "/images/street-food.jpg";
  if (/(salad|bowl|quinoa|sprout|smoothie|khichdi|soup|grilled|oats)/.test(n)) return "/images/healthy.jpg";
  if (/(paneer|naan|roti|paratha|dal|chole|rajma|butter|tikka|curry|masala|korma|bhature)/.test(n)) return "/images/north-indian.jpg";
  return cuisineImage(fallbackCuisine);
}
