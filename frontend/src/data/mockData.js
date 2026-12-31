/**
 * mockData.js — Centralized mock data for EthioMarket interactive demo.
 *
 * ⚠️  DEMO DATA ONLY — Nothing here is inserted into Supabase.
 *     Replace API calls with real Supabase queries when the backend is ready.
 */

// ─── Relative time helper ──────────────────────────────────────────────────
export function relativeTime(dateStr) {
  if (!dateStr) return "";
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (mins  <  2) return "just now";
    if (mins  < 60) return `${mins} minute${mins !== 1 ? "s" : ""} ago`;
    if (hours < 24) return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
    if (days  <  7) return `${days} day${days !== 1 ? "s" : ""} ago`;
    return new Date(dateStr).toLocaleDateString("en-ET", { year: "numeric", month: "short", day: "numeric" });
  } catch { return ""; }
}

// ─── Demo user (simulates the signed-in user) ──────────────────────────────
export const DEMO_USER = {
  id: "DEMO_USER",
  name: "Demo User",
  username: "demo_user",
  email: "demo@ethiomarket.com",
  initials: "DU",
  profession: "Marketplace Member",
  region: "Addis Ababa",
  city: "Bole",
  bio: "Exploring EthioMarket in demo mode.",
  verified: false,
  followers: 0,
  following: 0,
  joinedYear: 2024,
  is_active_member: true,
  phone: "+251900000000",
  phone_visibility: "private",
};

// ─── Users ─────────────────────────────────────────────────────────────────
export const MOCK_USERS = [
  {
    id: "u1", name: "Abebe Girma", username: "abebe_girma",
    email: "abebe@example.com", initials: "AG",
    profession: "Electronics Seller", region: "Addis Ababa", city: "Bole",
    bio: "Quality electronics at the best prices in Addis Ababa.",
    verified: true, followers: 1420, following: 86, joinedYear: 2022, is_active_member: true,
    phone: "+251911234567", phone_visibility: "public",
  },
  {
    id: "u2", name: "Mekdes Alemu", username: "mekdes_fashion",
    email: "mekdes@example.com", initials: "MA",
    profession: "Fashion & Clothing", region: "Addis Ababa", city: "Kirkos",
    bio: "Traditional and modern Ethiopian fashion. Direct from workshops.",
    verified: true, followers: 3240, following: 142, joinedYear: 2021, is_active_member: true,
    phone: "+251922345678", phone_visibility: "private",
  },
  {
    id: "u3", name: "Dawit Bekele", username: "dawit_builds",
    email: "dawit@example.com", initials: "DB",
    profession: "Construction Worker", region: "Addis Ababa", city: "Lideta",
    bio: "10+ years building homes and commercial spaces across Ethiopia.",
    verified: true, followers: 892, following: 54, joinedYear: 2020, is_active_member: true,
    phone: "+251933456789", phone_visibility: "public",
  },
  {
    id: "u4", name: "Hana Tesfaye", username: "hana_beauty",
    email: "hana@example.com", initials: "HT",
    profession: "Beauty & Cosmetics", region: "Addis Ababa", city: "Yeka",
    bio: "Authentic beauty products from local and international brands.",
    verified: false, followers: 2180, following: 310, joinedYear: 2023, is_active_member: true,
    phone: "+251944567890", phone_visibility: "private",
  },
  {
    id: "u5", name: "Yonas Haile", username: "yonas_electric",
    email: "yonas@example.com", initials: "YH",
    profession: "Electrician", region: "Oromia", city: "Adama",
    bio: "Licensed electrician. Residential and commercial installations.",
    verified: true, followers: 641, following: 28, joinedYear: 2022, is_active_member: true,
    phone: "+251955678901", phone_visibility: "public",
  },
  {
    id: "u6", name: "Tigist Worku", username: "tigist_bakery",
    email: "tigist@example.com", initials: "TW",
    profession: "Food & Bakery", region: "Addis Ababa", city: "Kolfe",
    bio: "Homemade bread, injera, and pastries. Daily fresh production.",
    verified: false, followers: 1890, following: 95, joinedYear: 2022, is_active_member: true,
    phone: "+251966789012", phone_visibility: "public",
  },
  {
    id: "u7", name: "EthioTech Solutions", username: "ethiotech",
    email: "hr@ethiotech.com", initials: "ET",
    profession: "Organization", region: "Addis Ababa", city: "Bole",
    bio: "Leading tech company creating opportunities for Ethiopian developers.",
    verified: true, followers: 4820, following: 12, joinedYear: 2019, is_active_member: true,
    phone: "+251911111111", phone_visibility: "public",
  },
  {
    id: "u8", name: "Selam Furniture", username: "selam_furniture",
    email: "selam@furniture.com", initials: "SF",
    profession: "Furniture & Home", region: "Amhara", city: "Bahir Dar",
    bio: "Hand-crafted Ethiopian furniture. Ships nationwide.",
    verified: true, followers: 2650, following: 67, joinedYear: 2021, is_active_member: true,
    phone: "+251922222222", phone_visibility: "private",
  },
];

