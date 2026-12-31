
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ChevronLeft,
  ChevronRight,
  Layers,
} from "lucide-react";

import JobCard from "./JobCard";
import "./DailyWorkStackCarousel.css";

const AUTO_ROTATE_DELAY = 2000;
const SWIPE_THRESHOLD = 45;
const MAX_VISIBLE_LAYERS = 5;

/* =========================================
   HELPERS
========================================= */

function getJobGroupKey(job) {
  const userId =
    job.user_id ??
    job.owner_id ??
    job.created_by ??
    job.posted_by ??
    job.poster_id ??
    job.profile_id;

  if (userId !== null && userId !== undefined && String(userId).trim()) {
    return `user-${String(userId).trim()}`;
  }

  const posterName =
    job.poster_name ||
    job.user_name ||
    job.full_name ||
    job.profile_name;

  if (posterName) {
    return `name-${String(posterName).trim().toLowerCase()}`;
  }

  return `job-${job.id}`;
}

function getCreatedTime(job) {
  const time = new Date(job.created_at || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function getPosterName(job) {
  return (
    job.poster_name ||
    job.user_name ||
    job.full_name ||
    job.profile_name ||
    job.profiles?.full_name ||
    job.profile?.full_name ||
    "Daily Work Posts"
  );
}

/* =========================================
   GROUP POSTS BY WORKER
========================================= */

function groupJobsByUser(jobs) {
  if (!Array.isArray(jobs)) return [];

  const groups = new Map();

  jobs.forEach((job) => {
    if (!job || job.id == null) return;

    const key = getJobGroupKey(job);

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        jobs: [],
      });
    }

    groups.get(key).jobs.push(job);
  });

  return Array.from(groups.values())
    .map((group) => {
      const sortedJobs = [...group.jobs].sort(
        (a, b) => getCreatedTime(b) - getCreatedTime(a)
      );

      return {
        ...group,
        jobs: sortedJobs,
        newestTime: getCreatedTime(sortedJobs[0]),
        posterName: getPosterName(sortedJobs[0]),
      };
    })
    .sort((a, b) => b.newestTime - a.newestTime);
}

/* =========================================
   ONE CAROUSEL PER WORKER
========================================= */

function UserDailyWorkCarousel({ group, renderCard }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );

  const pointerStartX = useRef(null);

  const sortedJobs = group.jobs;
  const total = sortedJobs.length;
  const newestJobId = sortedJobs[0]?.id;

  /* RESET WHEN NEWEST POST CHANGES */

  useEffect(() => {
    setCurrentIndex(0);
  }, [newestJobId]);

  /* KEEP INDEX VALID */

  useEffect(() => {
    setCurrentIndex((index) => {
      if (total === 0) return 0;
      return index % total;
    });
  }, [total]);

  /* PAGE VISIBILITY */

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageVisible(!document.hidden);
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  /* NAVIGATION */

  const next = useCallback(() => {
    if (total < 2) return;

    setCurrentIndex((index) => (index + 1) % total);
  }, [total]);

  const previous = useCallback(() => {
    if (total < 2) return;

    setCurrentIndex((index) => (index - 1 + total) % total);
  }, [total]);

  /* AUTOMATIC SWIPE EVERY 2 SECONDS */

  useEffect(() => {
    if (
      total < 2 ||
      isHovered ||
      isFocused ||
      !isPageVisible
    ) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setCurrentIndex((index) => (index + 1) % total);
    }, AUTO_ROTATE_DELAY);

    return () => window.clearInterval(timer);
  }, [total, isHovered, isFocused, isPageVisible]);

  /* VISIBLE CARD LAYERS */

  const visibleJobs = useMemo(() => {
    if (!total) return [];

    const count = Math.min(total, MAX_VISIBLE_LAYERS);

    return Array.from({ length: count }, (_, depth) => ({
      job: sortedJobs[(currentIndex + depth) % total],
      depth,
    }));
  }, [sortedJobs, total, currentIndex]);

  /* CARD RENDERING */

  function displayJob(job, preview) {
    if (renderCard) {
      return renderCard(job, preview);
    }

    return <JobCard job={job} />;
  }

  /* POINTER / TOUCH SWIPE */

  function handlePointerDown(event) {
    if (
      event.target.closest?.(
        "button, a, input, textarea, select"
      )
    ) {
      pointerStartX.current = null;
      return;
    }

    pointerStartX.current = event.clientX;
  }

  function handlePointerUp(event) {
    if (pointerStartX.current === null) return;

    const difference = event.clientX - pointerStartX.current;
    pointerStartX.current = null;

    if (Math.abs(difference) < SWIPE_THRESHOLD) return;

    if (difference < 0) {
      next();
    } else {
      previous();
    }
  }

  function cancelPointer() {
    pointerStartX.current = null;
  }

  /* RENDER */

  return (
    <section
      className="daily-work-user-group"
      aria-label={`${group.posterName} daily work posts`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        cancelPointer();
      }}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsFocused(false);
        }
      }}
    >
      <div className="daily-work-stack-header">
        <div className="daily-work-stack-heading">
          <div className="daily-work-stack-icon">
            <Layers size={19} />
          </div>

          <div className="daily-work-stack-user">
            <h3>{group.posterName}</h3>
            <span>
              {total} {total === 1 ? "work post" : "work posts"}
            </span>
          </div>
        </div>

        <div className="daily-work-stack-counter">
          {currentIndex + 1} / {total}
        </div>
      </div>

      <div
        className="daily-work-stack-stage"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelPointer}
        onPointerLeave={cancelPointer}
      >
        {visibleJobs.map(({ job, depth }) => (
          <div
            key={job.id}
            className={`daily-work-stack-card daily-work-stack-depth-${depth}`}
            aria-hidden={depth !== 0}
            style={{
              zIndex: MAX_VISIBLE_LAYERS - depth,
              pointerEvents: depth === 0 ? "auto" : "none",
            }}
          >
            {displayJob(job, depth !== 0)}
          </div>
        ))}

        {total > 1 && (
          <>
            <button
              type="button"
              className="daily-work-stack-arrow daily-work-stack-arrow-left"
              onClick={previous}
              aria-label="Previous work post"
            >
              <ChevronLeft size={21} />
            </button>

            <button
              type="button"
              className="daily-work-stack-arrow daily-work-stack-arrow-right"
              onClick={next}
              aria-label="Next work post"
            >
              <ChevronRight size={21} />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="daily-work-stack-footer">
          <div className="daily-work-stack-dots">
            {sortedJobs.map((job, index) => (
              <button
                key={job.id}
                type="button"
                className={
                  index === currentIndex
                    ? "daily-work-stack-dot active"
                    : "daily-work-stack-dot"
                }
                onClick={() => setCurrentIndex(index)}
                aria-label={`Show work post ${index + 1}`}
                aria-current={
                  index === currentIndex ? "true" : undefined
                }
              />
            ))}
          </div>

          <span>Swipe to explore</span>
        </div>
      )}
    </section>
  );
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function DailyWorkStackCarousel({
  jobs = [],
  renderCard,
}) {
  const userGroups = useMemo(
    () => groupJobsByUser(jobs),
    [jobs]
  );

  useEffect(() => {
    console.table(
      userGroups.map((group) => ({
        worker: group.posterName,
        workerId: group.key,
        numberOfPosts: group.jobs.length,
      }))
    );
  }, [userGroups]);

  if (!userGroups.length) return null;

  return (
    <div className="daily-work-stack-list">
      {userGroups.map((group) => (
        <UserDailyWorkCarousel
          key={group.key}
          group={group}
          renderCard={renderCard}
        />
      ))}
    </div>
  );
}
