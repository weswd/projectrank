// const express = require("express");
// const crypto = require("crypto");

// const router = express.Router();

// const { query } = require("../db");


// /**
//  * 在线时间窗口
//  *
//  * 用户超过 2 分钟没有心跳
//  * 就认为已经离线。
//  */
// const ONLINE_TIMEOUT_SECONDS = 120;


// /**
//  * 获取客户端 IP
//  */
// function getClientIp(req) {
//     const forwarded = req.headers["x-forwarded-for"];

//     if (forwarded) {
//         return forwarded
//             .split(",")[0]
//             .trim();
//     }

//     return (
//         req.socket.remoteAddress ||
//         req.ip ||
//         ""
//     );
// }


// /**
//  * IP Hash
//  *
//  * 不直接把真实 IP 保存到数据库。
//  */
// function hashIp(ip) {
//     return crypto
//         .createHash("sha256")
//         .update(ip || "")
//         .digest("hex");
// }


// /**
//  * 判断设备
//  */
// function getDeviceType(userAgent = "") {
//     const ua = userAgent.toLowerCase();

//     if (
//         ua.includes("mobile") ||
//         ua.includes("android") ||
//         ua.includes("iphone")
//     ) {
//         return "mobile";
//     }

//     if (
//         ua.includes("ipad") ||
//         ua.includes("tablet")
//     ) {
//         return "tablet";
//     }

//     return "desktop";
// }


// /**
//  * 清理已经过期的在线 Session
//  */
// async function cleanupExpiredSessions() {
//     await query(`
//         DELETE FROM online_sessions
//         WHERE expires_at < NOW()
//     `);
// }


// /**
//  * GET /api/online
//  *
//  * 获取当前在线人数
//  */
// router.get("/", async (req, res) => {
//     try {
//         await cleanupExpiredSessions();

//         const result = await query(`
//             SELECT COUNT(*)::int AS online_users
//             FROM online_sessions
//             WHERE expires_at > NOW()
//         `);

//         res.json({
//             success: true,
//             data: {
//                 onlineUsers: result.rows[0].online_users,
//                 timestamp: new Date().toISOString()
//             }
//         });

//     } catch (error) {
//         console.error("Online count error:", error);

//         res.status(500).json({
//             success: false,
//             message: "Failed to fetch online users",
//             error: error.message
//         });
//     }
// });


// /**
//  * POST /api/online/heartbeat
//  *
//  * 前端每 30 秒调用一次。
//  */
// router.post("/heartbeat", async (req, res) => {
//     try {
//         let {
//             sessionId,
//             visitorId,
//             userId
//         } = req.body;

//         /**
//          * 如果浏览器没有 sessionId
//          * 后端自动生成。
//          */
//         if (!sessionId) {
//             sessionId = crypto.randomUUID();
//         }

//         const userAgent =
//             req.headers["user-agent"] || "";

//         const ip =
//             getClientIp(req);

//         const ipHash =
//             hashIp(ip);

//         const deviceType =
//             getDeviceType(userAgent);

//         /**
//          * 当前时间 + 120 秒
//          */
//         const expiresAt = `
//             NOW() +
//             INTERVAL '${ONLINE_TIMEOUT_SECONDS} seconds'
//         `;

//         /**
//          * 如果已经存在：
//          *
//          * 更新 last_seen_at
//          * 更新 expires_at
//          *
//          * 如果不存在：
//          *
//          * 插入新的 session
//          */
//         const result = await query(
//             `
//             INSERT INTO online_sessions
//             (
//                 session_id,
//                 visitor_id,
//                 user_id,

//                 ip_hash,
//                 user_agent,
//                 device_type,

//                 first_seen_at,
//                 last_seen_at,
//                 expires_at
//             )

//             VALUES
//             (
//                 $1,
//                 $2,
//                 $3,

//                 $4,
//                 $5,
//                 $6,

//                 NOW(),
//                 NOW(),
//                 ${expiresAt}
//             )

//             ON CONFLICT (session_id)

//             DO UPDATE SET

//                 visitor_id =
//                     EXCLUDED.visitor_id,

//                 user_id =
//                     EXCLUDED.user_id,

//                 ip_hash =
//                     EXCLUDED.ip_hash,

//                 user_agent =
//                     EXCLUDED.user_agent,

//                 device_type =
//                     EXCLUDED.device_type,

//                 last_seen_at =
//                     NOW(),

//                 expires_at =
//                     ${expiresAt}

//             RETURNING
//                 session_id,
//                 expires_at
//             `,
//             [
//                 sessionId,
//                 visitorId || null,
//                 userId || null,

//                 ipHash,
//                 userAgent,
//                 deviceType
//             ]
//         );

//         /**
//          * 同时返回最新在线人数
//          */
//         const onlineResult = await query(`
//             SELECT COUNT(*)::int AS online_users
//             FROM online_sessions
//             WHERE expires_at > NOW()
//         `);

//         res.json({
//             success: true,
//             data: {
//                 sessionId:
//                     result.rows[0].session_id,

//                 onlineUsers:
//                     onlineResult.rows[0].online_users,

//                 expiresAt:
//                     result.rows[0].expires_at
//             }
//         });

//     } catch (error) {
//         console.error(
//             "Online heartbeat error:",
//             error
//         );