// ─── Products ──────────────────────────────────────────────────────────────
export const MOCK_PRODUCTS = [
  {
    id: "p1", seller_id: "u1", title: "Samsung Galaxy A54 5G – 128GB",
    category: "Electronics", category_name: "Electronics",
    price_etb: 28500, condition: "used", availability: "active", moderation_status: "approved",
    city: "Bole", region: "Addis Ababa", delivery_option: "both", price_negotiable: true,
    description: "Excellent condition Samsung Galaxy A54 5G. 128GB storage, 6GB RAM. Original charger included. No scratches or cracks.",
    seller_name: "Abebe Girma", seller_verified: true,
    attributes: { brand: "Samsung", model: "Galaxy A54", storage: "128GB", ram_gb: "6", color: "Graphite" },
    images: [], likes: 34, views: 420,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: "p2", seller_id: "u2", title: "Traditional Habesha Kemis – Size L",
    category: "Clothing", category_name: "Clothing",
    price_etb: 1800, condition: "new", availability: "active", moderation_status: "approved",
    city: "Kirkos", region: "Addis Ababa", delivery_option: "both", price_negotiable: false,
    description: "Beautiful handwoven Habesha Kemis with traditional Tilet border. Pure cotton. Perfect for cultural events.",
    seller_name: "Mekdes Alemu", seller_verified: true,
    attributes: { gender: "Women", size: "L", material: "Cotton", color: "White" },
    images: [], likes: 67, views: 890,
    created_at: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
  {
    id: "p3", seller_id: "u8", title: "Solid Wood Dining Table – 6 Seater",
    category: "Furniture", category_name: "Furniture",
    price_etb: 24000, condition: "new", availability: "active", moderation_status: "approved",
    city: "Bahir Dar", region: "Amhara", delivery_option: "delivery", price_negotiable: true,
    description: "Locally crafted solid walnut dining table seats 6 comfortably. Smooth finish with natural wood grain.",
    seller_name: "Selam Furniture", seller_verified: true,
    attributes: { material: "Walnut wood", dimensions: "180×90×75cm", color: "Natural brown", seating_capacity: "6" },
    images: [], likes: 45, views: 630,
    created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: "p4", seller_id: "u4", title: "Ethiopian Honey Soap Set (6 bars)",
    category: "Beauty", category_name: "Beauty",
    price_etb: 350, condition: "new", availability: "active", moderation_status: "approved",
    city: "Yeka", region: "Addis Ababa", delivery_option: "both", price_negotiable: false,
    description: "Natural honey and shea butter soap. Handmade in Ethiopia. Suitable for sensitive skin.",
    seller_name: "Hana Tesfaye", seller_verified: false,
    attributes: { product_type: "Soap", brand: "EthioNature", volume_ml: "90g each", sealed: "Yes" },
    images: [], likes: 89, views: 1240,
    created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
  },
  {
    id: "p5", seller_id: "u1", title: "HP Laptop 15 – Core i5, 8GB RAM",
    category: "Electronics", category_name: "Electronics",
    price_etb: 42000, condition: "used", availability: "active", moderation_status: "approved",
    city: "Bole", region: "Addis Ababa", delivery_option: "pickup", price_negotiable: true,
    description: "HP Laptop 15 in good working condition. 8GB RAM, 256GB SSD. Perfect for students and professionals.",
    seller_name: "Abebe Girma", seller_verified: true,
    attributes: { brand: "HP", model: "15-dw3xxx", ram_gb: "8", storage: "256GB SSD", processor: "Intel Core i5" },
    images: [], likes: 28, views: 380,
    created_at: new Date(Date.now() - 4 * 86400000).toISOString(),
  },
  {
    id: "p6", seller_id: "u6", title: "Homemade Berbere Spice Mix – 500g",
    category: "Food & Grocery", category_name: "Food & Grocery",
    price_etb: 180, condition: "new", availability: "active", moderation_status: "approved",
    city: "Kolfe", region: "Addis Ababa", delivery_option: "both", price_negotiable: false,
    description: "Traditional Ethiopian berbere spice blend. Freshly ground. No preservatives or additives.",
    seller_name: "Tigist Worku", seller_verified: false,
    attributes: { product_type: "Spice", weight_g: "500", packaging: "Sealed bag", brand: "Home-made" },
    images: [], likes: 142, views: 1870,
    created_at: new Date(Date.now() - 6 * 86400000).toISOString(),
  },
  {
    id: "p7", seller_id: "u2", title: "Men's Formal Suit – Navy Blue, Size 44",
    category: "Clothing", category_name: "Clothing",
    price_etb: 5500, condition: "new", availability: "active", moderation_status: "approved",
    city: "Kirkos", region: "Addis Ababa", delivery_option: "pickup", price_negotiable: true,
    description: "Classic 2-piece navy blue suit. Italian-style cut. Perfect for formal occasions.",
    seller_name: "Mekdes Alemu", seller_verified: true,
    attributes: { gender: "Men", size: "44", material: "Polyester blend", color: "Navy blue", clothing_type: "Suit" },
    images: [], likes: 56, views: 710,
    created_at: new Date(Date.now() - 7 * 86400000).toISOString(),
  },
  {
    id: "p8", seller_id: "u8", title: "Ergonomic Office Chair – High-Back",
    category: "Furniture", category_name: "Furniture",
    price_etb: 8200, condition: "new", availability: "active", moderation_status: "approved",
    city: "Bahir Dar", region: "Amhara", delivery_option: "delivery", price_negotiable: false,
    description: "Comfortable high-back office chair with lumbar support and adjustable height.",
    seller_name: "Selam Furniture", seller_verified: true,
    attributes: { material: "Mesh & metal", color: "Black", assembly_required: "Yes" },
    images: [], likes: 33, views: 450,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: "p9", seller_id: "u4", title: "Yirgacheffe Ground Coffee – 1kg",
    category: "Food & Grocery", category_name: "Food & Grocery",
    price_etb: 420, condition: "new", availability: "active", moderation_status: "approved",
    city: "Yeka", region: "Addis Ababa", delivery_option: "both", price_negotiable: false,
    description: "Premium Yirgacheffe single-origin ground coffee. Freshly roasted and ground.",
    seller_name: "Hana Tesfaye", seller_verified: false,
    attributes: { product_type: "Coffee", weight_g: "1000", brand: "Yirgacheffe Farm" },
    images: [], likes: 198, views: 2340,
    created_at: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
  {
    id: "p10", seller_id: "u1", title: "iPhone 13 – 128GB, Midnight",
    category: "Electronics", category_name: "Electronics",
    price_etb: 55000, condition: "used", availability: "active", moderation_status: "approved",
    city: "Bole", region: "Addis Ababa", delivery_option: "both", price_negotiable: true,
    description: "iPhone 13 in excellent condition. 128GB. Battery health 94%. All original accessories.",
    seller_name: "Abebe Girma", seller_verified: true,
    attributes: { brand: "Apple", model: "iPhone 13", storage: "128GB", color: "Midnight" },
    images: [], likes: 72, views: 980,
    created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: "p11", seller_id: "u2", title: "Women's Running Shoes – Size 38",
    category: "Shoes", category_name: "Shoes",
    price_etb: 2100, condition: "new", availability: "active", moderation_status: "approved",
    city: "Kirkos", region: "Addis Ababa", delivery_option: "both", price_negotiable: false,
    description: "Lightweight women's running shoes. Breathable mesh upper. Anti-slip sole.",
    seller_name: "Mekdes Alemu", seller_verified: true,
    attributes: { brand: "Nike", size: "38", color: "Pink/White", material: "Mesh", gender: "Women" },
    images: [], likes: 44, views: 590,
    created_at: new Date(Date.now() - 8 * 86400000).toISOString(),
  },
  {
    id: "p12", seller_id: "u6", title: "Fresh Injera – 20 pieces per order",
    category: "Food & Grocery", category_name: "Food & Grocery",
    price_etb: 80, condition: "new", availability: "active", moderation_status: "approved",
    city: "Kolfe", region: "Addis Ababa", delivery_option: "pickup", price_negotiable: false,
    description: "Fresh traditional teff injera made daily. Order before noon for same-day pickup.",
    seller_name: "Tigist Worku", seller_verified: false,
    attributes: { product_type: "Injera", quantity: "20 pieces" },
    images: [], likes: 231, views: 3100,
    created_at: new Date(Date.now() - 0.5 * 86400000).toISOString(),
  },
];

// ─── Workers ───────────────────────────────────────────────────────────────
export const MOCK_WORKERS = [
  {
    id: "w1", user_id: "u3", display_name: "Dawit Bekele", category: "Construction & Painting",
    description: "Professional interior and exterior painter with 10 years experience. Available in Addis Ababa.",
    experience_years: 10, region: "Addis Ababa", city: "Lideta",
    availability: "available", skills: ["Interior painting", "Exterior painting", "Plastering"],
    rating: 4.8, review_count: 42, price_etb: 800, price_unit: "day",
    verified: true, phone_visibility: "public", contact_phone: "+251933456789",
  },
  {
    id: "w2", user_id: "u5", display_name: "Yonas Haile", category: "Electrical",
    description: "Licensed electrician for residential and commercial projects. Solar and standard wiring.",
    experience_years: 7, region: "Oromia", city: "Adama",
    availability: "available", skills: ["Wiring", "Solar installation", "Panel installation"],
    rating: 4.9, review_count: 68, price_etb: 1200, price_unit: "day",
    verified: true, phone_visibility: "public", contact_phone: "+251955678901",
  },
  {
    id: "w3", user_id: "u8", display_name: "Abel Tesfaye", category: "Carpentry",
    description: "Custom furniture maker and woodwork specialist. Residential and commercial.",
    experience_years: 8, region: "Addis Ababa", city: "Kazanchis",
    availability: "busy", skills: ["Furniture making", "Wood carving", "Repair"],
    rating: 4.7, review_count: 29, price_etb: 900, price_unit: "day",
    verified: true, phone_visibility: "private", contact_phone: "+251944000000",
  },
  {
    id: "w4", user_id: "u4", display_name: "Hiwot Bekele", category: "Cleaning",
    description: "Professional house and office cleaning services in Addis Ababa.",
    experience_years: 4, region: "Addis Ababa", city: "Bole",
    availability: "available", skills: ["Deep cleaning", "Post-construction cleanup", "Office cleaning"],
    rating: 4.6, review_count: 55, price_etb: 500, price_unit: "day",
    verified: false, phone_visibility: "public", contact_phone: "+251966111111",
  },
  {
    id: "w5", user_id: "u6", display_name: "Tesfaye Girma", category: "Plumbing",
    description: "Plumber for new installations and repairs. 12+ years experience.",
    experience_years: 12, region: "Addis Ababa", city: "Kolfe",
    availability: "available", skills: ["Pipe installation", "Leak repair", "Bathroom fitting"],
    rating: 4.5, review_count: 38, price_etb: 1000, price_unit: "day",
    verified: true, phone_visibility: "public", contact_phone: "+251977222222",
  },
  {
    id: "w6", user_id: "u1", display_name: "Rahel Tesfaye", category: "Photography",
    description: "Professional photographer for events, products, and portraits.",
    experience_years: 5, region: "Addis Ababa", city: "Bole",
    availability: "available", skills: ["Event photography", "Product photography", "Portrait"],
    rating: 4.9, review_count: 84, price_etb: 2000, price_unit: "day",
    verified: true, phone_visibility: "public", contact_phone: "+251988333333",
  },
];

// ─── Daily jobs ────────────────────────────────────────────────────────────
export const MOCK_DAILY_JOBS = [
  {
    id: "dj1", poster_id: "u3", poster_name: "Dawit Bekele",
    title: "Construction helpers needed – Bole project",
    category: "Construction", region: "Addis Ababa", city: "Bole",
    budget_etb: 600, budget_unit: "day", workers_needed: 3,
    start_date: new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0],
    description: "Three workers needed for 5-day residential construction project. Experience preferred but not required.",
    contact_phone: "+251933456789", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 3 * 3600000).toISOString(),
  },
  {
    id: "dj2", poster_id: "u6", poster_name: "Tigist Worku",
    title: "Delivery driver for bakery – 3 days",
    category: "Delivery", region: "Addis Ababa", city: "Kolfe",
    budget_etb: 400, budget_unit: "day", workers_needed: 1,
    start_date: new Date(Date.now() + 1 * 86400000).toISOString().split("T")[0],
    description: "Need a driver with own motorcycle for bakery deliveries around Addis Ababa.",
    contact_phone: "+251966789012", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 5 * 3600000).toISOString(),
  },
  {
    id: "dj3", poster_id: "u8", poster_name: "Selam Furniture",
    title: "Furniture assembly team – warehouse",
    category: "Assembly", region: "Amhara", city: "Bahir Dar",
    budget_etb: 700, budget_unit: "day", workers_needed: 4,
    start_date: new Date(Date.now() + 3 * 86400000).toISOString().split("T")[0],
    description: "Four workers needed to assemble and stock furniture in our new warehouse.",
    contact_phone: "+251922222222", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 8 * 3600000).toISOString(),
  },
  {
    id: "dj4", poster_id: "u1", poster_name: "Abebe Girma",
    title: "IT support technician – 2 days",
    category: "IT Support", region: "Addis Ababa", city: "Bole",
    budget_etb: 1500, budget_unit: "day", workers_needed: 1,
    start_date: new Date(Date.now() + 1 * 86400000).toISOString().split("T")[0],
    description: "Need a technician to set up network and configure 10 computers in our office.",
    contact_phone: "+251911234567", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
  {
    id: "dj5", poster_id: "u4", poster_name: "Hana Tesfaye",
    title: "Event setup helpers – weekend wedding",
    category: "Events", region: "Addis Ababa", city: "Yeka",
    budget_etb: 500, budget_unit: "day", workers_needed: 6,
    start_date: new Date(Date.now() + 4 * 86400000).toISOString().split("T")[0],
    description: "Setup and breakdown crew needed for a weekend wedding event.",
    contact_phone: "+251944567890", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 12 * 3600000).toISOString(),
  },
  {
    id: "dj6", poster_id: "u2", poster_name: "Mekdes Alemu",
    title: "Shop assistant – Kirkos clothing store",
    category: "Retail", region: "Addis Ababa", city: "Kirkos",
    budget_etb: 350, budget_unit: "day", workers_needed: 2,
    start_date: new Date(Date.now() + 1 * 86400000).toISOString().split("T")[0],
    description: "Looking for two assistants to help in our clothing store during peak season.",
    contact_phone: "+251922345678", job_status: "open", moderation_status: "approved",
    created_at: new Date(Date.now() - 18 * 3600000).toISOString(),
  },
];

