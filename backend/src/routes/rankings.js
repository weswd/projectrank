


// const express = require("express");
// const router = express.Router();

// const { query } = require("../db");

// /**
//  * GET /api/rankings
//  *
//  * 参数：
//  * mode=funded|hot|clicks  排序模式
//  * category=AI|SaaS        根据分类名称/Slug/关键词进行筛选
//  * page=1
//  * limit=50
//  */
// router.get("/", async (req, res) => {
//     try {
//         const mode = String(req.query.mode || "funded").toLowerCase();
//         const categoryParam = req.query.category || req.query.keyword || req.query.tag || null;

//         const page = Math.max(parseInt(req.query.page || "1", 10), 1);
//         const requestedLimit = parseInt(req.query.limit || "50", 10);
//         const limit = Math.min(Math.max(requestedLimit, 1), 100);
//         const offset = (page - 1) * limit;

//         // 1. 动态构建 WHERE 条件与参数列表
//         const whereConditions = ["p.status = 'active'"];
//         const queryParams = [];

//         // 支持按分类名称或 Slug 进行精确/忽略大小写匹配
//         if (categoryParam && categoryParam.trim() !== '') {
//             queryParams.push(categoryParam.trim());
//             const paramIdx = queryParams.length;

//             // 使用 EXISTS 子查询：只保留关联了指定分类的项目
//             whereConditions.push(`
//                 EXISTS (
//                     SELECT 1 
//                     FROM project_categories pc_filter
//                     JOIN categories c_filter ON pc_filter.category_id = c_filter.id
//                     WHERE pc_filter.project_id = p.id
//                       AND c_filter.is_active = true
//                       AND (
//                           LOWER(c_filter.name) = LOWER($${paramIdx}) 
//                           OR LOWER(c_filter.slug) = LOWER($${paramIdx})
//                       )
//                 )
//             `);
//         }

//         const whereClause = whereConditions.join(" AND ");

//         // 2. 计算总数 (带有分类过滤条件)
//         const countQuery = `
//             SELECT COUNT(*)::int AS total
//             FROM projects p
//             WHERE ${whereClause}
//         `;
//         const countResult = await query(countQuery, queryParams);
//         const total = countResult.rows[0].total;
//         const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

//         // 3. 确定排序逻辑
//         let orderBy;
//         switch (mode) {
//             case "hot":
//                 orderBy = `p.hot_score DESC, p.total_clicks DESC, p.current_bid DESC, p.created_at DESC`;
//                 break;
//             case "clicks":
//                 orderBy = `p.total_clicks DESC, p.current_bid DESC, p.created_at DESC`;
//                 break;
//             case "funded":
//             default:
//                 orderBy = `p.total_funded DESC, p.current_bid DESC, p.created_at DESC`;
//                 break;
//         }

//         // 4. 查询项目列表及其完整分类（保留项目绑定的所有 Tag，不因筛选而减少）
//         const dataQueryParams = [...queryParams, limit, offset];
//         const limitIdx = queryParams.length + 1;
//         const offsetIdx = queryParams.length + 2;

//         const dataQuery = `
//             SELECT
//                 p.id,
//                 p.user_id,
//                 p.name,
//                 p.url,
//                 p.domain,

//                 p.logo_url,
//                 p.favicon_url,
//                 p.logo_source,
//                 p.logo_updated_at,

//                 p.description,
//                 p.status,

//                 p.total_clicks,
//                 p.total_views,

//                 p.total_funded,
//                 p.current_bid,

//                 p.ranking_score,
//                 p.hot_score,

//                 p.last_payment_at,
//                 p.last_click_at,

//                 p.created_at,
//                 p.updated_at,

//                 -- 聚合返回详细分类对象列表
//                 COALESCE(
//                     json_agg(
//                         json_build_object(
//                             'id', c.id,
//                             'name', c.name,
//                             'slug', c.slug
//                         )
//                     ) FILTER (WHERE c.id IS NOT NULL),
//                     '[]'::json
//                 ) AS categories,

//                 -- 聚合返回分类名称字符串数组 (便于前端渲染标签)
//                 COALESCE(
//                     json_agg(c.name) FILTER (WHERE c.name IS NOT NULL),
//                     '[]'::json
//                 ) AS keywords

//             FROM projects p
//             LEFT JOIN project_categories pc ON p.id = pc.project_id
//             LEFT JOIN categories c ON pc.category_id = c.id AND c.is_active = true

//             WHERE ${whereClause}

//             GROUP BY p.id
//             ORDER BY ${orderBy}

//             LIMIT $${limitIdx}
//             OFFSET $${offsetIdx}
//         `;

//         const result = await query(dataQuery, dataQueryParams);

//         return res.json({
//             success: true,
//             data: {
//                 mode,
//                 category: categoryParam || null,
//                 page,
//                 limit,
//                 total,
//                 totalPages,
//                 items: result.rows
//             }
//         });

//     } catch (error) {
//         console.error("Ranking API error:", error);
//         return res.status(500).json({
//             success: false,
//             message: "Failed to fetch rankings",
//             error: error.message
//         });
//     }
// });

