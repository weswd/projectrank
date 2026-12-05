require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");

const { testDatabase } = require("./db");

const rankingsRouter = require("./routes/rankings");
const projectsRouter = require("./routes/projects");
const onlineRouter = require("./routes/online");
const statsRouter = require("./routes/stats");
const paymentsRouter = require("./routes/payments"); // 确保 routes/payments.js 文件已存在

const app = express();

const PORT = process.env.PORT || 3000;

// ================================
// Middleware
// ================================

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({ extended: true }));

// ================================
// Frontend
// ================================

// 前端静态文件目录
const publicPath = path.join(__dirname, "../../public");

app.use(express.static(publicPath));

// ================================
// Health
// ================================

app.get("/api/health", async (req, res) => {
    try {
        const db = await testDatabase();

        res.json({
            success: true,
            message: "ProjectRank API is running",
            database: db.database,
            serverTime: db.time
        });
    } catch (error) {
        console.error("Health check error:", error);

        res.status(500).json({
            success: false,
            message: "Database connection failed",
            error: error.message
        });
    }
});

// ================================
// API Routes
// ================================

app.use("/api/rankings", rankingsRouter);

app.use("/api/projects", projectsRouter);

app.use("/api/online", onlineRouter);

app.use("/api/stats", statsRouter);

app.use("/api/payments", paymentsRouter); // 👈 必须加这行！

// ================================
// Root
// ================================

app.get("/", (req, res) => {
    res.sendFile(path.join(publicPath, "index.html"));
});

// ================================
// API 404
// ================================

app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found",
        path: req.path
    });
});

// ================================
// General 404
// ================================

app.use((req, res) => {
    res.status(404).send("Page not found");
});

// ================================
// Error Handler
// ================================

app.use((err, req, res, next) => {
    console.error("Server error:", err);

    res.status(500).json({
        success: false,
        message: "Internal server error",
        error: err.message
    });
});

// ================================
// Start Server
// ================================

async function startServer() {
    try {
        const db = await testDatabase();

        console.log("");
        console.log("=================================");
        console.log("🚀 ProjectRank Backend Started");
        console.log("=================================");
        console.log(`Server: http://localhost:${PORT}`);
        console.log(`Health: http://localhost:${PORT}/api/health`);
        console.log(`Rankings: http://localhost:${PORT}/api/rankings`);
        console.log(`Projects: http://localhost:${PORT}/api/projects`);
        console.log(`Online: http://localhost:${PORT}/api/online`);
        console.log(`Frontend: http://localhost:${PORT}/`);
        console.log(`Database: ${db.database}`);
        console.log("=================================");
        console.log("");

        app.listen(PORT, () => {
            console.log(`✅ Server listening on port ${PORT}`);
        });

    } catch (error) {
        console.error("❌ Failed to start server");
        console.error(error);
        process.exit(1);
    }
}

startServer();