// ─── Organization jobs ─────────────────────────────────────────────────────
export const MOCK_ORG_JOBS = [
  {
    id: "oj1", publisher_id: "u7", organization: "EthioTech Solutions",
    position: "Junior Software Developer", location: "Addis Ababa",
    job_type: "Full-time", status: "approved", org_verified: true,
    deadline: new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
    description: "Join our growing team to build products used by millions across Ethiopia.",
    requirements: ["Bachelor's degree in Computer Science", "1+ years experience", "React or Node.js knowledge"],
    salary_range: "15,000–25,000 ETB/month",
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
  {
    id: "oj2", publisher_id: "u7", organization: "EthioTech Solutions",
    position: "UX/UI Designer", location: "Addis Ababa (Hybrid)",
    job_type: "Full-time", status: "approved", org_verified: true,
    deadline: new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0],
    description: "Design beautiful experiences for our web and mobile applications.",
    requirements: ["Figma proficiency", "Portfolio required", "2+ years UX experience"],
    salary_range: "18,000–28,000 ETB/month",
    created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
  {
    id: "oj3", publisher_id: "u8", organization: "Selam Furniture",
    position: "Sales Representative", location: "Bahir Dar",
    job_type: "Full-time", status: "approved", org_verified: true,
    deadline: new Date(Date.now() + 8 * 86400000).toISOString().split("T")[0],
    description: "Represent our premium furniture brand and help customers furnish their homes.",
    requirements: ["Sales experience", "Good communication skills", "Amharic required"],
    salary_range: "8,000–12,000 ETB/month",
    created_at: new Date(Date.now() - 4 * 86400000).toISOString(),
  },
  {
    id: "oj4", publisher_id: "u7", organization: "EthioTech Solutions",
    position: "Data Analyst", location: "Addis Ababa",
    job_type: "Full-time", status: "approved", org_verified: true,
    deadline: new Date(Date.now() + 20 * 86400000).toISOString().split("T")[0],
    description: "Analyze product and user data to help us make better decisions.",
    requirements: ["SQL proficiency", "Excel/PowerBI", "Statistics background"],
    salary_range: "20,000–30,000 ETB/month",
    created_at: new Date(Date.now() - 1 * 86400000).toISOString(),
  },
  {
    id: "oj5", publisher_id: "u6", organization: "Tigist Bakery",
    position: "Bakery Assistant", location: "Addis Ababa – Kolfe",
    job_type: "Part-time", status: "approved", org_verified: false,
    deadline: new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0],
    description: "Help in our busy bakery with baking, packaging, and customer service.",
    requirements: ["Willingness to learn", "Early morning availability", "Basic hygiene knowledge"],
    salary_range: "4,500–6,000 ETB/month",
    created_at: new Date(Date.now() - 6 * 86400000).toISOString(),
  },
];

