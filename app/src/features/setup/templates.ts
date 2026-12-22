/** Item templates from the brief (§4). Pack sizes are suggestions; rates are always typed by the vendor. */
export type ItemTemplate = {
  key: string;
  name: string;
  /** Translation key (setup namespace) for the name shown on the chip and given to a newly added item. */
  label: "tplMilkCow" | "tplMilkBuffalo" | "tplCurd" | "tplGhee" | "tplPaneer" | "tplNewspaper" | "tplMagazine" | "tplWaterCan";
  unit: string;
  kind: "recurring" | "onDemand";
  packs: string[];
};

export const ITEM_TEMPLATES: ItemTemplate[] = [
  { key: "milkCow", name: "Milk – Cow", label: "tplMilkCow", unit: "L", kind: "recurring", packs: ["500 ml", "1 L"] },
  { key: "milkBuffalo", name: "Milk – Buffalo", label: "tplMilkBuffalo", unit: "L", kind: "recurring", packs: ["500 ml", "1 L"] },
  { key: "curd", name: "Curd", label: "tplCurd", unit: "kg", kind: "recurring", packs: ["500 g"] },
  { key: "ghee", name: "Ghee", label: "tplGhee", unit: "kg", kind: "onDemand", packs: ["500 g"] },
  { key: "paneer", name: "Paneer", label: "tplPaneer", unit: "kg", kind: "onDemand", packs: ["200 g"] },
  { key: "newspaper", name: "Newspaper", label: "tplNewspaper", unit: "copy", kind: "recurring", packs: ["1 copy"] },
  { key: "magazine", name: "Magazine", label: "tplMagazine", unit: "copy", kind: "onDemand", packs: ["1 copy"] },
  { key: "waterCan", name: "Water Can", label: "tplWaterCan", unit: "can", kind: "recurring", packs: ["1 can"] },
];

export const BASE_UNITS = ["L", "ml", "kg", "g", "piece", "copy"] as const;
export const QUICK_CUSTOM_UNITS = ["packet", "bottle", "bundle", "dozen", "can"] as const;
