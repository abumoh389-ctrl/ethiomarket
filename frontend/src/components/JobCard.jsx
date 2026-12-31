
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  MapPin,
  CalendarDays,
  Clock,
  Users,
  Banknote,
  BriefcaseBusiness,
  X,
  ArrowRight,
  HandCoins,
  Timer,
  CalendarClock,
  Phone,
  PhoneCall,
  MessageCircle,
  AlertCircle,
  UserRound,
  MapPinned,
  CheckCircle2,
  CircleDollarSign,
} from "lucide-react";

import "./JobCard.css";
import NewPostCard from "./NewPostCard";
import SocialActionBar from "./SocialActionBar";

function parseDate(value) {
  if (!value) return null;

  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatEthiopianDate(value) {
  const date = parseDate(value);
  if (!date) return "Not specified";

  try {
    return new Intl.DateTimeFormat("en-u-ca-ethiopic-nu-latn", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Africa/Addis_Ababa",
    }).format(date);
  } catch {
    return "Not specified";
  }
}

function formatTime(value) {
  if (!value) return "Not specified";

  try {
    const [hours, minutes] = String(value).split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes || 0), 0, 0);

    return new Intl.DateTimeFormat("en", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return value;
  }
}

function formatPostedDate(value) {
  if (!value) return "Posting date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Posting date unavailable";

  const difference = Date.now() - date.getTime();
  if (difference < 0) return "Just posted";

  const minutes = Math.floor(difference / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return "Just posted";
  if (minutes < 60) return `Posted ${minutes} min ago`;
  if (hours < 24) return `Posted ${hours} hr ago`;
  if (days < 7) return `Posted ${days} day${days === 1 ? "" : "s"} ago`;

  return `Posted ${new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date)}`;
}

function getDeadlineInfo(value, now) {
  const date = parseDate(value);

  if (!date) {
    return {
      expired: false,
      text: "Deadline not specified",
    };
  }

  date.setHours(23, 59, 59, 999);

  const difference = date.getTime() - now.getTime();

  if (difference < 0) {
    return {
      expired: true,
      text: "Application deadline has passed",
    };
  }

  const days = Math.floor(difference / 86400000);
  const hours = Math.floor((difference % 86400000) / 3600000);
  const minutes = Math.floor((difference % 3600000) / 60000);

  if (days > 0) return { expired: false, text: `${days} day${days === 1 ? "" : "s"} left` };
  if (hours > 0) return { expired: false, text: `${hours} hour${hours === 1 ? "" : "s"} left` };

  return {
    expired: false,
    text: `${Math.max(minutes, 1)} minute${minutes === 1 ? "" : "s"} left`,
  };
}

function getTelephoneLink(phone) {
  return String(phone || "").replace(/[^\d+]/g, "");
}

function getPoster(job) {
  const profile = job.profiles || job.poster || job.profile || {};

  const name =
    profile.full_name ||
    profile.name ||
    profile.display_name ||
    job.poster_name ||
    job.full_name ||
    "EthioMarket member";

  const avatar =
    profile.avatar_url ||
    profile.profile_image ||
    profile.profile_photo ||
    profile.photo_url ||
    job.poster_avatar ||
    job.avatar_url ||
    "";

  return { name, avatar };
}

function DetailItem({ icon: Icon, label, value }) {
  return (
    <div className="job-detail-item">
      <span className="job-detail-icon">
        <Icon size={17} />
      </span>
      <div className="job-detail-copy">
        <span>{label}</span>
        <strong>{value || "Not specified"}</strong>
      </div>
    </div>
  );
}

export default function JobCard({ job }) {
  const navigate = useNavigate();

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!detailsOpen) return;

    const previousOverflow = document.body.style.overflow;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setDetailsOpen(false);
      }
    }

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [detailsOpen]);

  if (!job) return null;

  const poster = getPoster(job);
  const posterId = job.user_id || job.poster_id || job.owner_id;

  const location = [job.city, job.region].filter(Boolean).join(", ");
  const workDate = formatEthiopianDate(job.start_date);
  const deadline = formatEthiopianDate(job.deadline_date);
  const deadlineInfo = getDeadlineInfo(job.deadline_date, now);

  const status = String(job.job_status || "open").toLowerCase();
  const expired = deadlineInfo.expired || status === "expired";
  const closed = expired || ["closed", "cancelled"].includes(status);

  const workersNeeded = Number(job.workers_needed || 1);
  const hasBudget =
    job.budget_etb !== null &&
    job.budget_etb !== undefined &&
    job.budget_etb !== "";

  const budget = hasBudget
    ? `${Number(job.budget_etb).toLocaleString()} ETB`
    : job.budget_negotiable
      ? "Negotiable"
      : "Not specified";

  const paymentText =
    hasBudget && job.budget_negotiable
      ? `${budget} · Negotiable`
      : budget;

  const phone = String(job.contact_phone || "").trim();
  const telephoneLink = getTelephoneLink(phone);
  const postedText = formatPostedDate(job.created_at);

  const createdTime = job.created_at
    ? new Date(job.created_at).getTime()
    : 0;

  const isNew =
    createdTime > 0 &&
    now.getTime() - createdTime < 48 * 60 * 60 * 1000 &&
    now.getTime() >= createdTime;

  function openMessages() {
    setDetailsOpen(false);
    navigate("/messages");
  }

  function openPosterProfile() {
    if (posterId) {
      setDetailsOpen(false);
      navigate(`/profile/${posterId}`);
    }
  }

  return (
    <>
      {/* Entrance animation and NEW badge come from the shared wrapper; this
          card keeps rendering its own status badges, so the shared NEW badge
          is disabled here to avoid duplicates. */}
      <NewPostCard
        itemId={job.id}
        createdAt={job.created_at}
        className="job-card-newpost"
        badge={false}
      >
        <article
        className={[
          "job-card",
          closed ? "job-card-closed" : "",
          expired ? "job-card-expired" : "",
          isNew ? "job-card-new" : "",
        ].filter(Boolean).join(" ")}
      >
        {/* POSTER */}
        <div className="job-poster">
          <button
            type="button"
            className="job-poster-profile"
            onClick={openPosterProfile}
            disabled={!posterId}
            aria-label={`View ${poster.name}'s profile`}
          >
            <span className="job-poster-avatar">
              {poster.avatar ? (
                <img src={poster.avatar} alt={poster.name} />
              ) : (
                <UserRound size={21} />
              )}
            </span>

            <span className="job-poster-identity">
              <strong>{poster.name}</strong>
              <small>Job poster · {postedText}</small>
            </span>

            {posterId && <ArrowRight className="job-poster-arrow" size={16} />}
          </button>

          <div className="job-poster-badges">
            {isNew && <span className="job-badge job-badge-new">NEW</span>}
            {expired && <span className="job-badge job-badge-expired">EXPIRED</span>}
            {!expired && (
              <span className={`job-badge ${closed ? "job-badge-closed" : "job-badge-open"}`}>
                {closed ? "CLOSED" : "OPEN"}
              </span>
            )}
          </div>
        </div>

        {/* COMPACT JOB SUMMARY */}
        <div className="job-card-main">
          <div className="job-card-title-row">
            <div>
              <span className="job-card-eyebrow">
                <BriefcaseBusiness size={13} />
                DAILY WORK
              </span>
              <h3>{job.title || "Untitled daily job"}</h3>
            </div>
          </div>

          <p className="job-card-description">
            {job.description || "No work description provided."}
          </p>

          <div className="job-card-summary">
            <span>
              <MapPin size={15} />
              {location || "Location not specified"}
            </span>
            <span>
              <CalendarDays size={15} />
              {workDate}
            </span>
            <span>
              <Users size={15} />
              {workersNeeded} worker(s)
            </span>
            <span>
              <Banknote size={15} />
              {paymentText}
            </span>
          </div>

          <SocialActionBar
            initialLikes={job.likes ?? 0}
            initialViews={job.views ?? 0}
            compact
          />

          <div className="job-card-bottom">
            <div className={`job-card-deadline-mini ${expired ? "is-expired" : ""}`}>
              <CalendarClock size={15} />
              <span>
                {expired ? "Deadline passed" : deadlineInfo.text}
              </span>
            </div>

            <button
              type="button"
              className="job-card-action"
              onClick={() => setDetailsOpen(true)}
            >
              View full details
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </article>
      </NewPostCard>

      {/* FULL-SCREEN DETAILS */}
      {detailsOpen && (
        <div
          className="job-details-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDetailsOpen(false);
            }
          }}
        >
          <section
            className="job-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="daily-job-modal-title"
          >
            {/* FULL-SCREEN HEADER */}
            <header className="job-details-header">
              <div className="job-details-header-left">
                <span className="job-details-kicker">
                  <BriefcaseBusiness size={15} />
                  ETHIOMARKET · DAILY WORK
                </span>

                <h2 id="daily-job-modal-title">
                  {job.title || "Daily work details"}
                </h2>

                <span className="job-details-posted">{postedText}</span>
              </div>

              <button
                type="button"
                className="job-details-close"
                onClick={() => setDetailsOpen(false)}
                aria-label="Close details"
                title="Close (Esc)"
              >
                <X size={23} />
              </button>
            </header>

            {/* SCROLLABLE FULL DETAILS */}
            <main className="job-details-body">
              {/* POSTER PROFILE */}
              <section className="job-details-poster">
                <button
                  type="button"
                  className="job-details-poster-profile"
                  onClick={openPosterProfile}
                  disabled={!posterId}
                >
                  <span className="job-details-poster-avatar">
                    {poster.avatar ? (
                      <img src={poster.avatar} alt={poster.name} />
                    ) : (
                      <UserRound size={25} />
                    )}
                  </span>

                  <span>
                    <small>Posted by</small>
                    <strong>{poster.name}</strong>
                    <small>View poster profile</small>
                  </span>
                </button>

                <div className="job-details-status">
                  <span className={`job-badge ${closed ? "job-badge-closed" : "job-badge-open"}`}>
                    {expired ? "EXPIRED" : closed ? "CLOSED" : "OPEN"}
                  </span>
                  {isNew && <span className="job-badge job-badge-new">NEW POST</span>}
                </div>
              </section>

              {expired && (
                <div className="job-details-alert">
                  <AlertCircle size={20} />
                  <div>
                    <strong>Application deadline has passed.</strong>
                    <p>This post is still available for viewing, but applications are closed.</p>
                  </div>
                </div>
              )}

              {/* DESCRIPTION */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><BriefcaseBusiness size={18} /></span>
                  <div>
                    <h3>Work description</h3>
                    <p>What the poster needs done</p>
                  </div>
                </div>

                <div className="job-description-full">
                  {job.description || "No work description provided."}
                </div>
              </section>

              {/* LOCATION */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><MapPinned size={18} /></span>
                  <div>
                    <h3>Work location</h3>
                    <p>Where the work will take place</p>
                  </div>
                </div>

                <div className="job-details-grid">
                  <DetailItem icon={MapPin} label="City / Town" value={job.city} />
                  <DetailItem icon={MapPinned} label="Region" value={job.region} />
                  <DetailItem
                    icon={MapPin}
                    label="Specific area / address"
                    value={job.location_detail}
                  />
                </div>

                <div className="job-location-full">
                  <MapPin size={17} />
                  {[job.location_detail, job.city, job.region]
                    .filter(Boolean)
                    .join(", ") || "Location not specified"}
                </div>
              </section>

              {/* SCHEDULE */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><CalendarDays size={18} /></span>
                  <div>
                    <h3>Work schedule</h3>
                    <p>Work date, starting time and duration</p>
                  </div>
                </div>

                <div className="job-details-grid">
                  <DetailItem icon={CalendarDays} label="Work date" value={workDate} />
                  <DetailItem icon={Clock} label="Starting time" value={formatTime(job.start_time)} />
                  <DetailItem icon={Timer} label="Work duration" value={job.duration_text} />
                  <DetailItem icon={CalendarClock} label="Application deadline" value={deadline} />
                </div>

                <div className={`job-deadline-full ${expired ? "is-expired" : ""}`}>
                  <CalendarClock size={19} />
                  <div>
                    <span>Application deadline status</span>
                    <strong>
                      {expired
                        ? "Expired — applications closed"
                        : closed
                          ? "Closed — not accepting workers"
                          : deadlineInfo.text}
                    </strong>
                  </div>
                </div>
              </section>

              {/* WORKERS */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><Users size={18} /></span>
                  <div>
                    <h3>Workers required</h3>
                    <p>Number of people needed</p>
                  </div>
                </div>

                <div className="job-workers-full">
                  <Users size={25} />
                  <strong>{workersNeeded}</strong>
                  <span>worker(s) needed</span>
                </div>
              </section>

              {/* PAYMENT */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><HandCoins size={18} /></span>
                  <div>
                    <h3>Payment information</h3>
                    <p>Expected payment for each worker</p>
                  </div>
                </div>

                <div className="job-details-grid">
                  <DetailItem
                    icon={CircleDollarSign}
                    label="Payment per worker"
                    value={paymentText}
                  />
                  <DetailItem
                    icon={CheckCircle2}
                    label="Negotiable"
                    value={job.budget_negotiable ? "Yes" : "No"}
                  />
                </div>
              </section>

              {/* CONTACT */}
              <section className="job-details-section">
                <div className="job-section-heading">
                  <span><Phone size={18} /></span>
                  <div>
                    <h3>Contact the job poster</h3>
                    <p>Contact the person who published this work</p>
                  </div>
                </div>

                <div className="job-contact-full">
                  <div className="job-contact-number">
                    <span><Phone size={17} /></span>
                    <div>
                      <small>Phone number</small>
                      <strong>{phone || "Not provided"}</strong>
                    </div>
                  </div>

                  <div className="job-contact-actions">
                    <button
                      type="button"
                      className="job-message-button"
                      onClick={openMessages}
                    >
                      <MessageCircle size={17} />
                      Send message
                    </button>

                    {phone && telephoneLink && (
                      <a
                        href={`tel:${telephoneLink}`}
                        className="job-call-button"
                      >
                        <PhoneCall size={17} />
                        Call poster
                      </a>
                    )}
                  </div>

                  {!phone && (
                    <p className="job-contact-note">
                      The poster did not provide a phone number. You can still
                      use EthioMarket messages.
                    </p>
                  )}
                </div>
              </section>

              {/* POST INFORMATION */}
              <section className="job-details-section job-post-meta">
                <span>Post information</span>
                <div className="job-details-grid">
                  <DetailItem
                    icon={Clock}
                    label="Posted"
                    value={postedText}
                  />
                  <DetailItem
                    icon={BriefcaseBusiness}
                    label="Post type"
                    value="Daily Work Opportunity"
                  />
                </div>
              </section>
            </main>

            {/* FOOTER */}
            <footer className="job-details-footer">
              <span>Press Esc or use the close button to exit.</span>
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
              >
                <X size={16} />
                Close details
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
