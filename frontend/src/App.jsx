
import { lazy, Suspense } from "react";

import {
    BrowserRouter,
    Routes,
    Route,
    Navigate,
    Outlet,
    useLocation,
} from "react-router-dom";

import useAuth from "./hooks/useAuth";

// ==========================================
// COMPONENTS
// ==========================================

import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import WorkerPortfolio from "./components/WorkerPortfolio";

// ==========================================
// MARKETPLACE PAGES
// ==========================================

import Home from "./pages/Home";
import PreviewPage from "./pages/PreviewPage";

import Products from "./pages/Products";
import ProductDetails from "./pages/jobs/ProductDetails";
import SellerProducts from "./pages/SellerProducts";
import MyProducts from "./pages/MyProducts";

import Workers from "./pages/Workers";
import WorkerDetails from "./pages/jobs/WorkerDetails";

import Jobs from "./pages/Jobs";

// ==========================================
// DAILY JOB DETAILS
// ==========================================

import DailyJobDetails from "./pages/jobs/DailyJobDetails";
import MyJobs from "./pages/MyJobs";

// ==========================================
// FORMAL ORGANIZATION JOB OPPORTUNITIES
// ==========================================

import JobOpportunities from "./pages/JobOpportunities";
import MyJobOpportunities from "./pages/MyJobOpportunities";
import PostJob from "./pages/PostJob";

// Individual organization job details
import OrganizationJobDetails from "./pages/jobs/JobDetails";

// ==========================================
// MY DAILY WORK
// ==========================================

import MyDailyWork from "./pages/MyDailyWork";

// ==========================================
// OTHER PAGES
// ==========================================

import Messages from "./pages/Messages";
import Profile from "./pages/Profile";
import PublicProfile from "./pages/PublicProfile";
import FollowingFeed from "./pages/FollowingFeed";
import Followers from "./pages/Followers";
import JobAlerts from "./pages/JobAlerts";
import PortfolioCreate from "./pages/PortfolioCreate";
import PortfolioProjectEdit from "./pages/PortfolioProjectEdit";

const PortfolioDiscovery = lazy(() => import("./pages/PortfolioDiscovery"));
const PortfolioProjectPage = lazy(() => import("./pages/jobs/PortfolioProjectPage"));

// PHOTOSCROLL PAGES (lazy-loaded)

const PhotoScrollPage = lazy(() => import("./pages/photoscroll/PhotoScrollPage"));
const PhotoPostDetail = lazy(() => import("./pages/photoscroll/PhotoPostDetail"));
const HashtagPage = lazy(() => import("./pages/photoscroll/HashtagPage"));
const PhotoScrollPublicProfile = lazy(() =>
    import("./pages/photoscroll/PhotoScrollPublicProfile")
);

import Favorites from "./pages/Favorites";
import Notifications from "./pages/Notifications";
import Settings from "./pages/Settings";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";

// ==========================================
// AUTHENTICATION
// ==========================================

import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";

// ==========================================
// ADMIN DASHBOARD
// ==========================================

import Admin from "./pages/Admin";

// ==========================================
// GLOBAL STYLES
// ==========================================

import "./App.css";
import "./styles/design-system.css";

// ==========================================
// LOADING SCREEN
// ==========================================

function LoadingScreen() {
    return (
        <div className="loading-screen">
            <div className="loader"></div>
            <p>Loading...</p>
        </div>
    );
}

// ==========================================
// PUBLIC MARKETPLACE LAYOUT
// ==========================================

function PublicLayout() {
    return (
        <div className="app-layout">

            <Navbar />

            <div className="app-body">

                <aside className="left-sidebar">
                    <Sidebar />
                </aside>

                <main className="main-content">
                    <Outlet />
                </main>

            </div>

        </div>
    );
}

// ==========================================
// ADMIN LAYOUT
// ==========================================

function AdminLayout() {
    return (
        <div className="admin-app-layout">
            <Outlet />
        </div>
    );
}

