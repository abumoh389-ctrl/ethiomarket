/**
 * photoPostMeta.js — pure PhotoScroll post metadata helpers.
 *
 * Mirrors `backend/src/lib/postInputValidator.js` category and visibility
 * surfaces so composer selects emit exactly the values the API validates,
 * and maps stored category values to their i18n label keys (the database
 * may hold either the hyphenated or underscored form).
 */

export const POST_CATEGORIES = [
  "humor",
  "motivation",
  "education",
  "nature",
  "photography",
  "daily-life",
  "food",
  "professional",
  "business",
  "other",
];

export const POST_VISIBILITIES = ["public", "followers", "private"];

export const MAX_CAPTION_LENGTH = 2200;
export const MAX_IMAGES_PER_POST = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_HASHTAGS_PER_POST = 30;
export const MAX_HASHTAG_LENGTH = 50;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

const CATEGORY_LABEL_KEYS = {
  humor: "humor",
  motivation: "motivation",
  education: "education",
  nature: "nature",
  photography: "photography",
  "daily-life": "dailyLife",
  daily_life: "dailyLife",
  food: "food",
  professional: "professional",
  professional_work: "professional",
  business: "business",
  business_discovery: "business",
  other: "other",
};

/**
 * i18n label key for a stored category value (defaults to "other").
 *
 * @param {string|null|undefined} category
 * @returns {string}
 */
export function categoryLabelKey(category) {
  if (typeof category !== "string") return "other";

  return CATEGORY_LABEL_KEYS[category.trim().toLowerCase()] || "other";
}

/**
 * Normalise a raw hashtag to its stored form: leading `#` stripped,
 * whitespace trimmed, lowercased, truncated to the 50-character bound.
 *
 * @param {string} raw
 * @returns {string}
 */
export function normaliseHashtagInput(raw) {
  return String(raw || "")
    .replace(/^#+/, "")
    .trim()
    .toLowerCase()
    .slice(0, MAX_HASHTAG_LENGTH);
}

/**
 * Extract hashtag tokens from a caption string.
 *
 * @param {string|null|undefined} caption
 * @returns {string[]} Normalised, deduplicated tags in order of appearance.
 */
export function extractCaptionHashtags(caption) {
  const text = String(caption || "");

  if (!text) return [];

  const seen = new Set();
  const tags = [];

  const matches = text.match(/#[\p{L}\p{N}_]+/gu) || [];

  for (const match of matches) {
    const tag = normaliseHashtagInput(match);

    if (!tag || seen.has(tag)) continue;

    seen.add(tag);
    tags.push(tag);
  }

  return tags.slice(0, MAX_HASHTAGS_PER_POST);
}

/**
 * Clamp a caption for card display.
 *
 * @param {string|null|undefined} caption
 * @param {number} limit
 * @returns {string}
 */
export function snippetCaption(caption, limit = 125) {
  const text = String(caption || "").trim();

  if (text.length <= limit) return text;

  return `${text.slice(0, limit).trimEnd()}…`;
}
