/** @vitest-environment jsdom
 *
 * NotificationList (Notifications page) tests
 *
 * Requirements: 11.3, 11.4, 11.6
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ---- Sample data ---------------------------------------------------------

const sampleNotifications = [
    {
        id: "n1",
        user_id: "user1",
        title: "Someone liked your product",
        body: "Alice liked your product listing.",
        is_read: false,
        category: "like",
        created_at: new Date().toISOString(),
    },
    {
        id: "n2",
        user_id: "user1",
        title: "New follower",
        body: "Bob started following you.",
        is_read: false,
        category: "follow",
        created_at: new Date().toISOString(),
    },
    {
        id: "n3",
        user_id: "user1",
        title: "Job alert match",
        body: "A new job matches your alert.",
        is_read: true,
        category: "job",
        created_at: new Date().toISOString(),
    },
];

// ---- Mocks ---------------------------------------------------------------

const mockMarkAllRead = vi.fn().mockResolvedValue(undefined);
const mockMarkRead = vi.fn().mockResolvedValue(undefined);
const mockRefresh = vi.fn().mockResolvedValue(undefined);

vi.mock("../../hooks/useRealtimeNotifications", () => ({
    default: () => ({
        notifications: sampleNotifications,
        unread: 2,
        loading: false,
        refresh: mockRefresh,
        markRead: mockMarkRead,
        markAllRead: mockMarkAllRead,
    }),
}));

vi.mock("../../hooks/useAuth", () => ({
    default: () => ({ user: { id: "user1" }, isGuest: false }),
}));

// CSS stubs for the page
vi.mock("../../pages/Notifications.css", () => ({}));

// Supabase stub for deleteNotification
vi.mock("../../services/supabase", () => ({
    supabase: {
        from: () => ({
            delete: () => ({
                eq: () => ({ error: null }),
            }),
        }),
    },
}));

// react-router-dom stub
const mockNavigate = vi.fn();
vi.mock("react-router-dom", () => ({
    useNavigate: () => mockNavigate,
}));

// date-fns stub
vi.mock("date-fns", () => ({
    formatDistanceToNow: () => "just now",
}));

// ---- Import after mocks --------------------------------------------------
import Notifications from "../../pages/Notifications";

// ---- Tests ---------------------------------------------------------------

beforeEach(() => {
    mockMarkAllRead.mockReset();
    mockMarkRead.mockReset();
    mockNavigate.mockReset();
});

describe("Notifications page", () => {
    it("renders the unread count badge (2)", () => {
        render(<Notifications />);
        // The unread count appears in the summary card and in the tab
        const twos = screen.getAllByText("2");
        expect(twos.length).toBeGreaterThanOrEqual(1);
    });

    it("Mark all as read button is present and calls markAllRead when clicked", () => {
        render(<Notifications />);
        const btn = screen.getByRole("button", { name: /mark all as read/i });
        expect(btn).toBeTruthy();
        fireEvent.click(btn);
        expect(mockMarkAllRead).toHaveBeenCalledOnce();
    });

    it("Unread tab is active by default and shows only unread notifications", () => {
        render(<Notifications />);
        // Default tab is "unread", so only n1 and n2 (is_read: false) should show
        expect(screen.getByText("Someone liked your product")).toBeTruthy();
        expect(screen.getByText("New follower")).toBeTruthy();
        // n3 is read and should not be visible in unread tab
        expect(screen.queryByText("Job alert match")).toBeNull();
    });

    it("All tab shows all notifications including read ones", () => {
        render(<Notifications />);
        // Click the All tab
        const allTab = screen.getByRole("button", { name: /^all$/i });
        fireEvent.click(allTab);
        expect(screen.getByText("Job alert match")).toBeTruthy();
    });

    it("renders empty state when no notifications match the filter", () => {
        // This test switches to All tab with no items by using a category filter
        // that matches nothing
        render(<Notifications />);
        // Click "All" tab first
        const allTab = screen.getByRole("button", { name: /^all$/i });
        fireEvent.click(allTab);

        // With all 3 notifications showing, switch to unread tab
        // and apply a filter category that has no unread items (job=read only)
        const unreadTab = screen.getByRole("button", { name: /^unread/i });
        fireEvent.click(unreadTab);

        // The Job category filter chip — click it to filter for job notifications
        // n3 is job but is_read=true, so the unread+job combo should give empty state
        // Category filter buttons are rendered as styled buttons with text "Job"
        const jobChip = screen.getByText("Job");
        fireEvent.click(jobChip);

        // Should show empty state
        expect(screen.getByText("All caught up!")).toBeTruthy();
    });
});

describe("Notifications page – empty state", () => {
    it("renders empty state message when notifications array is empty", async () => {
        // Override the hook to return empty notifications
        vi.doMock("../../hooks/useRealtimeNotifications", () => ({
            default: () => ({
                notifications: [],
                unread: 0,
                loading: false,
                refresh: mockRefresh,
                markRead: mockMarkRead,
                markAllRead: mockMarkAllRead,
            }),
        }));

        // Re-import with the new mock
        const { default: NotificationsEmpty } = await import(
            "../../pages/Notifications"
        );
        render(<NotificationsEmpty />);

        // "All caught up!" appears in the unread tab's empty state
        expect(screen.getByText("All caught up!")).toBeTruthy();
    });
});