// ==========================================
// AUTHENTICATION LAYOUT
// ==========================================

function AuthLayout() {
    return <Outlet />;
}

// ==========================================
// PROTECTED ROUTES
// LOGIN REQUIRED
// ==========================================

function ProtectedRoute() {

    const { user, isGuest, loading } = useAuth();

    const location = useLocation();

    if (loading) {
        return <LoadingScreen />;
    }

    if (!user || isGuest) {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from: location.pathname + location.search,
                    message: isGuest
                        ? "Please sign in or create an account to use this feature."
                        : "Please sign in or create an account to continue.",
                }}
            />
        );
    }

    return <Outlet />;
}

// ==========================================
// ADMIN ACCESS CONTROL
// ==========================================

function AdminRoute() {

    const { isAdmin, loading } = useAuth();

    if (loading) {
        return <LoadingScreen />;
    }

    if (!isAdmin) {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
}

// ==========================================
// APPLICATION ROUTES
// ==========================================

function AppRoutes() {

    return (
        <Routes>

            {/* =====================================
                PUBLIC MARKETPLACE
                NO LOGIN REQUIRED
            ====================================== */}

            <Route element={<PublicLayout />}>

                {/* HOME */}

                <Route
                    path="/"
                    element={<Home />}
                />

                {/* PREVIEW (temporary, preview-only) */}

                <Route
                    path="/preview"
                    element={<PreviewPage />}
                />

                {/* =================================
                    PRODUCTS
                ================================== */}

                <Route
                    path="/products"
                    element={<Products />}
                />

                <Route
                    path="/products/:id"
                    element={<ProductDetails />}
                />

                {/* SELLER PRODUCTS */}

                <Route
                    path="/sellers/:sellerId/products"
                    element={<SellerProducts />}
                />

                {/* PUBLIC PROFILE */}

                <Route
                    path="/profile/:userId"
                    element={<PublicProfile />}
                />

                {/* =================================
                    WORKERS
                ================================== */}

                <Route
                    path="/workers"
                    element={<Workers />}
                />

                <Route
                    path="/workers/:id"
                    element={<WorkerDetails />}
                />

                <Route
                    path="/workers/:id/portfolio"
                    element={<WorkerPortfolio />}
                />

                {/* =================================
                    DAILY JOBS
                ================================== */}

                <Route
                    path="/jobs"
                    element={<Jobs />}
                />

                {/* DAILY JOB DETAILS */}

                <Route
                    path="/jobs/:id"
                    element={<DailyJobDetails />}
                />

                {/* =================================
                    FORMAL ORGANIZATION JOBS
                ================================== */}

                {/* Public list of approved vacancies */}

                <Route
                    path="/job-opportunities"
                    element={<JobOpportunities />}
                />

                {/* Individual organization vacancy */}

                <Route
                    path="/job-opportunities/:id"
                    element={<OrganizationJobDetails />}
                />

                <Route
                    path="/following"
                    element={<FollowingFeed />}
                />

                <Route
                    path="/followers"
                    element={<Followers />}
                />

                <Route
                    path="/job-alerts"
                    element={<JobAlerts />}
                />

                {/* =================================
                    PORTFOLIO DISCOVERY
                ================================== */}

                <Route
                    path="/portfolios"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <PortfolioDiscovery />
                        </Suspense>
                    }
                />

                <Route
                    path="/portfolio-projects/:projectId"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <PortfolioProjectPage />
                        </Suspense>
                    }
                />

                {/* =================================
                    PHOTOSCROLL (PUBLIC BROWSING)
                ================================== */}

                <Route
                    path="/photoscroll"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <PhotoScrollPage />
                        </Suspense>
                    }
                />

                <Route
                    path="/photoscroll/:postId"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <PhotoPostDetail />
                        </Suspense>
                    }
                />

                <Route
                    path="/hashtag/:tag"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <HashtagPage />
                        </Suspense>
                    }
                />

                <Route
                    path="/u/:username"
                    element={
                        <Suspense fallback={<LoadingScreen />}>
                            <PhotoScrollPublicProfile />
                        </Suspense>
                    }
                />

            </Route>

            {/* =====================================
                AUTHENTICATION
            ====================================== */}

            <Route element={<AuthLayout />}>

                <Route
                    path="/login"
                    element={<Login />}
                />

                <Route
                    path="/register"
                    element={<Register />}
                />

                <Route
                    path="/forgot-password"
                    element={<ForgotPassword />}
                />

                <Route
                    path="/reset-password"
                    element={<ResetPassword />}
                />

            </Route>

            {/* =====================================
                PROTECTED USER PAGES
                LOGIN REQUIRED
            ====================================== */}

            <Route element={<ProtectedRoute />}>

                <Route element={<PublicLayout />}>

                    {/* POST A JOB */}

                    <Route
                        path="/post-job"
                        element={<PostJob />}
                    />

                    {/* MESSAGES */}

                    <Route
                        path="/messages"
                        element={<Messages />}
                    />

                    {/* PERSONAL PROFILE */}

                    <Route
                        path="/profile"
                        element={<Profile />}
                    />

                    <Route
                        path="/portfolio/create"
                        element={<PortfolioCreate />}
                    />

                    <Route
                        path="/portfolio/edit/:projectId"
                        element={<PortfolioProjectEdit />}
                    />

                    {/* MY PRODUCTS */}

                    <Route
                        path="/account/products"
                        element={<MyProducts />}
                    />

                    {/* MY DAILY WORK */}

                    <Route
                        path="/account/daily-work"
                        element={<MyDailyWork />}
                    />

                    {/* MY DAILY JOBS */}

                    <Route
                        path="/account/jobs"
                        element={<MyJobs />}
                    />

                    {/* MY ORGANIZATION JOB OPPORTUNITIES */}

                    <Route
                        path="/account/job-opportunities"
                        element={<MyJobOpportunities />}
                    />

                    {/* FAVORITES */}

                    <Route
                        path="/account/favorites"
                        element={<Favorites />}
                    />

                    {/* REVIEWS */}

                    <Route
                        path="/account/reviews"
                        element={<Profile />}
                    />

                    {/* NOTIFICATIONS */}

                    <Route
                        path="/account/notifications"
                        element={<Notifications />}
                    />

                    {/* SETTINGS */}

                    <Route
                        path="/account/settings"
                        element={<Settings />}
                    />

                    {/* ANALYTICS DASHBOARD */}

                    <Route
                        path="/account/analytics"
                        element={<AnalyticsDashboard />}
                    />

                    {/* OLD SETTINGS URLS */}

                    <Route
                        path="/account/security"
                        element={
                            <Navigate
                                to="/account/settings"
                                replace
                            />
                        }
                    />

                    <Route
                        path="/account/preferences"
                        element={
                            <Navigate
                                to="/account/settings"
                                replace
                            />
                        }
                    />

                    <Route
                        path="/account/personal"
                        element={
                            <Navigate
                                to="/account/settings"
                                replace
                            />
                        }
                    />

                </Route>

            </Route>

            {/* =====================================
                ADMIN DASHBOARD
                ADMIN LOGIN REQUIRED
            ====================================== */}

            <Route element={<ProtectedRoute />}>

                <Route element={<AdminRoute />}>

                    <Route element={<AdminLayout />}>

                        <Route
                            path="/admin"
                            element={<Admin />}
                        />

                    </Route>

                </Route>

            </Route>

            {/* =====================================
                PAGE NOT FOUND
            ====================================== */}

            <Route
                path="*"
                element={<Navigate to="/" replace />}
            />

        </Routes>
    );
}

// ==========================================
// MAIN APP COMPONENT
// ==========================================

export default function App() {

    return (
        <BrowserRouter>
            <AppRoutes />
        </BrowserRouter>
    );
}
