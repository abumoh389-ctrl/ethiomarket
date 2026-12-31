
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
    Building2,
    Layers3,
    RotateCcw,
} from "lucide-react";

import OrganizationJobCard from "./OrganizationJobCard";
import "./OrganizationJobCarousel.css";

/* ==========================================
   GET POST CREATION TIME
========================================== */

function getCreatedTime(job) {
    const time = new Date(job?.created_at || 0).getTime();

    return Number.isFinite(time) ? time : 0;
}

/* ==========================================
   SORT POSTS NEWEST FIRST
========================================== */

function sortAllJobs(jobs) {
    return [...jobs].sort(
        (a, b) => getCreatedTime(b) - getCreatedTime(a)
    );
}

/* ==========================================
   GROUP POSTS BY PUBLISHER

   ONE USER = ONE TINDER CAROUSEL

   Maximum 50 displayed posts per publisher.
========================================== */

function groupJobsByPublisher(jobs) {
    const groups = new Map();

    jobs.forEach((job) => {
        const publisherId = job?.publisher_id;

        const groupKey = publisherId
            ? `publisher-${publisherId}`
            : `unassigned-${job?.id}`;

        if (!groups.has(groupKey)) {
            groups.set(groupKey, {
                key: groupKey,
                publisherId: publisherId || null,

                organizationName:
                    job?.organization_name?.trim() ||
                    "Organization",

                jobs: [],
            });
        }

        groups.get(groupKey).jobs.push(job);
    });

    const result = Array.from(groups.values()).map((group) => {
        const sortedJobs = sortAllJobs(group.jobs);

        return {
            ...group,
            jobs: sortedJobs.slice(0, 50),
        };
    });

    // Organization with newest announcement appears first.

    result.sort((a, b) => {
        return (
            getCreatedTime(b.jobs[0]) -
            getCreatedTime(a.jobs[0])
        );
    });

    return result;
}

/* ==========================================
   ORGANIZATION HEADER
========================================== */

function OrganizationGroupHeader({ group, total }) {
    return (
        <div className="organization-stack-heading">

            <div className="organization-stack-identity">

                <div className="organization-stack-icon">
                    <Building2 size={21} />
                </div>

                <div className="organization-stack-title">

                    <h3>{group.organizationName}</h3>

                    <p>
                        {total === 1
                            ? "1 announcement"
                            : `${total} announcements`}
                    </p>

                </div>

            </div>

            <div
                className="organization-stack-count"
                title={`${total} of 50 announcements`}
            >
                <Layers3 size={15} />

                <span>
                    {total}/50
                </span>

            </div>

        </div>
    );
}

/* ==========================================
   SINGLE ORGANIZATION TINDER CAROUSEL

   Each publisher has independent:
   - Active card
   - Automatic sliding
   - Previous and next controls
   - Swipe interaction
   - Position indicators
========================================== */

