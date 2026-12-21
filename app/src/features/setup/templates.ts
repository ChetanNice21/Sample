/** Item templates from the brief (§4). Pack sizes are suggestions; rates are always typed by the vendor. */
export type ItemTemplate = {
  key: string;
  name: string;
  unit: string;
  kind: "recurring" | "onDemand";
  packs: string[];
};

export const ITEM_TEMPLATES: ItemTemplate[] = [
  { key: "milkCow", name: "Milk – Cow", unit: "L", kind: "recurring", packs: ["500 ml", "1 L"] },
  { key: "milkBuffalo", name: "Milk – Buffalo", unit: "L", kind: "recurring", packs: ["500 ml", "1 L"] },
  { key: "curd", name: "Curd", unit: "kg", kind: "recurring", packs: ["500 g"] },
  { key: "ghee", name: "Ghee", unit: "kg", kind: "onDemand", packs: ["500 g"] },
  { key: "paneer", name: "Paneer", unit: "kg", kind: "onDemand", packs: ["200 g"] },
  { key: "newspaper", name: "Newspaper", unit: "copy", kind: "recurring", packs: ["1 copy"] },
  { key: "magazine", name: "Magazine", unit: "copy", kind: "onDemand", packs: ["1 copy"] },
  { key: "waterCan", name: "Water Can", unit: "can", kind: "recurring", packs: ["1 can"] },
];

export const BASE_UNITS = ["L", "ml", "kg", "g", "piece", "copy"] as const;
export const QUICK_CUSTOM_UNITS = ["packet", "bottle", "bundle", "dozen", "can"] as const;