// ─── Notifications ─────────────────────────────────────────────────────────
export const MOCK_NOTIFICATIONS = [
  {
    id: "n1", type: "follow", actor_name: "Mekdes Alemu", category: "new_follower",
    body: "Mekdes Alemu started following you.", is_read: false,
    created_at: new Date(Date.now() - 5 * 60000).toISOString(), actionUrl: "/profile/u2",
  },
  {
    id: "n2", type: "like", actor_name: "Yonas Haile", category: "post_like",
    body: "Yonas Haile liked your Samsung Galaxy listing.", is_read: false,
    created_at: new Date(Date.now() - 25 * 60000).toISOString(), actionUrl: "/products/p1",
  },
  {
    id: "n3", type: "message", actor_name: "Hana Tesfaye", category: "messages",
    body: "Hana Tesfaye: Can you deliver to Yeka?", is_read: false,
    created_at: new Date(Date.now() - 2 * 3600000).toISOString(), actionUrl: "/messages",
  },
  {
    id: "n4", type: "job", actor_name: "EthioTech Solutions", category: "job_alerts",
    body: "New match: Junior Software Developer at EthioTech Solutions.", is_read: false,
    created_at: new Date(Date.now() - 3 * 3600000).toISOString(), actionUrl: "/job-opportunities/oj1",
  },
  {
    id: "n5", type: "follow", actor_name: "Dawit Bekele", category: "new_follower",
    body: "Dawit Bekele started following you.", is_read: true,
    created_at: new Date(Date.now() - 5 * 3600000).toISOString(), actionUrl: "/profile/u3",
  },
  {
    id: "n6", type: "like", actor_name: "Tigist Worku", category: "post_like",
    body: "Tigist Worku liked your Habesha Kemis listing.", is_read: true,
    created_at: new Date(Date.now() - 8 * 3600000).toISOString(), actionUrl: "/products/p2",
  },
  {
    id: "n7", type: "portfolio", actor_name: "Abel Tesfaye", category: "portfolio_updates",
    body: "Abel Tesfaye published a new portfolio update.", is_read: true,
    created_at: new Date(Date.now() - 86400000).toISOString(), actionUrl: "/portfolios",
  },
  {
    id: "n8", type: "job", actor_name: "Selam Furniture", category: "job_alerts",
    body: "New match: Sales Representative at Selam Furniture.", is_read: true,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(), actionUrl: "/job-opportunities/oj3",
  },
];