function OrganizationGroupCarousel({ group }) {
    const allJobs = group.jobs || [];

    const [activeIndex, setActiveIndex] = useState(0);
    const [dragX, setDragX] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [exitDirection, setExitDirection] = useState(0);

    const pointerStart = useRef(null);
    const animationLock = useRef(false);
    const animationTimer = useRef(null);

    const total = allJobs.length;

    /* ======================================
       KEEP ACTIVE INDEX VALID
    ====================================== */

    useEffect(() => {
        setActiveIndex((current) => {
            return total > 0
                ? Math.min(current, total - 1)
                : 0;
        });
    }, [total]);

    /* ======================================
       CURRENT AND PREVIEW CARDS
    ====================================== */

    const activeJob = allJobs[activeIndex];

    const nextIndex =
        total > 1
            ? (activeIndex + 1) % total
            : 0;

    const thirdIndex =
        total > 2
            ? (activeIndex + 2) % total
            : 0;

    /* ======================================
       MOVE TO NEXT OR PREVIOUS POST
    ====================================== */

    const moveCard = useCallback(
        (direction) => {
            if (total <= 1 || animationLock.current) {
                return;
            }

            animationLock.current = true;

            setIsDragging(false);
            setDragX(0);
            setExitDirection(direction);

            animationTimer.current = setTimeout(() => {
                setActiveIndex((current) => {
                    if (direction < 0) {
                        return (current + 1) % total;
                    }

                    return (current - 1 + total) % total;
                });

                setExitDirection(0);
                animationLock.current = false;
                animationTimer.current = null;

            }, 420);
        },
        [total]
    );

    const goNext = useCallback(() => {
        moveCard(-1);
    }, [moveCard]);

    const goPrevious = useCallback(() => {
        moveCard(1);
    }, [moveCard]);

    /* ======================================
       RETURN TO NEWEST ANNOUNCEMENT
    ====================================== */

    const goToFirst = () => {
        if (animationTimer.current) {
            clearTimeout(animationTimer.current);
            animationTimer.current = null;
        }

        animationLock.current = false;
        pointerStart.current = null;

        setActiveIndex(0);
        setDragX(0);
        setExitDirection(0);
        setIsDragging(false);
    };

    /* ======================================
       AUTOMATIC MOVEMENT EVERY 5 SECONDS
       EACH USER HAS AN INDEPENDENT TIMER
    ====================================== */

    useEffect(() => {
        if (total <= 1 || isPaused) {
            return;
        }

        const interval = setInterval(() => {
            moveCard(-1);
        }, 5000);

        return () => clearInterval(interval);

    }, [total, isPaused, moveCard]);

    /* ======================================
       CLEANUP TIMERS
    ====================================== */

    useEffect(() => {
        return () => {
            if (animationTimer.current) {
                clearTimeout(animationTimer.current);
            }
        };
    }, []);

    /* ======================================
       POINTER DRAG START
    ====================================== */

    const handlePointerDown = (event) => {
        if (total <= 1 || animationLock.current) {
            return;
        }

        if (
            event.target.closest(
                "button, a, input, textarea, select"
            )
        ) {
            return;
        }

        pointerStart.current = {
            x: event.clientX,
            y: event.clientY,
        };

        setIsPaused(true);
        setIsDragging(true);

        event.currentTarget.setPointerCapture?.(
            event.pointerId
        );
    };

    /* ======================================
       POINTER DRAG MOVEMENT
    ====================================== */

    const handlePointerMove = (event) => {
        if (!pointerStart.current) {
            return;
        }

        const deltaX =
            event.clientX - pointerStart.current.x;

        const deltaY =
            event.clientY - pointerStart.current.y;

        // Preserve normal vertical page scrolling.

        if (Math.abs(deltaY) > Math.abs(deltaX) * 1.2) {
            return;
        }

        setDragX(deltaX);
    };

    /* ======================================
       POINTER DRAG END
    ====================================== */

    const handlePointerUp = () => {
        if (!pointerStart.current) {
            return;
        }

        const distance = dragX;

        pointerStart.current = null;
        setIsDragging(false);

        if (distance < -90) {
            goNext();
        } else if (distance > 90) {
            goPrevious();
        } else {
            setDragX(0);
        }

        setIsPaused(false);
    };

    /* ======================================
       POINTER CANCEL
    ====================================== */

    const handlePointerCancel = () => {
        pointerStart.current = null;

        setIsDragging(false);
        setDragX(0);
        setIsPaused(false);
    };

    /* ======================================
       CARD ANIMATION
    ====================================== */

    const rotation = Math.max(
        -12,
        Math.min(12, dragX / 22)
    );

    const activeStyle = {
        transform: exitDirection
            ? `translateX(${exitDirection * 120}%) rotate(${exitDirection * 18}deg)`
            : `translateX(${dragX}px) rotate(${rotation}deg)`,

        transition: isDragging
            ? "none"
            : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
    };

    if (!total) {
        return null;
    }

    /* ======================================
       RENDER ONE USER'S TINDER CAROUSEL
    ====================================== */

    return (
        <section
            className="organization-stack-section"
            data-publisher-id={group.publisherId || ""}
        >

            {/* ORGANIZATION HEADER */}

            <OrganizationGroupHeader
                group={group}
                total={total}
            />

            {/* ==================================
                TINDER STACK STAGE
            ================================== */}

            <div
                className={`organization-tinder-stage ${isDragging ? "is-dragging" : ""
                    }`}

                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}

                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}

                onFocusCapture={() => setIsPaused(true)}

                onBlurCapture={(event) => {
                    if (
                        !event.currentTarget.contains(
                            event.relatedTarget
                        )
                    ) {
                        setIsPaused(false);
                    }
                }}
            >

                {/* THIRD CARD */}

                {total > 2 && (
                    <div
                        className="organization-tinder-card organization-tinder-third"
                        aria-hidden="true"
                    >
                        <OrganizationJobCard
                            job={allJobs[thirdIndex]}
                        />
                    </div>
                )}

                {/* SECOND CARD */}

                {total > 1 && (
                    <div
                        className="organization-tinder-card organization-tinder-second"
                        aria-hidden="true"
                    >
                        <OrganizationJobCard
                            job={allJobs[nextIndex]}
                        />
                    </div>
                )}

                {/* FRONT CARD */}

                <div
                    className="organization-tinder-card organization-tinder-active"
                    style={activeStyle}
                >
                    <OrganizationJobCard
                        key={activeJob.id}
                        job={activeJob}
                    />
                </div>

            </div>

            {/* ==================================
                NAVIGATION CONTROLS
            ================================== */}

            {total > 1 && (
                <div className="organization-tinder-controls">

                    <button
                        type="button"
                        className="organization-tinder-button organization-tinder-previous"
                        onClick={goPrevious}
                        aria-label="Previous announcement"
                        title="Previous announcement"
                    >
                        <ChevronLeft size={23} />
                    </button>

                    <button
                        type="button"
                        className="organization-tinder-reset"
                        onClick={goToFirst}
                        aria-label="Return to newest announcement"
                        title="Return to newest announcement"
                    >
                        <RotateCcw size={17} />
                    </button>

                    <button
                        type="button"
                        className="organization-tinder-button organization-tinder-next"
                        onClick={goNext}
                        aria-label="Next announcement"
                        title="Next announcement"
                    >
                        <ChevronRight size={23} />
                    </button>

                </div>
            )}

            {/* ==================================
                POST POSITION INDICATORS
            ================================== */}

            {total > 1 && (
                <div className="organization-tinder-indicators">

                    {allJobs.map((job, index) => (
                        <button
                            key={job.id}
                            type="button"
                            className={
                                index === activeIndex
                                    ? "active"
                                    : ""
                            }

                            onClick={() => {
                                if (animationTimer.current) {
                                    clearTimeout(animationTimer.current);
                                    animationTimer.current = null;
                                }

                                animationLock.current = false;
                                pointerStart.current = null;

                                setActiveIndex(index);
                                setDragX(0);
                                setExitDirection(0);
                                setIsDragging(false);
                            }}

                            aria-label={`Show announcement ${index + 1}`}

                            aria-current={
                                index === activeIndex
                                    ? "true"
                                    : undefined
                            }
                        />
                    ))}

                </div>
            )}

            {/* SWIPE HINT */}

            {total > 1 && (
                <p className="organization-tinder-hint">
                    Automatically moving every 5 seconds · Swipe to explore
                </p>
            )}

        </section>
    );
}

/* ==========================================
   MAIN ORGANIZATION JOB CAROUSEL

   Groups all announcements by publisher.
   Every user receives an independent Tinder
   carousel arranged by the supplied CSS.
========================================== */

export default function OrganizationJobCarousel({
    jobs = [],
}) {

    /* ======================================
       SORT AND GROUP ALL ANNOUNCEMENTS
    ====================================== */

    const organizationGroups = useMemo(() => {
        const validJobs = Array.isArray(jobs)
            ? jobs.filter((job) => job && job.id)
            : [];

        const sortedJobs = sortAllJobs(validJobs);

        return groupJobsByPublisher(sortedJobs);

    }, [jobs]);

    /* ======================================
       EMPTY STATE
    ====================================== */

    if (organizationGroups.length === 0) {
        return null;
    }

    /* ======================================
       RENDER ALL USERS

       CSS controls horizontal desktop layout.
       Each group has its own Tinder carousel.
    ====================================== */

    return (
        <div className="organization-job-carousels">

            {organizationGroups.map((group) => (
                <OrganizationGroupCarousel
                    key={group.key}
                    group={group}
                />
            ))}

        </div>
    );
}
