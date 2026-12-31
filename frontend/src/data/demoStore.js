/**
 * demoStore.js — localStorage-persisted demo state manager.
 *
 * ⚠️  DEMO ONLY — All changes persist in localStorage, not Supabase.
 *     Reset with clearDemoStore() or the "Reset demo" button in /preview.
 */

import {
  MOCK_NOTIFICATIONS,
  MOCK_CONVERSATIONS,
  MOCK_PRODUCTS,
  DEMO_USER,
} from "./mockData";

const PREFIX = "em_demo_";

// ── Core storage helpers ───────────────────────────────────────────────────
function load(key, fallback) {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v !== null ? JSON.parse(v) : fallback;
  } catch { return fallback; }
}

function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {}
}

// ── Seed on first load ─────────────────────────────────────────────────────
function seedIfEmpty(key, seedValue) {
  const existing = localStorage.getItem(PREFIX + key);
  if (existing === null) save(key, seedValue);
}

function seedAllDefaults() {
  seedIfEmpty("notifications", MOCK_NOTIFICATIONS);
  seedIfEmpty("conversations", MOCK_CONVERSATIONS);
  seedIfEmpty("likes", {});
  seedIfEmpty("favorites", {});
  seedIfEmpty("follows", {});
  seedIfEmpty("cart", []);
  seedIfEmpty("applications", {});
  // Seed like counts from mock products
  const likeCounts = {};
  MOCK_PRODUCTS.forEach(p => { likeCounts[p.id] = p.likes || 0; });
  seedIfEmpty("like_counts", likeCounts);
  // Seed follow counts from mock users
  const followCounts = {};
  [
    { id: "u1", followers: 1420 }, { id: "u2", followers: 3240 },
    { id: "u3", followers: 892 },  { id: "u4", followers: 2180 },
    { id: "u5", followers: 641 },  { id: "u6", followers: 1890 },
    { id: "u7", followers: 4820 }, { id: "u8", followers: 2650 },
  ].forEach(u => { followCounts[u.id] = { followers: u.followers, following: 0 }; });
  seedIfEmpty("follow_counts", followCounts);
  seedIfEmpty("profile", {
    name: "Demo User", username: "demo_user",
    bio: "Exploring EthioMarket in demo mode.",
    region: "Addis Ababa", city: "Bole",
  });
  seedIfEmpty("job_alerts", [
    { id: "ja1", name: "Tech jobs in Addis", profession: "Software Developer", location: "Addis Ababa", category: "organization", job_type: "Full-time", enabled: true },
    { id: "ja2", name: "Construction daily work", profession: "Construction", location: "Addis Ababa", category: "daily", job_type: "Any", enabled: true },
  ]);
}

seedAllDefaults();

// ── Likes ──────────────────────────────────────────────────────────────────
export function getLikes()               { return load("likes", {}); }
export function setLike(itemId, liked)   { const l = getLikes(); l[itemId] = liked; save("likes", l); }
export function isLiked(itemId)          { return Boolean(getLikes()[itemId]); }

// ── Like counts ────────────────────────────────────────────────────────────
export function getLikeCounts()          { return load("like_counts", {}); }
export function getLikeCount(itemId, base = 0) {
  const counts = getLikeCounts();
  return counts[itemId] !== undefined ? counts[itemId] : base;
}
export function incrementLikeCount(itemId, delta) {
  const counts = getLikeCounts();
  counts[itemId] = Math.max(0, (counts[itemId] || 0) + delta);
  save("like_counts", counts);
  return counts[itemId];
}

// ── Favorites ──────────────────────────────────────────────────────────────
export function getFavorites()              { return load("favorites", {}); }
export function setFavorite(id, fav)        { const f = getFavorites(); f[id] = fav; save("favorites", f); }
export function isFavorite(id)              { return Boolean(getFavorites()[id]); }

// ── Follows ────────────────────────────────────────────────────────────────
export function getFollows()                { return load("follows", {}); }
export function setFollow(userId, following){ const f = getFollows(); f[userId] = following; save("follows", f); }
export function isFollowing(userId)         { return Boolean(getFollows()[userId]); }

