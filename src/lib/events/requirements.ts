import type { LucideIcon } from "lucide-react";
import {
  Armchair,
  BedDouble,
  Bus,
  Coffee,
  CupSoda,
  Droplets,
  Fuel,
  Gift,
  HeartPulse,
  Lightbulb,
  Megaphone,
  PartyPopper,
  Printer,
  Projector,
  RectangleHorizontal,
  Shield,
  Sparkles,
  Speaker,
  Tent,
  UtensilsCrossed,
  Wifi,
  Zap,
} from "lucide-react";

export type RequirementGroup = "catering" | "logistics" | "venue" | "equipment" | "services";

export type RequirementDefinition = {
  key: string;
  label: string;
  unit: string;
  group: RequirementGroup;
  icon: LucideIcon;
  /** Church-owned items or spaces that two events cannot use at the same time. */
  shared?: boolean;
};

export const REQUIREMENT_GROUPS: Record<RequirementGroup, string> = {
  catering: "Food & drinks",
  logistics: "Travel & stay",
  venue: "Venue & set-up",
  equipment: "Equipment & power",
  services: "Services",
};

export const REQUIREMENT_CATALOG: RequirementDefinition[] = [
  { key: "food", label: "Food / meals", unit: "plates", group: "catering", icon: UtensilsCrossed },
  { key: "water", label: "Drinking water", unit: "bottles", group: "catering", icon: Droplets },
  { key: "tea", label: "Tea & snacks", unit: "servings", group: "catering", icon: Coffee },
  { key: "soft_drinks", label: "Soft drinks", unit: "bottles", group: "catering", icon: CupSoda },
  { key: "transport", label: "Transport", unit: "vehicles", group: "logistics", icon: Bus, shared: true },
  { key: "accommodation", label: "Accommodation", unit: "rooms", group: "logistics", icon: BedDouble },
  { key: "fuel", label: "Fuel", unit: "litres", group: "logistics", icon: Fuel },
  { key: "chairs", label: "Chairs", unit: "chairs", group: "venue", icon: Armchair, shared: true },
  { key: "tables", label: "Tables", unit: "tables", group: "venue", icon: RectangleHorizontal, shared: true },
  { key: "tents", label: "Tents", unit: "tents", group: "venue", icon: Tent, shared: true },
  { key: "decorations", label: "Decorations", unit: "sets", group: "venue", icon: PartyPopper },
  { key: "cleaning", label: "Cleaning", unit: "crews", group: "venue", icon: Sparkles },
  { key: "sound", label: "Sound system", unit: "sets", group: "equipment", icon: Speaker, shared: true },
  { key: "projectors", label: "Projectors & screens", unit: "units", group: "equipment", icon: Projector, shared: true },
  { key: "generators", label: "Generators", unit: "units", group: "equipment", icon: Zap, shared: true },
  { key: "electricity", label: "Electricity", unit: "kWh", group: "equipment", icon: Lightbulb },
  { key: "internet", label: "Internet", unit: "bundles", group: "equipment", icon: Wifi },
  { key: "security", label: "Security", unit: "guards", group: "services", icon: Shield },
  { key: "medical", label: "Medical / first aid", unit: "first-aid points", group: "services", icon: HeartPulse },
  { key: "printing", label: "Printing", unit: "copies", group: "services", icon: Printer },
  { key: "gifts", label: "Gifts", unit: "gifts", group: "services", icon: Gift },
  { key: "communication", label: "Communication", unit: "bundles", group: "services", icon: Megaphone },
];

export const REQUIREMENT_BY_KEY = new Map(REQUIREMENT_CATALOG.map((r) => [r.key, r]));

export function requirementLabel(key: string, fallback?: string) {
  return REQUIREMENT_BY_KEY.get(key)?.label ?? fallback ?? key;
}

export function isSharedResource(key: string) {
  return REQUIREMENT_BY_KEY.get(key)?.shared === true;
}

/** Stable key for a user-defined requirement, e.g. "Choir robes" -> "custom_choir_robes". */
export function customRequirementKey(label: string) {
  const slug = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  return `custom_${slug || "item"}`;
}