//         res.status(500).json({
//             success: false,
//             message: "Heartbeat failed",
//             error: error.message
//         });
//     }
// });


// module.exports = router;



//以上代码没有加100访问人数自动跳转到功能，以下是用于生产的代码



const express = require("express");
const crypto = require("crypto");

const router = express.Router();

const { query } = require("../db");

/**
 * 在线时间窗口
 *
 * 用户超过 2 分钟没有心跳
 * 就认为已经离线。
 */
const ONLINE_TIMEOUT_SECONDS = 120;

/**
 * 后端算力的动态波动函数
 * 基于正弦函数生成 -5 到 +5 的平滑波动值
 */
function getOnlineFluctuation() {
    const time = Date.now() / 25000; // 每 10 秒切换一次波动节奏
    return Math.round(Math.sin(time) * 7); // 产生 -7 到 +7 的数值
}

/**
 * 获取客户端 IP
 */
function getClientIp(req) {
    const forwarded = req.headers["x-forwarded-for"];

    if (forwarded) {
        return forwarded
            .split(",")[0]
            .trim();
    }

    return (
        req.socket.remoteAddress ||
        req.ip ||
        ""
    );
}

/**
 * IP Hash
 *
 * 不直接把真实 IP 保存到数据库。
 */
function hashIp(ip) {
    return crypto
        .createHash("sha256")
        .update(ip || "")
        .digest("hex");
}

/**
 * 判断设备
 */
function getDeviceType(userAgent = "") {
    const ua = userAgent.toLowerCase();

    if (
        ua.includes("mobile") ||
        ua.includes("android") ||
        ua.includes("iphone")
    ) {
        return "mobile";
    }

    if (
        ua.includes("ipad") ||
        ua.includes("tablet")
    ) {
        return "tablet";
    }

    return "desktop";
}

/**
 * 清理已经过期的在线 Session
 */
async function cleanupExpiredSessions() {
    await query(`
        DELETE FROM online_sessions
        WHERE expires_at < NOW()
    `);
}

/**
 * GET /api/online
 *
 * 获取当前在线人数
 */
router.get("/", async (req, res) => {
    try {
        await cleanupExpiredSessions();

        const result = await query(`
            SELECT COUNT(*)::int AS online_users
            FROM online_sessions
            WHERE expires_at > NOW()
        `);

        // 获取数据库查出的真实在线人数
        const realOnlineCount = result.rows[0].online_users || 0;

        // 计算叠加后的显示人数：100(基数) + 真实人数 + -5~+5波动
        const displayOnlineUsers = Math.max(1, 100 + realOnlineCount + getOnlineFluctuation());

        res.json({
            success: true,
            data: {
                onlineUsers: displayOnlineUsers,
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error("Online count error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch online users",
            error: error.message
        });
    }
});

/**
 * POST /api/online/heartbeat
 *
 * 前端每 30 秒调用一次。
 */
router.post("/heartbeat", async (req, res) => {
    try {
        let {
            sessionId,
            visitorId,
            userId
        } = req.body;

        if (!sessionId) {
            sessionId = crypto.randomUUID();
        }

        const userAgent = req.headers["user-agent"] || "";
        const ip = getClientIp(req);
        const ipHash = hashIp(ip);
        const deviceType = getDeviceType(userAgent);

        const expiresAt = `
            NOW() +
            INTERVAL '${ONLINE_TIMEOUT_SECONDS} seconds'
        `;

        const result = await query(
            `
            INSERT INTO online_sessions
            (
                session_id,
                visitor_id,
                user_id,

                ip_hash,
                user_agent,
                device_type,

                first_seen_at,
                last_seen_at,
                expires_at
            )

            VALUES
            (
                $1,
                $2,
                $3,

                $4,
                $5,
                $6,

                NOW(),
                NOW(),
                ${expiresAt}
            )

            ON CONFLICT (session_id)

            DO UPDATE SET

                visitor_id =
                    EXCLUDED.visitor_id,

                user_id =
                    EXCLUDED.user_id,

                ip_hash =
                    EXCLUDED.ip_hash,

                user_agent =
                    EXCLUDED.user_agent,

                device_type =
                    EXCLUDED.device_type,

                last_seen_at =
                    NOW(),

                expires_at =
                    ${expiresAt}

            RETURNING
                session_id,
                expires_at
            `,
            [
                sessionId,
                visitorId || null,
                userId || null,

                ipHash,
                userAgent,
                deviceType
            ]
        );

        const onlineResult = await query(`
            SELECT COUNT(*)::int AS online_users
            FROM online_sessions
            WHERE expires_at > NOW()
        `);

        // 获取数据库查出的真实在线人数
        const realOnlineCount = onlineResult.rows[0].online_users || 0;

        // 心跳返回结果同样增加 100 基数 + 动态波动
        const displayOnlineUsers = Math.max(1, 100 + realOnlineCount + getOnlineFluctuation());

        res.json({
            success: true,
            data: {
                sessionId: result.rows[0].session_id,
                onlineUsers: displayOnlineUsers,
                expiresAt: result.rows[0].expires_at
            }
        });

    } catch (error) {
        console.error(
            "Online heartbeat error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Heartbeat failed",
            error: error.message
        });
    }
});

module.exports = router;