// module.exports = router;




const express = require("express");
const router = express.Router();

const { query } = require("../db");

/**
 * GET /api/rankings
 *
 * 参数：
 * mode=funded|hot|clicks|recommended|free  排序与榜单模式
 * category=AI|SaaS        根据分类名称/Slug/关键词进行筛选
 * page=1
 * limit=50
 */
router.get("/", async (req, res) => {
    try {
        const mode = String(req.query.mode || "funded").toLowerCase();
        const categoryParam = req.query.category || req.query.keyword || req.query.tag || null;

        const page = Math.max(parseInt(req.query.page || "1", 10), 1);
        const requestedLimit = parseInt(req.query.limit || "50", 10);
        const limit = Math.min(Math.max(requestedLimit, 1), 100);
        const offset = (page - 1) * limit;

        // 1. 动态构建 WHERE 条件
        const whereConditions = ["p.status = 'active'"];
        const queryParams = [];

        // 榜单模式分支条件拦截
        if (mode === "recommended") {
            // 官方推荐：仅查 is_recommended 为 true 的项目
            whereConditions.push("p.is_recommended = true");
        } else if (mode === "free") {
            // 免费榜：仅查资助金额为 0 的项目
            whereConditions.push("COALESCE(p.total_funded, 0) = 0");
        } else if (mode === "funded") {
            // 金额榜：过滤掉未付费/免费的项目，仅展示 total_funded > 0
            whereConditions.push("COALESCE(p.total_funded, 0) > 0");
        }

        // 支持分类筛选
        if (categoryParam && categoryParam.trim() !== '') {
            queryParams.push(categoryParam.trim());
            const paramIdx = queryParams.length;

            whereConditions.push(`
                EXISTS (
                    SELECT 1 
                    FROM project_categories pc_filter
                    JOIN categories c_filter ON pc_filter.category_id = c_filter.id
                    WHERE pc_filter.project_id = p.id
                      AND c_filter.is_active = true
                      AND (
                          LOWER(c_filter.name) = LOWER($${paramIdx}) 
                          OR LOWER(c_filter.slug) = LOWER($${paramIdx})
                      )
                )
            `);
        }

        const whereClause = whereConditions.join(" AND ");

        // 2. 计算准确的总数
        const countQuery = `
            SELECT COUNT(*)::int AS total
            FROM projects p
            WHERE ${whereClause}
        `;
        const countResult = await query(countQuery, queryParams);
        const total = countResult.rows[0].total;
        const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

        // 3. 确定排序逻辑
        let orderBy;
        switch (mode) {
            case "recommended":
                orderBy = `p.ranking_score DESC, p.last_payment_at DESC, p.created_at DESC`;
                break;
            case "hot":
                orderBy = `p.hot_score DESC, p.total_clicks DESC, p.current_bid DESC, p.created_at DESC`;
                break;
            case "clicks":
                orderBy = `p.total_clicks DESC, p.current_bid DESC, p.created_at DESC`;
                break;
            case "free":
                orderBy = `p.created_at DESC`;
                break;
            case "funded":
            default:
                orderBy = `p.total_funded DESC, p.current_bid DESC, p.created_at DESC`;
                break;
        }

        // 4. 执行 SQL 查询
        const limitIdx = queryParams.length + 1;
        const offsetIdx = queryParams.length + 2;
        const dataQueryParams = [...queryParams, limit, offset];

        const dataQuery = `
            SELECT
                p.id,
                p.user_id,
                p.name,
                p.url,
                p.domain,

                p.logo_url,
                p.favicon_url,
                p.logo_source,
                p.logo_updated_at,

                p.description,
                p.status,

                p.total_clicks,
                p.total_views,

                p.total_funded,
                p.current_bid,

                p.is_recommended,
                p.is_paid,

                p.ranking_score,
                p.hot_score,

                p.last_payment_at,
                p.last_click_at,

                p.created_at,
                p.updated_at,

                COALESCE(
                    json_agg(
                        json_build_object(
                            'id', c.id,
                            'name', c.name,
                            'slug', c.slug
                        )
                    ) FILTER (WHERE c.id IS NOT NULL),
                    '[]'::json
                ) AS categories,

                COALESCE(
                    json_agg(c.name) FILTER (WHERE c.name IS NOT NULL),
                    '[]'::json
                ) AS keywords

            FROM projects p
            LEFT JOIN project_categories pc ON p.id = pc.project_id
            LEFT JOIN categories c ON pc.category_id = c.id AND c.is_active = true

            WHERE ${whereClause}

            GROUP BY p.id
            ORDER BY ${orderBy}

            LIMIT $${limitIdx}
            OFFSET $${offsetIdx}
        `;

        const result = await query(dataQuery, dataQueryParams);

        return res.json({
            success: true,
            data: {
                mode,
                category: categoryParam || null,
                page,
                limit,
                total,
                totalPages,
                items: result.rows
            }
        });

    } catch (error) {
        console.error("Ranking API error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch rankings",
            error: error.message
        });
    }
});

module.exports = router;