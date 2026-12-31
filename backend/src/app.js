
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const apiRoutes = require("./routes");

const app = express();

app.disable("x-powered-by");

app.use(helmet());

const allowedOrigins = (process.env.FRONTEND_URL ||
    "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim());

app.use(
    cors({
        origin(origin, callback) {
            // Allow requests without an Origin header, such as local health checks.
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            return callback(new Error("Origin not allowed by CORS."));
        },
        methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

app.use(express.json({ limit: "1mb" }));

app.use(
    "/api",
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 200,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: {
            success: false,
            message: "Too many requests. Please try again later.",
        },
    })
);

app.use("/api", apiRoutes);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found.",
    });
});

// Central error handler
app.use((error, req, res, next) => {
    console.error("API error:", error.message || error);

    if (res.headersSent) {
        return next(error);
    }

    const status = Number(error.status) || 500;

    res.status(status).json({
        success: false,
        message:
            process.env.NODE_ENV === "production"
                ? "An unexpected server error occurred."
                : error.message || "Internal server error.",
    });
});

module.exports = app;