// ─── Conversations ─────────────────────────────────────────────────────────
export const MOCK_CONVERSATIONS = [
  {
    id: "conv1", other_user_id: "u4", other_name: "Hana Tesfaye", other_initials: "HT",
    last_message: "Can you deliver to Yeka?",
    last_message_at: new Date(Date.now() - 25 * 60000).toISOString(),
    unread_count: 1, product_id: "p4",
    messages: [
      { id: "cm1", sender_id: "u4", body: "Hi! Is the honey soap set still available?", created_at: new Date(Date.now() - 30 * 60000).toISOString(), read: true },
      { id: "cm2", sender_id: "DEMO_USER", body: "Yes! All 6 bars are available.", created_at: new Date(Date.now() - 28 * 60000).toISOString(), read: true },
      { id: "cm3", sender_id: "u4", body: "Can you deliver to Yeka?", created_at: new Date(Date.now() - 25 * 60000).toISOString(), read: false },
    ],
  },
  {
    id: "conv2", other_user_id: "u5", other_name: "Yonas Haile", other_initials: "YH",
    last_message: "I can start tomorrow morning.",
    last_message_at: new Date(Date.now() - 3 * 3600000).toISOString(),
    unread_count: 0, product_id: null,
    messages: [
      { id: "cm4", sender_id: "DEMO_USER", body: "Hi Yonas, I need electrical work done.", created_at: new Date(Date.now() - 4 * 3600000).toISOString(), read: true },
      { id: "cm5", sender_id: "u5", body: "Sure! What kind of work is needed?", created_at: new Date(Date.now() - 3.5 * 3600000).toISOString(), read: true },
      { id: "cm6", sender_id: "DEMO_USER", body: "New wiring for the kitchen.", created_at: new Date(Date.now() - 3.2 * 3600000).toISOString(), read: true },
      { id: "cm7", sender_id: "u5", body: "I can start tomorrow morning.", created_at: new Date(Date.now() - 3 * 3600000).toISOString(), read: true },
    ],
  },
  {
    id: "conv3", other_user_id: "u3", other_name: "Dawit Bekele", other_initials: "DB",
    last_message: "Let me know when you're ready.",
    last_message_at: new Date(Date.now() - 86400000).toISOString(),
    unread_count: 0, product_id: null,
    messages: [
      { id: "cm8", sender_id: "u3", body: "Hello! I saw your construction job posting.", created_at: new Date(Date.now() - 86400000 - 3600000).toISOString(), read: true },
      { id: "cm9", sender_id: "DEMO_USER", body: "Yes, we still need workers!", created_at: new Date(Date.now() - 86400000).toISOString(), read: true },
      { id: "cm10", sender_id: "u3", body: "Let me know when you're ready.", created_at: new Date(Date.now() - 86400000).toISOString(), read: true },
    ],
  },
];

