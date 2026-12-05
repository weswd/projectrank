// const express = require("express");
// const router = express.Router();

// const { query } = require("../db");


// /*
// |--------------------------------------------------------------------------
// | GET /api/stats
// |--------------------------------------------------------------------------
// |
// | 首页：
// |
// | Online
// | Total Clicks
// | Total Funded
// |
// |--------------------------------------------------------------------------
// */

// router.get("/", async (req, res) => {

//     try {

//         /*
//          * 总点击量
//          */
//         const clicksResult = await query(
//             `
//             SELECT
//                 COALESCE(
//                     SUM(click_count),
//                     0
//                 ) AS total_clicks

//             FROM projects

//             WHERE status = 'active'
//             `
//         );


//         /*
//          * 总充值金额
//          */
//         const fundedResult = await query(
//             `
//             SELECT
//                 COALESCE(
//                     SUM(total_funded),
//                     0
//                 ) AS total_funded

//             FROM projects

//             WHERE status = 'active'
//             `
//         );


//         /*
//          * 在线人数
//          *
//          * 当前只统计 active session
//          *
//          * 后续会增加 heartbeat
//          */
//         const onlineResult = await query(
//             `
//             SELECT
//                 COUNT(*) AS online_users

//             FROM online_sessions

//             WHERE
//                 last_seen_at >
//                 NOW() - INTERVAL '5 minutes'
//             `
//         );


//         res.json({

//             success: true,

//             data: {

//                 onlineUsers:
//                     Number(
//                         onlineResult.rows[0]
//                             .online_users
//                     ),

//                 totalClicks:
//                     Number(
//                         clicksResult.rows[0]
//                             .total_clicks
//                     ),

//                 totalFunded:
//                     Number(
//                         fundedResult.rows[0]
//                             .total_funded
//                     )

//             }

//         });

//     } catch (error) {

//         console.error(
//             "GET /api/stats error:",
//             error
//         );

//         res.status(500).json({

//             success: false,

//             message:
//                 "Failed to fetch statistics",

//             error:
//                 error.message

//         });

//     }

// });


// module.exports = router;



const express = require("express");
const router = express.Router();
const { query } = require("../db");

router.get("/", async (req, res) => {
    try {
        const clicksResult = await query(
            `SELECT COALESCE(SUM(total_clicks), 0) AS total_clicks FROM projects WHERE status = 'active'`
        );

        const fundedResult = await query(
            `SELECT COALESCE(SUM(total_funded), 0) AS total_funded FROM projects WHERE status = 'active'`
        );

        const onlineResult = await query(
            `SELECT COUNT(*)::int AS online_users FROM online_sessions WHERE expires_at > NOW()`
        );

        res.json({
            success: true,
            data: {
                onlineUsers: Number(onlineResult.rows[0].online_users),
                totalClicks: Number(clicksResult.rows[0].total_clicks),
                totalFunded: Number(fundedResult.rows[0].total_funded)
            }
        });
    } catch (error) {
        console.error("GET /api/stats error:", error);
        res.status(500).json({ success: false, message: "Failed to fetch statistics", error: error.message });
    }
});

module.exports = router;