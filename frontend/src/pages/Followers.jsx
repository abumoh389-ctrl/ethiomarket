import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapPin, Search, ShieldCheck } from "lucide-react";

import useAuth from "../hooks/useAuth";
import { apiGet } from "../services/api";
import FollowButton from "../components/FollowButton";
import ProfileAvatar from "../components/ProfileAvatar";
import "./Followers.css";

/**
 * Followers & following directory.
 *
 * Lists are loaded from the backend follow endpoints, which already enforce
 * the target profile's visibility setting (private profiles yield an empty
 * list for other viewers). Requires: 9.4, 9.5.
 *
 * Guests are redirected to the login page with a return path.
 */
export default function Followers() {
    const { user, loading: authLoading, isGuest } = useAuth();
    const navigate = useNavigate();

    const [tab, setTab] = useState("followers");
    const [search, setSearch] = useState("");
    const [followers, setFollowers] = useState([]);
    const [following, setFollowing] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const redirectToLogin = useCallback(() => {
        navigate("/login", {
            state: {
                from: "/followers",
                message: "Sign in to see your followers and following.",
            },
        });
    }, [navigate]);

    const load = useCallback(async () => {
        if (!user?.id) return;

        setLoading(true);
        setError(null);

        try {
            const [followersResponse, followingResponse] = await Promise.all([
                apiGet(`/users/${user.id}/followers`),
                apiGet(`/users/${user.id}/following`),
            ]);

            setFollowers(Array.isArray(followersResponse?.data) ? followersResponse.data : []);
            setFollowing(Array.isArray(followingResponse?.data) ? followingResponse.data : []);
        } catch (requestError) {
            const message = String(requestError?.message || "Failed to load your network.");

            if (/log in|401/i.test(message)) {
                redirectToLogin();
                return;
            }

            setError(
                /42P01|does not exist|relation/i.test(message)
                    ? "Follow lists are awaiting database migration approval."
                    : message
            );
        } finally {
            setLoading(false);
        }
    }, [user, redirectToLogin]);

    useEffect(() => {
        if (authLoading) return;

        if (!user || isGuest) {
            redirectToLogin();
            return;
        }

        let cancelled = false;

        Promise.resolve().then(() => {
            if (!cancelled) load();
        });

        return () => {
            cancelled = true;
        };
    }, [authLoading, user, isGuest, load, redirectToLogin]);

    const people = useMemo(() => {
        const source = tab === "following" ? following : followers;
        const needle = search.trim().toLowerCase();

        if (!needle) return source;

        return source.filter((person) =>
            [person?.full_name, person?.bio, person?.region]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(needle)
        );
    }, [tab, search, followers, following]);

    function onFollowChange(person, isNowFollowing) {
        if (isNowFollowing) {
            setFollowing((current) =>
                current.some((entry) => entry.id === person.id)
                    ? current
                    : [...current, person]
            );
        } else {
            setFollowing((current) =>
                current.filter((entry) => entry.id !== person.id)
            );
        }
    }

    if (!authLoading && (!user || isGuest)) {
        return (
            <main className="followers-page">
                <header className="followers-header">
                    <div><span>COMMUNITY</span><h1>Followers & following</h1></div>
                </header>
                <div className="followers-empty">Redirecting you to sign in…</div>
            </main>
        );
    }

    return (
        <main className="followers-page">
            <header className="followers-header">
                <div><span>COMMUNITY</span><h1>Followers & following</h1></div>
                <div className="followers-search">
                    <Search size={17} />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search people"
                        aria-label="Search followers and following by name"
                    />
                </div>
            </header>

            <nav className="followers-tabs" aria-label="Follow lists">
                <button
                    type="button"
                    className={tab === "followers" ? "active" : ""}
                    onClick={() => setTab("followers")}
                >
                    Followers <span>{followers.length}</span>
                </button>
                <button
                    type="button"
                    className={tab === "following" ? "active" : ""}
                    onClick={() => setTab("following")}
                >
                    Following <span>{following.length}</span>
                </button>
            </nav>

            <section className="followers-list" aria-live="polite">
                {loading && <div className="followers-empty followers-loading">Loading your network…</div>}

                {!loading && error && (
                    <div className="followers-state followers-error">
                        <p>{error}</p>
                        <button type="button" onClick={load}>Try again</button>
                    </div>
                )}

                {!loading && !error && (
                    <>
                        {people.map((person) => (
                            <article className="follower-card" key={person.id}>
                                <ProfileAvatar
                                    name={person.full_name}
                                    avatarPath={person.avatar_path}
                                    className="follower-avatar-wrap"
                                />
                                <div className="follower-details">
                                    <h2>
                                        <Link to={`/profile/${person.id}`}>{person.full_name || "Marketplace member"}</Link>
                                        {person.is_verified && <ShieldCheck size={15} />}
                                    </h2>
                                    {person.bio && <p className="follower-bio">{person.bio}</p>}
                                    {person.region && (
                                        <span><MapPin size={13} />{person.region}</span>
                                    )}
                                </div>
                                <FollowButton
                                    followedId={person.id}
                                    compact
                                    onChange={(isNowFollowing) => onFollowChange(person, isNowFollowing)}
                                />
                            </article>
                        ))}

                        {people.length === 0 && search.trim() && (
                            <div className="followers-empty">No one matches “{search.trim()}”.</div>
                        )}

                        {people.length === 0 && !search.trim() && (
                            <div className="followers-empty">
                                {tab === "followers"
                                    ? "No followers yet. Publish products, services or portfolio work to attract your first followers."
                                    : "You are not following anyone yet. Explore sellers, workers and organizations to build your feed."}
                                <div className="followers-empty-actions">
                                    <Link to="/products">Browse products</Link>
                                    <Link to="/workers">Browse workers</Link>
                                    <Link to="/jobs">Browse daily work</Link>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </section>
        </main>
    );
}
