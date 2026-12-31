
const express = require("express");

const { requireAuth, requireAdmin } = require("../middleware/auth");

const user = require("../controllers/userController");
const product = require("../controllers/productController");
const worker = require("../controllers/workerController");
const job = require("../controllers/jobController");
const offer = require("../controllers/offerController");
const message = require("../controllers/messageController");
const admin = require("../controllers/adminController");
const social = require("../controllers/socialController");
const feed = require("../controllers/feedController");
const search = require("../controllers/searchController");
const analytics = require("../controllers/analyticsController");
const alerts = require("../controllers/alertsController");
const portfolio = require("../controllers/portfolioController");
const username = require("../controllers/usernameController");
const photoPost = require("../controllers/photoPostController");
const photoInteraction = require("../controllers/photoInteractionController");
const hashtag = require("../controllers/hashtagController");

const router = express.Router();

// Public health endpoint
router.get("/health", (req, res) => {
    res.json({
        status: "ok",
        service: "EthioMarket API",
    });
});

// ── Public read routes (no auth required) ────────────────────────────────────

// Search — uses publicSupabase internally, available to anon users
router.get("/search", search.search);

// Portfolio public views
router.get("/portfolio/public/:userId", portfolio.getPortfolioProfile);
router.get("/portfolio/projects/:projectId", portfolio.getProject);

// USERNAME — public availability check (profiles/reserved reads only)
router.get("/username/:username/check", username.checkAvailability);

// PHOTOSCROLL — public reads (photo_posts / hashtags reads only)
router.get("/photoscroll/feed", feed.getPhotoScrollFeed);
router.get("/photoscroll/:postId", photoPost.getPost);
router.get("/photoscroll/:postId/comments", photoInteraction.listComments);
router.get("/users/:userId/photoscroll", photoPost.getUserPosts);

// HASHTAGS — public feeds and popular tag listing
router.get("/hashtag/:tag/feed", hashtag.getHashtagFeed);
router.get("/hashtags/popular", hashtag.getPopularHashtags);


// ── All routes below require authentication ───────────────────────────────────
router.use(requireAuth);

// USER
router.get("/users/me", user.getMyProfile);
router.patch("/users/me", user.updateMyProfile);
router.get("/users/notifications", user.getNotifications);

// PRODUCTS
router.get("/products", product.getProducts);
router.get("/products/:id", product.getProduct);
router.post("/products", product.createProduct);
router.patch("/products/:id", product.updateProduct);

// WORKERS AND SERVICES
router.get("/workers", worker.getWorkers);
router.get("/workers/:id", worker.getWorker);
router.post("/workers", worker.createWorkerProfile);
router.post("/workers/services", worker.createService);

// JOBS
router.get("/jobs", job.getJobs);
router.get("/jobs/:id", job.getJob);
router.post("/jobs", job.createJob);
router.patch("/jobs/:id", job.updateJob);

// JOB OFFERS
router.get("/jobs/:jobId/offers", offer.getOffers);
router.post("/jobs/:jobId/offers", offer.createOffer);
router.patch("/offers/:id", offer.updateOffer);

// MESSAGES
router.get("/conversations", message.getConversations);
router.get(
    "/conversations/:conversationId/messages",
    message.getMessages
);
router.post(
    "/conversations/:conversationId/messages",
    message.sendMessage
);

// FEED
router.get("/feed/following", feed.getFollowingFeed);

// SOCIAL — follows
router.post("/social/follows/:userId", social.follow);
router.delete("/social/follows/:userId", social.unfollow);
router.get("/social/follow-status/:userId", social.getFollowStatus);
router.get("/users/:userId/followers", social.getFollowers);
router.get("/users/:userId/following", social.getFollowing);
router.get("/users/:userId/follow-counts", social.getCounts);

// PORTFOLIO — authenticated management
router.get("/portfolio/profile", portfolio.getMyPortfolioProfile);
router.post("/portfolio/profile", portfolio.createPortfolioProfile);
router.patch("/portfolio/profile", portfolio.updatePortfolioProfile);
router.post("/portfolio/projects", portfolio.createProject);
router.get("/portfolio/projects/:projectId/admin", portfolio.getProjectAdmin);
router.patch("/portfolio/projects/:projectId", portfolio.updateProject);
router.patch("/portfolio/projects/:projectId/archive", portfolio.archiveProject);
router.post("/portfolio/projects/:projectId/images", portfolio.addProjectImages);
router.post("/portfolio/projects/:projectId/updates", portfolio.createProgressUpdate);

// ALERTS
router.get("/alerts", alerts.getAlerts);
router.post("/alerts", alerts.createAlert);
router.patch("/alerts/:id", alerts.updateAlert);
router.delete("/alerts/:id", alerts.deleteAlert);

// ANALYTICS
router.get("/analytics/summary", analytics.getSummary);
router.get("/analytics/items/:itemType/:itemId", analytics.getItemAnalytics);
router.get("/analytics/photo-creator", analytics.getPhotoCreatorAnalytics);

// USERNAME — authenticated claim
router.patch("/username/claim", username.claimUsername);

// PHOTOSCROLL — authenticated post management and interactions
router.get("/photoscroll/my/posts", photoPost.listOwnPosts);
router.post("/photoscroll", photoPost.createPost);
router.patch("/photoscroll/:postId", photoPost.updatePost);
router.delete("/photoscroll/:postId", photoPost.deletePost);
router.post("/photoscroll/:postId/comments", photoInteraction.addComment);
router.delete("/photoscroll/comments/:commentId", photoInteraction.deleteComment);
router.post("/photoscroll/:postId/save", photoInteraction.savePost);
router.delete("/photoscroll/:postId/save", photoInteraction.unsavePost);
router.post("/photoscroll/:postId/repost", photoInteraction.repostPost);
router.delete("/photoscroll/:postId/repost", photoInteraction.unrepostPost);
router.post("/photoscroll/:postId/report", photoInteraction.reportPost);
router.post("/photoscroll/:postId/feedback", photoInteraction.submitFeedback);


// ADMIN
router.use("/admin", requireAdmin);

router.get("/admin/dashboard", admin.getDashboard);
router.get("/admin/pending", admin.getPendingItems);
router.get("/admin/reports", admin.getReports);
router.patch("/admin/moderate/:id", admin.moderateItem);

module.exports = router;
