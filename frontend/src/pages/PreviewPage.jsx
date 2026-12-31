/**
 * PreviewPage.jsx
 * Interactive demo dashboard — shows all EthioMarket features with mock data.
 * Route: /preview
 * ⚠️  DEMO ONLY — data is stored in localStorage, not Supabase.
 */

import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShoppingBag, Users, BriefcaseBusiness, Building2, Bell,
  MessageCircle, BarChart2, Settings, Camera, FolderKanban,
  Heart, Bookmark, CheckCheck, RefreshCw, ChevronRight,
  MapPin, BadgeCheck, Star, Trash2, LogIn, Flag,
} from "lucide-react";

import {
  MOCK_PRODUCTS, MOCK_WORKERS, MOCK_DAILY_JOBS, MOCK_ORG_JOBS,
  MOCK_NOTIFICATIONS, MOCK_CONVERSATIONS, DEMO_USER, relativeTime,
} from "../data/mockData";
import {
  getNotifications, markNotificationRead, markAllNotificationsRead,
  getLikeCount, incrementLikeCount, isLiked, setLike,
  isFavorite, setFavorite, getUnreadCount, clearDemoStore,
} from "../data/demoStore";

import PreviewBanner from "../components/PreviewBanner";
import "./PreviewPage.css";

// ── Section navigation cards ───────────────────────────────────────────────
const SECTIONS = [
  { to: "/products",           label: "Products",         icon: ShoppingBag,     desc: `${MOCK_PRODUCTS.length} listings` },
  { to: "/workers",            label: "Worker Services",  icon: Users,           desc: `${MOCK_WORKERS.length} workers` },
  { to: "/jobs",               label: "Daily Jobs",       icon: BriefcaseBusiness, desc: `${MOCK_DAILY_JOBS.length} open jobs` },
  { to: "/job-opportunities",  label: "Org Jobs",         icon: Building2,       desc: `${MOCK_ORG_JOBS.length} vacancies` },
  { to: "/portfolios",         label: "Portfolios",       icon: FolderKanban,    desc: "Browse portfolios" },
  { to: "/photoscroll",        label: "PhotoScroll",      icon: Camera,          desc: "Photo community" },
  { to: "/messages",           label: "Messages",         icon: MessageCircle,   desc: `${MOCK_CONVERSATIONS.length} conversations` },
  { to: "/account/notifications", label: "Notifications",icon: Bell,            desc: `${MOCK_NOTIFICATIONS.filter(n=>!n.is_read).length} unread` },
  { to: "/account/analytics",  label: "Analytics",        icon: BarChart2,       desc: "Demo stats" },
  { to: "/account/settings",   label: "Settings",         icon: Settings,        desc: "Profile & privacy" },
];

// ── Mini product card ──────────────────────────────────────────────────────
function DemoProductCard({ product }) {
  const [liked, setLikedState]     = useState(() => isLiked(product.id));
  const [likeCount, setLikeCount2] = useState(() => getLikeCount(product.id, product.likes));
  const [fav, setFavState]         = useState(() => isFavorite(product.id));

  function toggleLike(e) {
    e.preventDefault();
    const next = !liked;
    setLike(product.id, next);
    const newCount = incrementLikeCount(product.id, next ? 1 : -1);
    setLikedState(next);
    setLikeCount2(newCount);
  }

  function toggleFav(e) {
    e.preventDefault();
    const next = !fav;
    setFavorite(product.id, next);
    setFavState(next);
  }

  return (
    <div className="demo-product-card">
      <div className="demo-product-image">
        <ShoppingBag size={36} className="demo-product-placeholder" />
        <div className="demo-product-badges">
          {product.price_negotiable && <span className="demo-badge-negotiable">Negotiable</span>}
          <span className={`demo-badge-condition demo-badge-${product.condition}`}>
            {product.condition === "new" ? "New" : product.condition === "used" ? "Used" : "Refurb"}
          </span>
        </div>
      </div>
      <div className="demo-product-body">
        <div className="demo-product-category">{product.category_name}</div>
        <Link to={`/products/${product.id}`} className="demo-product-title">
          {product.title}
        </Link>
        <div className="demo-product-price">
          {product.price_etb.toLocaleString("en-ET")} ETB
        </div>
        <div className="demo-product-meta">
          <MapPin size={12} /> {product.city}, {product.region}
        </div>
        <div className="demo-product-actions">
          <button
            className={`demo-action-btn${liked ? " active" : ""}`}
            onClick={toggleLike}
            aria-label={liked ? "Unlike" : "Like"}
          >
            <Heart size={14} fill={liked ? "currentColor" : "none"} />
            <span>{likeCount}</span>
          </button>
          <button
            className={`demo-action-btn${fav ? " active" : ""}`}
            onClick={toggleFav}
            aria-label={fav ? "Remove from favorites" : "Add to favorites"}
          >
            <Bookmark size={14} fill={fav ? "currentColor" : "none"} />
            <span>{fav ? "Saved" : "Save"}</span>
          </button>
          <Link to={`/products/${product.id}`} className="demo-action-btn demo-view-btn">
            View
          </Link>
        </div>
      </div>
    </div>
  );
}