// ─── Job alerts ────────────────────────────────────────────────────────────
export const MOCK_JOB_ALERTS = [
  {
    id: "ja1", name: "Tech jobs in Addis", profession: ["Software Developer", "IT Support"],
    location: "Addis Ababa", category: ["organization"], job_type: ["Full-time"], enabled: true,
    created_at: new Date(Date.now() - 7 * 86400000).toISOString(),
  },
  {
    id: "ja2", name: "Construction daily work", profession: ["Construction", "Plumbing"],
    location: "Addis Ababa", category: ["daily"], job_type: ["Any"], enabled: true,
    created_at: new Date(Date.now() - 14 * 86400000).toISOString(),
  },
  {
    id: "ja3", name: "Sales roles", profession: ["Sales"],
    location: "", category: ["organization", "daily"], job_type: ["Full-time", "Part-time"], enabled: false,
    created_at: new Date(Date.now() - 21 * 86400000).toISOString(),
  },
];

// ─── Analytics ─────────────────────────────────────────────────────────────
export const MOCK_ANALYTICS = {
  summary: {
    totalViews: 7840,
    totalLikes: 619,
    totalFollowers: 0,
    profileVisits: 234,
    engagementRate: 7.9,
  },
  contentBreakdown: [
    { name: "Samsung Galaxy", views: 420, likes: 34 },
    { name: "HP Laptop", views: 380, likes: 28 },
    { name: "iPhone 13", views: 980, likes: 72 },
  ],
  dailyViews: [
    { date: "Mon", views: 820 }, { date: "Tue", views: 1240 },
    { date: "Wed", views: 980 }, { date: "Thu", views: 1480 },
    { date: "Fri", views: 1120 }, { date: "Sat", views: 760 },
    { date: "Sun", views: 440 },
  ],
};
