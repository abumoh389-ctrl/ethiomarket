
import {
    createContext,
    useContext,
    useEffect,
    useState,
    useCallback,
} from "react";

import { supabase } from "../services/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [session, setSession] = useState(null);
    const [profile, setProfile] = useState(null);
    const [roles, setRoles] = useState([]);
    const [isActiveMember, setIsActiveMember] = useState(false);
    const [isGuest, setIsGuest] = useState(() =>
        window.sessionStorage.getItem("ethiomarket_guest") === "true"
    );
    const [loading, setLoading] = useState(true);

    // =====================================
    // RESET USER DATA
    // =====================================

    const resetUser = useCallback(() => {
        setUser(null);
        setSession(null);
        setProfile(null);
        setRoles([]);
        setIsActiveMember(false);
    }, []);

    const continueAsGuest = useCallback(() => {
        window.sessionStorage.setItem("ethiomarket_guest", "true");
        resetUser();
        setIsGuest(true);
    }, [resetUser]);

    const clearGuest = useCallback(() => {
        window.sessionStorage.removeItem("ethiomarket_guest");
        setIsGuest(false);
    }, []);

    // =====================================
    // LOAD USER, PROFILE, ROLES AND STATUS
    // =====================================

    const loadUser = useCallback(async (currentSession) => {
        if (!currentSession?.user) {
            resetUser();
            return;
        }

        const currentUser = currentSession.user;

        if (currentUser.is_anonymous) {
            resetUser();
            setIsGuest(true);
            return;
        }

        clearGuest();
        setUser(currentUser);
        setSession(currentSession);

        // Load profile
        const { data: profileData, error: profileError } =
            await supabase
                .from("profiles")
                .select("*")
                .eq("id", currentUser.id)
                .maybeSingle();

        if (profileError) {
            console.error(
                "Profile loading error:",
                profileError.message
            );
        }

        if (!profileData && !profileError) {
            const fullName =
                currentUser.user_metadata?.full_name ||
                currentUser.email?.split("@")[0] ||
                "EthioMarket member";

            const { data: createdProfile, error: createProfileError } =
                await supabase
                    .from("profiles")
                    .upsert(
                        {
                            id: currentUser.id,
                            full_name: fullName,
                        },
                        { onConflict: "id" }
                    )
                    .select("*")
                    .maybeSingle();

            if (createProfileError) {
                console.error("Profile creation error:", createProfileError.message);
            } else {
                setProfile(createdProfile || null);
            }
        } else {
            setProfile(profileData || null);
        }

        // Load user roles
        const { data: roleData, error: roleError } =
            await supabase
                .from("user_roles")
                .select("role")
                .eq("user_id", currentUser.id);

        if (roleError) {
            console.error(
                "Role loading error:",
                roleError.message
            );

            setRoles([]);
        } else {
            const userRoles = (roleData || []).map((item) =>
                String(item.role).toLowerCase()
            );

            setRoles(userRoles);
        }

        // Check active membership using database function
        const { data: memberData, error: memberError } =
            await supabase.rpc("is_active_member");

        if (memberError) {
            console.error(
                "Membership checking error:",
                memberError.message
            );

            setIsActiveMember(false);
        } else {
            setIsActiveMember(memberData === true);
        }

        console.log("Logged-in user:", currentUser.id);
        console.log("User roles:", roleData || []);
        console.log("Active member:", memberData);
    }, [clearGuest, resetUser]);

    // =====================================
    // REFRESH PROFILE AND MEMBERSHIP
    // =====================================

    const refreshProfile = useCallback(async () => {
        const {
            data: { user: currentUser },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!currentUser) {
            resetUser();
            return;
        }

        const { data: profileData, error: profileError } =
            await supabase
                .from("profiles")
                .select("*")
                .eq("id", currentUser.id)
                .maybeSingle();

        if (profileError) throw profileError;

        setProfile(profileData || null);

        const { data: memberData, error: memberError } =
            await supabase.rpc("is_active_member");

        if (memberError) throw memberError;

        setIsActiveMember(memberData === true);
    }, [resetUser]);

    // =====================================
    // SIGN OUT
    // =====================================

    const signOut = useCallback(async () => {
        clearGuest();

        const { error } = await supabase.auth.signOut();

        if (error) throw error;

        resetUser();
    }, [clearGuest, resetUser]);

    // =====================================
    // AUTHENTICATION INITIALIZATION
    // =====================================

    useEffect(() => {
        let mounted = true;

        async function initialize() {
            try {
                const {
                    data: { session: currentSession },
                    error,
                } = await supabase.auth.getSession();

                if (error) throw error;

                if (mounted) {
                    await loadUser(currentSession);
                }
            } catch (error) {
                console.error(
                    "Authentication initialization error:",
                    error.message
                );
            } finally {
                if (mounted) setLoading(false);
            }
        }

        initialize();

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange(
            (event, newSession) => {
                if (!mounted) return;

                Promise.resolve().then(async () => {
                    if (!mounted) return;

                    try {
                        await loadUser(newSession);
                    } catch (error) {
                        console.error(
                            "User loading error:",
                            error.message
                        );
                    } finally {
                        if (mounted) setLoading(false);
                    }
                });
            }
        );

        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [loadUser]);

    // =====================================
    // USER PERMISSIONS
    // =====================================

    const isAdmin = roles.includes("admin");

    const isStaff =
        roles.includes("admin") ||
        roles.includes("moderator") ||
        roles.includes("staff");

    const role = isAdmin
        ? "admin"
        : roles.includes("moderator")
            ? "moderator"
            : roles[0] || "member";

    // =====================================
    // SHARED AUTHENTICATION VALUES
    // =====================================

    const value = {
        user,
        session,
        profile,
        role,
        roles,
        loading,

        isAdmin,
        isStaff,
        isActiveMember,
        isGuest,

        continueAsGuest,
        clearGuest,
        refreshProfile,

        signOut,
        logout: signOut,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

// =====================================
// AUTHENTICATION HOOK
// =====================================

export function useAuthContext() {
    const context = useContext(AuthContext);

    if (!context) {
        throw new Error(
            "useAuthContext must be used inside AuthProvider."
        );
    }

    return context;
}

export function useAuth() {
    return useAuthContext();
}