// ── Notification row ───────────────────────────────────────────────────────
const NOTIF_ICONS = {
  follow: <Users size={16} className="ni-follow" />,
  like:   <Heart size={16} className="ni-like" />,
  message:<MessageCircle size={16} className="ni-message" />,
  job:    <Building2 size={16} className="ni-job" />,
  portfolio: <FolderKanban size={16} className="ni-portfolio" />,
};

function NotifRow({ notif, onRead }) {
  return (
    <div
      className={`demo-notif-row${notif.is_read ? "" : " unread"}`}
      onClick={() => onRead(notif.id)}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === "Enter" && onRead(notif.id)}
    >
      <div className="demo-notif-icon">{NOTIF_ICONS[notif.type] || <Bell size={16} />}</div>
      <div className="demo-notif-body">
        <p>{notif.body}</p>
        <small>{relativeTime(notif.created_at)}</small>
      </div>
      {!notif.is_read && <span className="demo-notif-dot" aria-label="Unread" />}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────
export default function PreviewPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState(() => getNotifications());
  const [unread, setUnread] = useState(() => getUnreadCount());

  function handleRead(id) {
    markNotificationRead(id);
    const updated = getNotifications();
    setNotifications(updated);
    setUnread(updated.filter(n => !n.is_read).length);
  }

  function handleMarkAll() {
    markAllNotificationsRead();
    const updated = getNotifications();
    setNotifications(updated);
    setUnread(0);
  }

  function handleReset() {
    if (window.confirm("Reset all demo data? This clears your demo likes, follows, messages, and notifications.")) {
      clearDemoStore();
      window.location.reload();
    }
  }

  return (
    <div className="preview-page">
      <PreviewBanner message="🎯 Demo Mode — Everything here uses temporary mock data stored locally. Nothing is saved to the real database." />

      {/* HEADER */}
      <div className="preview-header">
        <div className="preview-header-left">
          <h1>EthioMarket <span className="preview-tag">Demo</span></h1>
          <p>Interactive preview of the complete platform. Try likes, follows, messages, and notifications.</p>
        </div>
        <div className="preview-header-right">
          <button className="preview-reset-btn" onClick={handleReset}>
            <RefreshCw size={15} /> Reset demo data
          </button>
          <Link to="/login" className="preview-login-btn">
            <LogIn size={15} /> Sign in
          </Link>
        </div>
      </div>

      {/* DEMO STATS */}
      <div className="preview-stats-bar">
        <div className="preview-stat"><ShoppingBag size={16} /><strong>{MOCK_PRODUCTS.length}</strong> products</div>
        <div className="preview-stat"><Users size={16} /><strong>{MOCK_WORKERS.length}</strong> workers</div>
        <div className="preview-stat"><BriefcaseBusiness size={16} /><strong>{MOCK_DAILY_JOBS.length}</strong> daily jobs</div>
        <div className="preview-stat"><Building2 size={16} /><strong>{MOCK_ORG_JOBS.length}</strong> org jobs</div>
        <div className="preview-stat"><MessageCircle size={16} /><strong>{MOCK_CONVERSATIONS.length}</strong> conversations</div>
        <div className="preview-stat demo-stat-unread">
          <Bell size={16} />
          <strong>{unread}</strong> unread notification{unread !== 1 ? "s" : ""}
        </div>
      </div>

      {/* QUICK NAV */}
      <section className="preview-section">
        <h2 className="preview-section-title">Explore sections</h2>
        <div className="preview-nav-grid">
          {SECTIONS.map(s => {
            const Icon = s.icon;
            return (
              <Link key={s.to} to={s.to} className="preview-nav-card">
                <div className="preview-nav-icon"><Icon size={22} /></div>
                <div>
                  <strong>{s.label}</strong>
                  <small>{s.desc}</small>
                </div>
                <ChevronRight size={16} className="preview-nav-arrow" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* PRODUCTS + NOTIFICATIONS split */}
      <div className="preview-two-col">

        {/* LATEST PRODUCTS */}
        <section className="preview-section">
          <div className="preview-section-header">
            <h2 className="preview-section-title">Latest products</h2>
            <Link to="/products" className="preview-see-all">See all →</Link>
          </div>
          <div className="preview-products-list">
            {MOCK_PRODUCTS.slice(0, 4).map(p => (
              <DemoProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

        {/* NOTIFICATIONS */}
        <section className="preview-section">
          <div className="preview-section-header">
            <h2 className="preview-section-title">
              Notifications
              {unread > 0 && <span className="preview-badge">{unread}</span>}
            </h2>
            <button className="preview-mark-all" onClick={handleMarkAll} disabled={unread === 0}>
              <CheckCheck size={14} /> Mark all read
            </button>
          </div>
          <div className="preview-notif-list">
            {notifications.slice(0, 6).map(n => (
              <NotifRow key={n.id} notif={n} onRead={handleRead} />
            ))}
          </div>
          <Link to="/account/notifications" className="preview-see-all-block">
            See all notifications →
          </Link>
        </section>

      </div>

      {/* WORKERS */}
      <section className="preview-section">
        <div className="preview-section-header">
          <h2 className="preview-section-title">Worker services</h2>
          <Link to="/workers" className="preview-see-all">See all →</Link>
        </div>
        <div className="preview-workers-grid">
          {MOCK_WORKERS.slice(0, 3).map(w => (
            <div key={w.id} className="preview-worker-card">
              <div className="preview-worker-avi">{w.display_name.split(" ").map(x => x[0]).join("").slice(0,2)}</div>
              <div className="preview-worker-info">
                <strong>{w.display_name}</strong>
                {w.verified && <BadgeCheck size={14} className="pw-verified" />}
                <small>{w.category}</small>
                <div className="pw-rating"><Star size={12} fill="currentColor" />{w.rating} ({w.review_count})</div>
                <div className="pw-price">{w.price_etb.toLocaleString("en-ET")} ETB/{w.price_unit}</div>
                <div className="pw-location"><MapPin size={12}/>{w.city}</div>
                <span className={`pw-avail pw-avail-${w.availability}`}>{w.availability === "available" ? "Available" : "Busy"}</span>
              </div>
              <Link to="/workers" className="pw-contact">Contact</Link>
            </div>
          ))}
        </div>
      </section>

      {/* DAILY JOBS */}
      <section className="preview-section">
        <div className="preview-section-header">
          <h2 className="preview-section-title">Daily jobs</h2>
          <Link to="/jobs" className="preview-see-all">See all →</Link>
        </div>
        <div className="preview-jobs-list">
          {MOCK_DAILY_JOBS.slice(0, 3).map(j => (
            <div key={j.id} className="preview-job-row">
              <div className="pjr-left">
                <strong>{j.title}</strong>
                <small><MapPin size={11}/>{j.city}, {j.region} · {j.workers_needed} worker{j.workers_needed !== 1 ? "s" : ""}</small>
              </div>
              <div className="pjr-right">
                <span className="pjr-budget">{j.budget_etb.toLocaleString("en-ET")} ETB/{j.budget_unit}</span>
                <Link to="/jobs" className="pjr-link">View</Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ORG JOBS */}
      <section className="preview-section">
        <div className="preview-section-header">
          <h2 className="preview-section-title">Organization vacancies</h2>
          <Link to="/job-opportunities" className="preview-see-all">See all →</Link>
        </div>
        <div className="preview-org-list">
          {MOCK_ORG_JOBS.slice(0, 3).map(j => (
            <div key={j.id} className="preview-org-row">
              <div className="por-org">{j.organization.substring(0, 2).toUpperCase()}</div>
              <div className="por-info">
                <strong>{j.position}</strong>
                <small>{j.organization} · {j.location} · {j.job_type}</small>
                <small className="por-deadline">Deadline: {new Date(j.deadline).toLocaleDateString()}</small>
              </div>
              <span className="por-salary">{j.salary_range}</span>
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER NOTE */}
      <div className="preview-footer">
        <Flag size={14} />
        <span>Demo mode · Mock data only · <button className="preview-reset-inline" onClick={handleReset}>Reset all demo data</button></span>
      </div>
    </div>
  );
}
