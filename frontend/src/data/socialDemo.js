export const demoPeople = [
    { id: "seller-1", name: "Addis Design & Build", username: "addisbuild", profession: "Construction", location: "Addis Ababa", followers: 2840, verified: true },
    { id: "seller-2", name: "Mekdes Furniture", username: "mekdes_home", profession: "Furniture seller", location: "Bahir Dar", followers: 1284, verified: true },
    { id: "worker-1", name: "Abel Tesfaye", username: "abel_craft", profession: "Interior painter", location: "Addis Ababa", followers: 932, verified: true },
    { id: "worker-2", name: "Selam Electric", username: "selam_electric", profession: "Electrician", location: "Adama", followers: 741, verified: false },
    { id: "org-1", name: "EthioTech Solutions", username: "ethiotech", profession: "Organization", location: "Addis Ababa", followers: 3500, verified: true },
];

export const demoFeed = [
    { id: "feed-1", type: "product", personId: "seller-2", title: "Handcrafted walnut dining table", description: "Made locally with solid wood and a protective natural finish.", location: "Bahir Dar", time: "12 minutes ago", likes: 48, views: 620, image: "" },
    { id: "feed-2", type: "worker", personId: "worker-1", title: "Completed apartment painting project", description: "Interior painting, color matching and finish cleanup completed in 4 days.", location: "Bole, Addis Ababa", time: "1 hour ago", likes: 76, views: 1180, image: "" },
    { id: "feed-3", type: "daily", personId: "seller-1", title: "Concrete finishing assistants needed", description: "Two-day residential project. Immediate start near Gofa.", location: "Gofa, Addis Ababa", time: "3 hours ago", likes: 21, views: 340, image: "" },
    { id: "feed-4", type: "organization", personId: "org-1", title: "Junior Business Analyst", description: "Applications are open for a full-time hybrid role.", location: "Addis Ababa", time: "Yesterday", likes: 95, views: 2100, image: "" },
];

export const demoNotifications = [
    { id: "n-1", type: "follow", title: "New follower", body: "Mekdes Furniture started following you.", unread: true, time: "Just now", actionUrl: "/following" },
    { id: "n-2", type: "like", title: "Your product received 12 likes", body: "Your marketplace listing is gaining attention.", unread: true, time: "18 minutes ago", actionUrl: "/account/products" },
    { id: "n-3", type: "job", title: "Recommended job alert", body: "A new construction assistant vacancy matches your preferences.", unread: true, time: "1 hour ago", actionUrl: "/job-alerts" },
    { id: "n-4", type: "message", title: "New message", body: "Abel Tesfaye sent you a project message.", unread: false, time: "Yesterday", actionUrl: "/messages" },
    { id: "n-5", type: "portfolio", title: "Portfolio update", body: "Selam Electric completed a new electrical installation.", unread: false, time: "2 days ago", actionUrl: "/workers" },
];

export const demoProjects = [
    { id: "project-1", title: "Modern apartment interior", status: "Completed", category: "Painting", location: "Kazanchis", cover: "", likes: 62, views: 840, description: "Full interior preparation, premium wall finish and decorative accents.", updates: 3 },
    { id: "project-2", title: "Office reception renovation", status: "Work in progress", category: "Interior finishing", location: "Bole", cover: "", likes: 31, views: 460, description: "Reception wall treatment and custom wall-panel installation.", updates: 2 },
    { id: "project-3", title: "Restaurant exterior repaint", status: "Planning", category: "Painting", location: "Adama", cover: "", likes: 18, views: 290, description: "Surface repair and weather-resistant exterior coating.", updates: 1 },
];

export const demoAlerts = [
    { id: "alert-1", name: "Construction jobs in Addis Ababa", profession: "Construction", location: "Addis Ababa", category: "Daily work", jobType: "Full-time / Contract", enabled: true },
    { id: "alert-2", name: "Electrician roles", profession: "Electrician", location: "Any location", category: "Organization jobs", jobType: "Full-time", enabled: false },
];