// ── Follow counts ──────────────────────────────────────────────────────────
export function getFollowCounts()           { return load("follow_counts", {}); }
export function getFollowCount(userId)      { return getFollowCounts()[userId] || { followers: 0, following: 0 }; }
export function updateFollowCount(userId, delta) {
  const counts = getFollowCounts();
  if (!counts[userId]) counts[userId] = { followers: 0, following: 0 };
  counts[userId].followers = Math.max(0, counts[userId].followers + delta);
  save("follow_counts", counts);
  return counts[userId];
}

// ── Cart ───────────────────────────────────────────────────────────────────
export function getCart() { return load("cart", []); }
export function addToCart(product) {
  const cart = getCart();
  if (!cart.find(i => i.id === product.id)) cart.push({ ...product, quantity: 1 });
  save("cart", cart);
}
export function removeFromCart(productId) {
  const cart = getCart().filter(i => i.id !== productId);
  save("cart", cart);
}
export function clearCart() { save("cart", []); }
export function getCartCount() { return getCart().length; }

// ── Notifications ──────────────────────────────────────────────────────────
export function getNotifications() { return load("notifications", MOCK_NOTIFICATIONS); }
export function markNotificationRead(id) {
  const items = getNotifications().map(n => n.id === id ? { ...n, is_read: true } : n);
  save("notifications", items);
}
export function markAllNotificationsRead() {
  const items = getNotifications().map(n => ({ ...n, is_read: true }));
  save("notifications", items);
}
export function getUnreadCount() {
  return getNotifications().filter(n => !n.is_read).length;
}
export function addNotification(notification) {
  const items = [notification, ...getNotifications()];
  save("notifications", items);
}

// ── Conversations & messages ───────────────────────────────────────────────
export function getConversations() { return load("conversations", MOCK_CONVERSATIONS); }
export function addMessage(convId, body) {
  const convs = getConversations();
  const idx = convs.findIndex(c => c.id === convId);
  if (idx === -1) return;
  const msg = {
    id: `msg_${Date.now()}`,
    sender_id: DEMO_USER.id,
    body,
    created_at: new Date().toISOString(),
    read: true,
  };
  convs[idx].messages = [...convs[idx].messages, msg];
  convs[idx].last_message = body;
  convs[idx].last_message_at = msg.created_at;
  save("conversations", convs);
  return msg;
}
export function markConversationRead(convId) {
  const convs = getConversations().map(c =>
    c.id === convId
      ? { ...c, unread_count: 0, messages: c.messages.map(m => ({ ...m, read: true })) }
      : c
  );
  save("conversations", convs);
}

// ── Job applications ───────────────────────────────────────────────────────
export function getApplications() { return load("applications", {}); }
export function addApplication(jobId, coverLetter = "") {
  const apps = getApplications();
  apps[jobId] = { status: "submitted", appliedAt: new Date().toISOString(), coverLetter };
  save("applications", apps);
}
export function hasApplied(jobId) { return Boolean(getApplications()[jobId]); }
export function getApplicationStatus(jobId) {
  return getApplications()[jobId]?.status || null;
}

// ── Profile ────────────────────────────────────────────────────────────────
export function getDemoProfile() { return load("profile", {}); }
export function saveDemoProfile(updates) {
  const current = getDemoProfile();
  save("profile", { ...current, ...updates });
}

// ── Job alerts ─────────────────────────────────────────────────────────────
export function getJobAlerts() { return load("job_alerts", []); }
export function saveJobAlert(alert) {
  const alerts = getJobAlerts();
  const idx = alerts.findIndex(a => a.id === alert.id);
  if (idx === -1) alerts.push(alert);
  else alerts[idx] = alert;
  save("job_alerts", alerts);
}
export function deleteJobAlert(id) {
  save("job_alerts", getJobAlerts().filter(a => a.id !== id));
}
export function toggleJobAlert(id) {
  const alerts = getJobAlerts().map(a =>
    a.id === id ? { ...a, enabled: !a.enabled } : a
  );
  save("job_alerts", alerts);
}

// ── Reset everything ───────────────────────────────────────────────────────
export function clearDemoStore() {
  const keys = ["notifications","conversations","likes","favorites","follows",
    "cart","applications","like_counts","follow_counts","profile","job_alerts"];
  keys.forEach(k => localStorage.removeItem(PREFIX + k));
  seedAllDefaults();
}

// ── Mode marker ────────────────────────────────────────────────────────────
export const isDemoMode = true;
