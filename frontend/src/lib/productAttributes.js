/**
 * productAttributes.js
 *
 * Universal category-aware attribute configuration for EthioMarket products.
 * Supports every product category: electronics, clothing, shoes, furniture,
 * vehicles, beauty, food, books, agriculture, construction, and more.
 *
 * Usage:
 *   import { getAttributeSchema, renderableAttributes, normaliseCategorySlug }
 *     from "./productAttributes";
 *
 *   const schema = getAttributeSchema(normaliseCategorySlug(category?.name));
 *   const specs  = renderableAttributes(product, schema);
 */

// ─── Condition and delivery label maps ────────────────────────────────────────

export const CONDITION_LABELS = {
  new: "New",
  used: "Used",
  refurbished: "Refurbished",
};

export const DELIVERY_LABELS = {
  pickup: "Pickup only",
  delivery: "Delivery available",
  both: "Pickup and delivery",
};

// ─── Category attribute schemas ────────────────────────────────────────────────
// Each entry: { key, label, unit? }
// key  → matches a top-level product column OR product.attributes[key] JSONB field
// label → human-readable label shown in the specifications table

export const CATEGORY_ATTRIBUTE_MAP = {
  "electronics": [
    { key: "brand",                label: "Brand" },
    { key: "model",                label: "Model" },
    { key: "storage",              label: "Storage" },
    { key: "ram_gb",               label: "RAM",           unit: "GB" },
    { key: "processor",            label: "Processor" },
    { key: "screen_size_inches",   label: "Screen size",   unit: "inches" },
    { key: "color",                label: "Color" },
    { key: "condition",            label: "Condition" },
    { key: "warranty_months",      label: "Warranty",      unit: "months" },
    { key: "accessories_included", label: "Accessories included" },
  ],

  "clothing": [
    { key: "gender",          label: "Gender" },
    { key: "clothing_type",   label: "Type" },
    { key: "size",            label: "Size" },
    { key: "color",           label: "Color" },
    { key: "material",        label: "Material" },
    { key: "brand",           label: "Brand" },
    { key: "fit",             label: "Fit" },
    { key: "pattern",         label: "Pattern" },
    { key: "condition",       label: "Condition" },
    { key: "available_sizes", label: "Available sizes" },
  ],

  "shoes": [
    { key: "shoe_type",       label: "Shoe type" },
    { key: "size",            label: "Size" },
    { key: "color",           label: "Color" },
    { key: "brand",           label: "Brand" },
    { key: "material",        label: "Material" },
    { key: "gender",          label: "Gender" },
    { key: "condition",       label: "Condition" },
    { key: "available_sizes", label: "Available sizes" },
  ],

  "accessories": [
    { key: "accessory_type", label: "Type" },
    { key: "brand",          label: "Brand" },
    { key: "material",       label: "Material" },
    { key: "color",          label: "Color" },
    { key: "size",           label: "Size" },
    { key: "condition",      label: "Condition" },
  ],

  "furniture": [
    { key: "material",          label: "Material" },
    { key: "dimensions",        label: "Dimensions" },
    { key: "color",             label: "Color" },
    { key: "weight_kg",         label: "Weight",          unit: "kg" },
    { key: "brand",             label: "Brand" },
    { key: "condition",         label: "Condition" },
    { key: "assembly_required", label: "Assembly required" },
    { key: "seating_capacity",  label: "Seating capacity" },
  ],

  "home-appliances": [
    { key: "brand",          label: "Brand" },
    { key: "model",          label: "Model" },
    { key: "capacity",       label: "Capacity" },
    { key: "energy_rating",  label: "Energy rating" },
    { key: "power_watts",    label: "Power",   unit: "W" },
    { key: "dimensions",     label: "Dimensions" },
    { key: "condition",      label: "Condition" },
    { key: "warranty_months",label: "Warranty", unit: "months" },
  ],

  "vehicles": [
    { key: "manufacturer",   label: "Make" },
    { key: "model",          label: "Model" },
    { key: "year",           label: "Year" },
    { key: "mileage_km",     label: "Mileage",      unit: "km" },
    { key: "fuel_type",      label: "Fuel type" },
    { key: "transmission",   label: "Transmission" },
    { key: "color",          label: "Color" },
    { key: "engine_cc",      label: "Engine",       unit: "cc" },
    { key: "condition",      label: "Condition" },
  ],

  "beauty": [
    { key: "product_type", label: "Product type" },
    { key: "brand",        label: "Brand" },
    { key: "volume_ml",    label: "Volume",    unit: "ml" },
    { key: "color",        label: "Color / Shade" },
    { key: "expiry_date",  label: "Expiry date" },
    { key: "condition",    label: "Condition" },
    { key: "sealed",       label: "Sealed" },
  ],

  "baby-kids": [
    { key: "age_range", label: "Age range" },
    { key: "size",      label: "Size" },
    { key: "material",  label: "Material" },
    { key: "brand",     label: "Brand" },
    { key: "color",     label: "Color" },
    { key: "condition", label: "Condition" },
  ],

  "sports": [
    { key: "sport_type", label: "Sport" },
    { key: "brand",      label: "Brand" },
    { key: "size",       label: "Size" },
    { key: "material",   label: "Material" },
    { key: "condition",  label: "Condition" },
  ],

  "books": [
    { key: "author",    label: "Author" },
    { key: "publisher", label: "Publisher" },
    { key: "edition",   label: "Edition" },
    { key: "language",  label: "Language" },
    { key: "subject",   label: "Subject" },
    { key: "condition", label: "Condition" },
  ],

  "agriculture": [
    { key: "product_type", label: "Product type" },
    { key: "quantity",     label: "Quantity" },
    { key: "unit",         label: "Unit" },
    { key: "brand",        label: "Brand" },
    { key: "material",     label: "Material" },
    { key: "condition",    label: "Condition" },
    { key: "origin",       label: "Origin" },
  ],

  "food-grocery": [
    { key: "product_type",    label: "Type" },
    { key: "weight_g",        label: "Weight",         unit: "g" },
    { key: "packaging",       label: "Packaging" },
    { key: "brand",           label: "Brand" },
    { key: "production_date", label: "Production date" },
    { key: "expiry_date",     label: "Expiry date" },
    { key: "quantity",        label: "Quantity" },
    { key: "unit",            label: "Unit" },
  ],

  "construction": [
    { key: "material",   label: "Material" },
    { key: "brand",      label: "Brand" },
    { key: "dimensions", label: "Dimensions" },
    { key: "quantity",   label: "Quantity" },
    { key: "unit",       label: "Unit" },
    { key: "color",      label: "Color" },
    { key: "condition",  label: "Condition" },
  ],

  "musical-instruments": [
    { key: "instrument_type",      label: "Instrument" },
    { key: "brand",                label: "Brand" },
    { key: "model",                label: "Model" },
    { key: "material",             label: "Material" },
    { key: "condition",            label: "Condition" },
    { key: "accessories_included", label: "Accessories included" },
  ],

  "office": [
    { key: "brand",          label: "Brand" },
    { key: "model",          label: "Model" },
    { key: "type",           label: "Type" },
    { key: "dimensions",     label: "Dimensions" },
    { key: "condition",      label: "Condition" },
    { key: "warranty_months",label: "Warranty", unit: "months" },
  ],

  "other": [
    { key: "condition",        label: "Condition" },
    { key: "delivery_option",  label: "Delivery" },
  ],

  "_default": [
    { key: "condition",        label: "Condition" },
    { key: "delivery_option",  label: "Delivery" },
  ],
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Returns the attribute schema array for a category slug.
 * Falls back to _default for unrecognised slugs.
 * @param {string} slug
 * @returns {Array<{key: string, label: string, unit?: string}>}
 */
export function getAttributeSchema(slug) {
  if (!slug) return CATEGORY_ATTRIBUTE_MAP["_default"];
  return CATEGORY_ATTRIBUTE_MAP[slug] ?? CATEGORY_ATTRIBUTE_MAP["_default"];
}

/**
 * Converts a free-text category name to a lookup slug.
 * e.g. "Home Appliances" → "home-appliances"
 * @param {string} name
 * @returns {string}
 */
export function normaliseCategorySlug(name) {
  if (!name) return "";
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

/**
 * Extracts renderable attribute rows from a product record.
 *
 * Value resolution order:
 *   1. product[attr.key]  (top-level column)
 *   2. product.attributes?.[attr.key]  (JSONB column, may be a parsed object or a string)
 *
 * Skips attributes whose resolved value is null, undefined, or empty string.
 * Boolean true  → "Yes"
 * Boolean false → "No"
 * Arrays        → joined with ", "
 *
 * @param {Object} product - Product record from Supabase.
 * @param {Array}  schema  - Array returned by getAttributeSchema().
 * @returns {Array<{label: string, value: string, unit?: string}>}
 */
export function renderableAttributes(product, schema) {
  if (!product || !Array.isArray(schema)) return [];

  // Parse attributes JSONB if stored as a string.
  let attrs = product.attributes;
  if (typeof attrs === "string") {
    try { attrs = JSON.parse(attrs); } catch { attrs = {}; }
  }
  attrs = attrs || {};

  const rows = [];

  for (const attr of schema) {
    // Skip delivery_option and condition when handled separately in the UI.
    // (They are shown as chips, not in the specs grid for most categories.)
    // Keep them for _default to avoid an empty specs section.

    let value = product[attr.key] ?? attrs[attr.key];

    if (value === null || value === undefined || value === "") continue;

    if (typeof value === "boolean") {
      value = value ? "Yes" : "No";
    } else if (Array.isArray(value)) {
      value = value.join(", ");
    } else {
      value = String(value).trim();
      if (!value) continue;
    }

    // Apply human-readable labels for known keys.
    if (attr.key === "condition") {
      value = CONDITION_LABELS[value] ?? value;
    }
    if (attr.key === "delivery_option") {
      value = DELIVERY_LABELS[value] ?? value;
    }

    rows.push({ label: attr.label, value, unit: attr.unit });
  }

  return rows;
}

/**
 * Formats an attribute value for display, appending the unit when present.
 * @param {string} value
 * @param {string|undefined} unit
 * @returns {string}
 */
export function formatAttributeValue(value, unit) {
  const str = Array.isArray(value) ? value.join(", ") : String(value ?? "");
  return unit ? `${str} ${unit}` : str;
}
