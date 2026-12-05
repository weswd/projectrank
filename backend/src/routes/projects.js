

// // routes/projects.js
// // 这个文件负责：
// // 1. 获取项目列表与详情
// // 2. 创建项目（支持免费/付费提交全流程事务：自动查找或创建 User，写入 Project、Bid、Payment）
// // 3. 更新项目字段
// // 4. 管理员设置/取消官方推荐状态
// // 5. 自动解析 URL 域名与生成 Favicon
// // 6. 处理项目点击递增

// const express = require("express");
// const router = express.Router();

// const { query, pool } = require("../db");

// /**
//  * 从 URL 获取 domain
//  */
// function getDomain(url) {
//     try {
//         const normalized = url.startsWith("http")
//             ? url
//             : `https://${url}`;

//         const parsed = new URL(normalized);

//         return parsed.hostname
//             .replace(/^www\./, "")
//             .toLowerCase();

//     } catch (error) {
//         return null;
//     }
// }

// /**
//  * 标准化 URL
//  */
// function normalizeUrl(url) {
//     if (!url) return null;

//     const value = String(url).trim();

//     if (
//         value.startsWith("http://") ||
//         value.startsWith("https://")
//     ) {
//         return value;
//     }

//     return `https://${value}`;
// }

// /**
//  * 获取 favicon
//  */
// function getFaviconUrl(domain) {
//     if (!domain) return null;

//     return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
// }

// /**
//  * GET /api/rankings (或 /api/projects)
//  * 获取排行榜列表（支持各种榜单模式与关键词搜索）
//  */
// router.get("/rankings", async (req, res) => {
//     try {
//         const page = Math.max(parseInt(req.query.page || "1", 10), 1);
//         const limit = Math.min(Math.max(parseInt(req.query.limit || "50", 10), 1), 100);
//         const offset = (page - 1) * limit;

//         const mode = req.query.mode || "funded"; // funded | hot | recommended | free
//         const kw1 = (req.query.kw1 || "").trim();

//         const queryParams = [];
//         const whereConditions = ["status = 'active'"];

//         // 1. 根据榜单模式过滤（关键点：免费榜过滤掉 total_funded > 0 的项目）
//         if (mode === "free") {
//             whereConditions.push("COALESCE(total_funded, 0) = 0");
//         } else if (mode === "recommended") {
//             whereConditions.push("is_recommended = true");
//         }

//         // 2. 根据关键词搜索过滤 (匹配名称、域名、简介及分类标签)
//         if (kw1) {
//             queryParams.push(`%${kw1}%`);
//             const paramIdx = queryParams.length;
//             whereConditions.push(`(
//                 name ILIKE $${paramIdx} OR 
//                 domain ILIKE $${paramIdx} OR 
//                 description ILIKE $${paramIdx} OR 
//                 $${paramIdx} = ANY(categories)
//             )`);
//         }

//         const whereClause = whereConditions.length > 0
//             ? "WHERE " + whereConditions.join(" AND ")
//             : "";

//         // 3. 各种榜单模式的排序规则
//         let orderByClause = "ORDER BY total_funded DESC, created_at DESC";
//         if (mode === "hot") {
//             orderByClause = "ORDER BY total_clicks DESC, created_at DESC";
//         } else if (mode === "free") {
//             orderByClause = "ORDER BY created_at DESC";
//         } else if (mode === "recommended") {
//             orderByClause = "ORDER BY is_recommended DESC, ranking_score DESC, created_at DESC";
//         }

//         // 4. 获取筛选后的总记录数
//         const countResult = await query(
//             `SELECT COUNT(*)::int AS total FROM projects ${whereClause}`,
//             queryParams
//         );
//         const total = countResult.rows[0]?.total || 0;

//         // 5. 分页获取符合条件的数据集
//         const limitIdx = queryParams.length + 1;
//         const offsetIdx = queryParams.length + 2;
//         queryParams.push(limit, offset);

//         const result = await query(
//             `
//             SELECT
//                 id,
//                 user_id,
//                 name,
//                 url,
//                 domain,
//                 logo_url,
//                 favicon_url,
//                 description,
//                 status,
//                 COALESCE(categories, ARRAY['SaaS']::varchar[]) AS categories,
//                 total_clicks,
//                 total_views,
//                 total_funded,
//                 current_bid,
//                 is_recommended,
//                 is_paid,
//                 last_payment_at,
//                 created_at
//             FROM projects
//             ${whereClause}
//             ${orderByClause}
//             LIMIT $${limitIdx}
//             OFFSET $${offsetIdx}
//             `,
//             queryParams
//         );

//         res.json({
//             success: true,
//             data: {
//                 page,
//                 limit,
//                 total,
//                 totalPages: total === 0 ? 0 : Math.ceil(total / limit),
//                 items: result.rows
//             }
//         });

//     } catch (error) {
//         console.error("Rankings GET error:", error);
//         res.status(500).json({
//             success: false,
//             message: "Failed to fetch rankings",
//             error: error.message
//         });
//     }
// });

// /**
//  * GET /api/projects
//  * 获取项目列表（支持关键词搜索与标签返回）
//  */
// router.get("/", async (req, res) => {
//     try {
//         const page = Math.max(parseInt(req.query.page || "1", 10), 1);
//         const limit = Math.min(Math.max(parseInt(req.query.limit || "50", 10), 1), 100);
//         const offset = (page - 1) * limit;

//         // 获取搜索关键词（前端发送的 kw1 参数）
//         const kw1 = (req.query.kw1 || "").trim();

//         let whereClause = "WHERE 1=1";
//         const queryParams = [];

//         // 支持关键词筛选
//         if (kw1) {
//             queryParams.push(`%${kw1}%`);
//             const paramIdx = queryParams.length;

//             // 在名称、域名、描述或标签中匹配关键词
//             whereClause += ` AND (
//                 name ILIKE $${paramIdx} OR 
//                 domain ILIKE $${paramIdx} OR 
//                 description ILIKE $${paramIdx} OR
//                 $${paramIdx} = ANY(categories)
//             )`;
//         }

//         // 查询符合条件的总数
//         const countResult = await query(
//             `SELECT COUNT(*)::int AS total FROM projects ${whereClause}`,
//             queryParams
//         );
//         const total = countResult.rows[0].total;

//         // 分页查询数据（确保将 categories / tags 字段查询出来）
//         const limitIdx = queryParams.length + 1;
//         const offsetIdx = queryParams.length + 2;
//         queryParams.push(limit, offset);

//         // GET / 接口中的主数据查询 SQL 替换为：
//         const result = await query(
//             `
//     SELECT
//         p.id,
//         p.user_id,
//         p.name,
//         p.url,
//         p.domain,
//         p.logo_url,
//         p.favicon_url,
//         p.logo_source,
//         p.logo_updated_at,
//         p.description,
//         p.status,
//         p.total_clicks,
//         p.total_views,
//         p.total_funded,
//         p.current_bid,
//         p.is_recommended,
//         p.is_paid,
//         p.ranking_score,
//         p.hot_score,
//         p.last_payment_at,
//         p.last_click_at,
//         p.created_at,
//         p.updated_at,
//         COALESCE(
//             ARRAY_AGG(c.name) FILTER (WHERE c.name IS NOT NULL),
//             ARRAY[]::varchar[]
//         ) AS categories
//     FROM projects p
//     LEFT JOIN project_categories pc ON p.id = pc.project_id
//     LEFT JOIN categories c ON pc.category_id = c.id
//     ${whereClause.replace(/WHERE 1=1/, "WHERE 1=1")} -- 如果有筛选条件
//     GROUP BY p.id
//     ORDER BY p.created_at DESC
//     LIMIT $${limitIdx}
//     OFFSET $${offsetIdx}
//     `,
//             queryParams
//         );

//         res.json({
//             success: true,
//             data: {
//                 page,
//                 limit,
//                 total,
//                 totalPages: total === 0 ? 0 : Math.ceil(total / limit),
//                 items: result.rows
//             }
//         });

//     } catch (error) {
//         console.error("Projects GET error:", error);
//         res.status(500).json({
//             success: false,
//             message: "Failed to fetch projects",
//             error: error.message
//         });
//     }
// });


// /**
//  * GET /api/projects/keywords
//  * 获取预设/热门关键词列表
//  */
// /**
//  * GET /api/projects/keywords
//  * 从数据库 categories 表动态获取已启用的分类名称列表
//  */
// router.get("/keywords", async (req, res) => {
//     try {
//         const sql = `
//             SELECT name 
//             FROM public.categories 
//             WHERE is_active = true 
//             ORDER BY sort_order ASC, created_at DESC
//         `;

//         // 使用项目统一封装的 query 方法执行 SQL 查询
//         const result = await query(sql);

//         // 将查询到的结果对象数组提取为纯字符串数组: ["AI", "SaaS", "Productivity", ...]
//         const keywords = result.rows.map(row => row.name);

//         res.json({
//             success: true,
//             data: keywords
//         });
//     } catch (error) {
//         console.error("Fetch categories from database error:", error);
//         res.status(500).json({
//             success: false,
//             message: "Failed to fetch keywords",
//             error: error.message
//         });
//     }
// });

// /**
//  * GET /api/projects/:id
//  * 获取单个项目详情（关联获取分类列表）
//  */
// router.get("/:id", async (req, res) => {
//     try {
//         const result = await query(
//             `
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
//                 p.is_recommended,
//                 p.is_paid,
//                 p.ranking_score,
//                 p.hot_score,
//                 p.last_payment_at,
//                 p.last_click_at,
//                 p.created_at,
//                 p.updated_at,
//                 -- 核心逻辑：联表将关联的 categories 聚集为字符串数组，若无分类则给默认空数组 []
//                 COALESCE(
//                     ARRAY_AGG(c.name) FILTER (WHERE c.name IS NOT NULL),
//                     ARRAY[]::varchar[]
//                 ) AS categories
//             FROM projects p
//             LEFT JOIN project_categories pc ON p.id = pc.project_id
//             LEFT JOIN categories c ON pc.category_id = c.id
//             WHERE p.id = $1
//             GROUP BY p.id
//             `,
//             [req.params.id]
//         );

//         if (result.rows.length === 0) {
//             return res.status(404).json({
//                 success: false,
//                 message: "Project not found"
//             });
//         }

//         res.json({
//             success: true,
//             data: result.rows[0]
//         });

//     } catch (error) {
//         console.error("Project detail error:", error);
//         res.status(500).json({
//             success: false,
//             message: "Failed to fetch project",
//             error: error.message
//         });
//     }
// });




// /**
//  * POST /api/projects
//  * 创建/提交项目 (包含完整数据库事务)
//  */
// router.post("/", async (req, res) => {
//     const client = await pool.connect();

//     try {
//         const {
//             email,
//             userId: inputUserId,
//             name,
//             url,
//             description,
//             isPaid,
//             amount,
//             provider = "paypal",
//             keywords,
//             categories
//         } = req.body;

//         if (!url) {
//             return res.status(400).json({ success: false, message: "url is required" });
//         }

//         if (!email && !inputUserId) {
//             return res.status(400).json({ success: false, message: "email or userId is required" });
//         }

//         const normalizedUrl = normalizeUrl(url);
//         const domain = getDomain(normalizedUrl);

//         if (!domain) {
//             return res.status(400).json({ success: false, message: "Invalid URL" });
//         }

//         const projectName = (name && name.trim()) ? name.trim() : domain;
//         const faviconUrl = getFaviconUrl(domain);

//         const bidAmount = isPaid ? (parseFloat(amount) || 0) : 0;
//         const isPaidBool = Boolean(isPaid && bidAmount > 0);

//         // 1. 解析并清洗关键词数组（兼容字符串、对象数组、逗号分隔符等多种前端格式）
//         let rawCategories = categories || keywords || [];
//         if (typeof rawCategories === "string") {
//             try {
//                 rawCategories = JSON.parse(rawCategories);
//             } catch (e) {
//                 rawCategories = rawCategories.split(",");
//             }
//         }

//         const categoriesArr = Array.from(
//             new Set(
//                 (Array.isArray(rawCategories) ? rawCategories : [])
//                     .map(item => (typeof item === "object" && item !== null ? item.name || item.value : item))
//                     .map(item => String(item || "").trim())
//                     .filter(Boolean)
//             )
//         );

//         await client.query("BEGIN");

//         // 2. 查/写 public.categories 表，确保拿到每一个分类的 category_id
//         const categoryIds = [];
//         for (const categoryName of categoriesArr) {
//             // 先查询是否存在
//             let catSelect = await client.query(
//                 `SELECT id FROM public.categories WHERE name = $1`,
//                 [categoryName]
//             );

//             let catId;
//             if (catSelect.rows.length > 0) {
//                 catId = catSelect.rows[0].id;
//             } else {
//                 // 不存在则插入新分类
//                 const slug = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
//                 const catInsert = await client.query(
//                     `
//                     INSERT INTO public.categories (name, slug, is_active)
//                     VALUES ($1, $2, true)
//                     RETURNING id
//                     `,
//                     [categoryName, slug || categoryName.toLowerCase()]
//                 );
//                 catId = catInsert.rows[0].id;
//             }

//             if (catId) {
//                 categoryIds.push(catId);
//             }
//         }

//         // 3. 处理或查找 User
//         let userId = inputUserId;
//         if (!userId && email) {
//             const userCheck = await client.query(
//                 `SELECT id FROM users WHERE email = $1`,
//                 [email.trim().toLowerCase()]
//             );

//             if (userCheck.rows.length > 0) {
//                 userId = userCheck.rows[0].id;
//             } else {
//                 const newUser = await client.query(
//                     `INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id`,
//                     [email.trim().toLowerCase(), email.split("@")[0]]
//                 );
//                 userId = newUser.rows[0].id;
//             }
//         }

//         const lastPaymentAt = isPaidBool ? new Date() : null;

//         // 4. 写入 projects 表
//         const projectResult = await client.query(
//             `
//             INSERT INTO projects
//             (
//                 user_id, name, url, domain,
//                 logo_url, favicon_url, logo_source,
//                 description, status,
//                 current_bid, total_funded, is_paid, is_recommended, last_payment_at
//             )
//             VALUES
//             (
//                 $1, $2, $3, $4,
//                 $5, $5, 'favicon',
//                 $6, 'active',
//                 $7, $7, $8, false, $9
//             )
//             RETURNING
//                 id, user_id, name, url, domain,
//                 logo_url, favicon_url, logo_source,
//                 description, status,
//                 total_clicks, total_views, total_funded, current_bid,
//                 is_recommended, is_paid,
//                 ranking_score, hot_score,
//                 created_at, updated_at
//             `,
//             [
//                 userId,
//                 projectName,
//                 normalizedUrl,
//                 domain,
//                 faviconUrl,
//                 description || null,
//                 bidAmount,
//                 isPaidBool,
//                 lastPaymentAt
//             ]
//         );

//         const newProject = projectResult.rows[0];

//         // 5. 写入 public.project_categories 中间表
//         if (categoryIds.length > 0) {
//             for (const catId of categoryIds) {
//                 await client.query(
//                     `
//                     INSERT INTO public.project_categories (project_id, category_id)
//                     VALUES ($1, $2)
//                     ON CONFLICT DO NOTHING
//                     `,
//                     [newProject.id, catId]
//                 );
//             }
//         }

//         // 6. 处理付费逻辑
//         if (isPaidBool) {
//             const bidResult = await client.query(
//                 `
//                 INSERT INTO bids (project_id, user_id, amount, status)
//                 VALUES ($1, $2, $3, 'active')
//                 RETURNING id
//                 `,
//                 [newProject.id, userId, bidAmount]
//             );

//             await client.query(
//                 `
//                 INSERT INTO payments (
//                     project_id, user_id, bid_id, provider, amount, status, paid_at
//                 )
//                 VALUES ($1, $2, $3, $4, $5, 'completed', NOW())
//                 `,
//                 [newProject.id, userId, bidResult.rows[0].id, provider, bidAmount]
//             );
//         }

//         await client.query("COMMIT");

//         // 绑定返回数据
//         newProject.categories = categoriesArr;

//         res.status(201).json({
//             success: true,
//             message: "Project created successfully",
//             data: newProject
//         });

//     } catch (error) {
//         await client.query("ROLLBACK");
//         console.error("Project create transaction error:", error.message, error.stack);

//         if (error.code === "23505") {
//             return res.status(409).json({ success: false, message: "Project URL already exists" });
//         }

//         res.status(500).json({
//             success: false,
//             message: "Failed to create project",
//             error: error.message
//         });
//     } finally {
//         client.release();
//     }
// });





// /**
//  * PATCH /api/projects/:id
//  * 修改项目属性
//  */
// router.patch("/:id", async (req, res) => {
//     try {
//         const {
//             name,
//             url,
//             description,
//             status,
//             isRecommended,
//             isPaid
//         } = req.body;

//         const fields = [];
//         const values = [];
//         let index = 1;

//         if (name !== undefined) {
//             fields.push(`name = $${index++}`);
//             values.push(name.trim());
//         }

//         if (description !== undefined) {
//             fields.push(`description = $${index++}`);
//             values.push(description);
//         }

//         if (status !== undefined) {
//             fields.push(`status = $${index++}`);
//             values.push(status);
//         }

//         if (isRecommended !== undefined) {
//             fields.push(`is_recommended = $${index++}`);
//             values.push(Boolean(isRecommended));
//         }

//         if (isPaid !== undefined) {
//             fields.push(`is_paid = $${index++}`);
//             values.push(Boolean(isPaid));
//         }

//         if (url !== undefined) {
//             const normalizedUrl = normalizeUrl(url);
//             const domain = getDomain(normalizedUrl);

//             if (!domain) {
//                 return res.status(400).json({
//                     success: false,
//                     message: "Invalid URL"
//                 });
//             }

//             const faviconUrl = getFaviconUrl(domain);

//             fields.push(`url = $${index++}`);
//             values.push(normalizedUrl);

//             fields.push(`domain = $${index++}`);
//             values.push(domain);

//             fields.push(`logo_url = $${index++}`);
//             values.push(faviconUrl);

//             fields.push(`favicon_url = $${index++}`);
//             values.push(faviconUrl);

//             fields.push(`logo_source = $${index++}`);
//             values.push("favicon");

//             fields.push(`logo_updated_at = NOW()`);
//         }

//         if (fields.length === 0) {
//             return res.status(400).json({
//                 success: false,
//                 message: "No fields to update"
//             });
//         }

//         fields.push(`updated_at = NOW()`);
//         values.push(req.params.id);

//         const result = await query(
//             `
//             UPDATE projects
//             SET ${fields.join(", ")}
//             WHERE id = $${index}
//             RETURNING
//                 id, user_id, name, url, domain,
//                 logo_url, favicon_url, logo_source,
//                 description, status,
//                 total_clicks, total_views, total_funded, current_bid,
//                 is_recommended, is_paid,
//                 ranking_score, hot_score,
//                 created_at, updated_at
//             `,
//             values
//         );

//         if (result.rows.length === 0) {
//             return res.status(404).json({
//                 success: false,
//                 message: "Project not found"
//             });
//         }

//         res.json({
//             success: true,
//             message: "Project updated successfully",
//             data: result.rows[0]
//         });

//     } catch (error) {
//         console.error("Project update error:", error);

//         res.status(500).json({
//             success: false,
//             message: "Failed to update project",
//             error: error.message
//         });
//     }
// });

// /**
//  * PATCH /api/projects/:id/recommend
//  * 管理员快速设置/取消官方推荐
//  */
// router.patch("/:id/recommend", async (req, res) => {
//     try {
//         const { isRecommended } = req.body;

//         const result = await query(
//             `
//             UPDATE projects
//             SET is_recommended = $1, updated_at = NOW()
//             WHERE id = $2
//             RETURNING id, name, is_recommended
//             `,
//             [Boolean(isRecommended), req.params.id]
//         );

//         if (result.rows.length === 0) {
//             return res.status(404).json({
//                 success: false,
//                 message: "Project not found"
//             });
//         }

//         res.json({
//             success: true,
//             message: "Project recommendation status updated",
//             data: result.rows[0]
//         });

//     } catch (error) {
//         console.error("Recommend status update error:", error);
//         res.status(500).json({
//             success: false,
//             message: "Failed to update recommendation status",
//             error: error.message
//         });
//     }
// });

// /**
//  * POST /api/projects/:id/click
//  * 递增项目点击量
//  */
// router.post("/:id/click", async (req, res, next) => {
//     const projectId = req.params.id;

//     try {
//         const result = await query(
//             `UPDATE projects 
//              SET total_clicks = COALESCE(total_clicks, 0) + 1,
//                  last_click_at = NOW()
//              WHERE id = $1 AND status = 'active' 
//              RETURNING id, total_clicks`,
//             [projectId]
//         );

//         if (result.rows.length === 0) {
//             return res.status(404).json({
//                 success: false,
//                 message: "Project not found or inactive"
//             });
//         }

//         const updatedProject = result.rows[0];

//         return res.json({
//             success: true,
//             data: {
//                 id: updatedProject.id,
//                 clicks: updatedProject.total_clicks
//             }
//         });
//     } catch (error) {
//         console.error("Click update error:", error);
//         next(error);
//     }
// });

// module.exports = router;




// routes/projects.js
// 职责：
// 1. 获取项目列表与详情 (包含 Categories 联表聚合)
// 2. 创建项目 (事务：User -> Project -> Categories -> Bids & Payments)
// 3. 更新项目字段 (支持增删改查分类关联)
// 4. 管理员设置/取消官方推荐状态
// 5. 自动解析 URL 域名与生成 Favicon
// 6. 处理项目点击递增

const express = require("express");
const router = express.Router();

const { query, pool } = require("../db");

/**
 * 从 URL 获取 domain
 */
function getDomain(url) {
    try {
        const normalized = url.startsWith("http") ? url : `https://${url}`;
        const parsed = new URL(normalized);
        return parsed.hostname.replace(/^www\./, "").toLowerCase();
    } catch (error) {
        return null;
    }
}

/**
 * 标准化 URL
 */
function normalizeUrl(url) {
    if (!url) return null;
    const value = String(url).trim();
    if (value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }
    return `https://${value}`;
}

/**
 * 获取 favicon
 */
function getFaviconUrl(domain) {
    if (!domain) return null;
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
}

/**
 * 工具函数：清洗/提取分类名称数组
 */
function parseCategoriesInput(categories, keywords) {
    let raw = categories || keywords || [];
    if (typeof raw === "string") {
        try {
            raw = JSON.parse(raw);
        } catch (e) {
            raw = raw.split(",");
        }
    }
    return Array.from(
        new Set(
            (Array.isArray(raw) ? raw : [])
                .map(item => (typeof item === "object" && item !== null ? item.name || item.value : item))
                .map(item => String(item || "").trim())
                .filter(Boolean)
        )
    );
}

/**
 * 工具函数：确保 Categories 存在并返回 category_id 数组 (须在 Client 事务中运行)
 */
async function syncCategoryIds(client, categoryNames) {
    const categoryIds = [];
    for (const name of categoryNames) {
        let catSelect = await client.query(
            `SELECT id FROM public.categories WHERE name = $1`,
            [name]
        );

        let catId;
        if (catSelect.rows.length > 0) {
            catId = catSelect.rows[0].id;
        } else {
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
            const catInsert = await client.query(
                `
                INSERT INTO public.categories (name, slug, is_active)
                VALUES ($1, $2, true)
                RETURNING id
                `,
                [name, slug || name.toLowerCase()]
            );
            catId = catInsert.rows[0].id;
        }
        if (catId) categoryIds.push(catId);
    }
    return categoryIds;
}

/**
 * GET /api/projects/rankings (或 /api/projects)
 * 获取排行榜列表（支持各种榜单模式与关键词搜索）
 */
router.get("/rankings", async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page || "1", 10), 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit || "50", 10), 1), 100);
        const offset = (page - 1) * limit;

        const mode = req.query.mode || "funded"; // funded | hot | recommended | free
        const kw1 = (req.query.kw1 || "").trim();

        const queryParams = [];
        const whereConditions = ["p.status = 'active'"];

        if (mode === "free") {
            whereConditions.push("COALESCE(p.total_funded, 0) = 0");
        } else if (mode === "recommended") {
            whereConditions.push("p.is_recommended = true");
        }

        let joinClause = "";
        if (kw1) {
            queryParams.push(`%${kw1}%`);
            const paramIdx = queryParams.length;

            // 联表匹配项目基本字段或对应的分类名称
            whereConditions.push(`(
                p.name ILIKE $${paramIdx} OR 
                p.domain ILIKE $${paramIdx} OR 
                p.description ILIKE $${paramIdx} OR
                EXISTS (
                    SELECT 1 FROM public.project_categories pc_filter
                    JOIN public.categories c_filter ON pc_filter.category_id = c_filter.id
                    WHERE pc_filter.project_id = p.id AND c_filter.name ILIKE $${paramIdx}
                )
            )`);
        }

        const whereClause = "WHERE " + whereConditions.join(" AND ");

        let orderByClause = "ORDER BY p.total_funded DESC, p.created_at DESC";
        if (mode === "hot") {
            orderByClause = "ORDER BY p.total_clicks DESC, p.created_at DESC";
        } else if (mode === "free") {
            orderByClause = "ORDER BY p.created_at DESC";
        } else if (mode === "recommended") {
            orderByClause = "ORDER BY p.is_recommended DESC, p.ranking_score DESC, p.created_at DESC";
        }

        // 1. 获取筛选后的总记录数
        const countResult = await query(
            `SELECT COUNT(DISTINCT p.id)::int AS total FROM public.projects p ${whereClause}`,
            queryParams
        );
        const total = countResult.rows[0]?.total || 0;

        // 2. 分页获取符合条件的数据集
        const limitIdx = queryParams.length + 1;
        const offsetIdx = queryParams.length + 2;
        queryParams.push(limit, offset);

        const result = await query(
            `
            SELECT
                p.id,
                p.user_id,
                p.name,
                p.url,
                p.domain,
                p.logo_url,
                p.favicon_url,
                p.description,
                p.status,
                p.total_clicks,
                p.total_views,
                p.total_funded,
                p.current_bid,
                p.is_recommended,
                p.is_paid,
                p.last_payment_at,
                p.created_at,
                COALESCE(
                    ARRAY_AGG(c.name) FILTER (WHERE c.name IS NOT NULL),
                    ARRAY[]::varchar[]
                ) AS categories
            FROM public.projects p
            LEFT JOIN public.project_categories pc ON p.id = pc.project_id
            LEFT JOIN public.categories c ON pc.category_id = c.id
            ${whereClause}
            GROUP BY p.id
            ${orderByClause}
            LIMIT $${limitIdx} OFFSET $${offsetIdx}
            `,
            queryParams
        );

        res.json({
            success: true,
            data: {
                page,
                limit,
                total,
                totalPages: total === 0 ? 0 : Math.ceil(total / limit),
                items: result.rows
            }
        });

    } catch (error) {
        console.error("Rankings GET error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch rankings",
            error: error.message
        });
    }
});

/**
 * GET /api/projects
 * 获取项目常规列表（支持关键词搜索与标签返回）
 */
router.get("/", async (req, res) => {
    
    try {
        const page = Math.max(parseInt(req.query.page || "1", 10), 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit || "50", 10), 1), 100);
        const offset = (page - 1) * limit;

        const kw1 = (req.query.kw1 || "").trim();

        const queryParams = [];
        const whereConditions = ["p.status = 'active'"];

        if (kw1) {
            queryParams.push(`%${kw1}%`);
            const paramIdx = queryParams.length;

            whereConditions.push(`(
                p.name ILIKE $${paramIdx} OR 
                p.domain ILIKE $${paramIdx} OR 
                p.description ILIKE $${paramIdx} OR
                EXISTS (
                    SELECT 1 FROM public.project_categories pc_filter
                    JOIN public.categories c_filter ON pc_filter.category_id = c_filter.id
                    WHERE pc_filter.project_id = p.id AND c_filter.name ILIKE $${paramIdx}
                )
            )`);
        }

        const whereClause = "WHERE " + whereConditions.join(" AND ");

        const countResult = await query(
            `SELECT COUNT(DISTINCT p.id)::int AS total FROM public.projects p ${whereClause}`,
            queryParams
        );
        const total = countResult.rows[0]?.total || 0;

        const limitIdx = queryParams.length + 1;
        const offsetIdx = queryParams.length + 2;
        queryParams.push(limit, offset);

        const result = await query(
            `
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
                    ARRAY_AGG(c.name) FILTER (WHERE c.name IS NOT NULL),
                    ARRAY[]::varchar[]
                ) AS categories
            FROM public.projects p
            LEFT JOIN public.project_categories pc ON p.id = pc.project_id
            LEFT JOIN public.categories c ON pc.category_id = c.id
            ${whereClause}
            GROUP BY p.id
            ORDER BY p.created_at DESC
            LIMIT $${limitIdx} OFFSET $${offsetIdx}
            `,
            queryParams
        );

        res.json({
            success: true,
            data: {
                page,
                limit,
                total,
                totalPages: total === 0 ? 0 : Math.ceil(total / limit),
                items: result.rows
            }
        });

    } catch (error) {
        console.error("Projects GET error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch projects",
            error: error.message
        });
    }
});

/**
 * GET /api/projects/keywords
 * 从数据库 categories 表动态获取已启用的分类名称列表
 */
router.get("/keywords", async (req, res) => {
    try {
        const sql = `
            SELECT name 
            FROM public.categories 
            WHERE is_active = true 
            ORDER BY sort_order ASC, created_at DESC
        `;

        const result = await query(sql);
        const keywords = result.rows.map(row => row.name);

        res.json({
            success: true,
            data: keywords
        });
    } catch (error) {
        console.error("Fetch categories error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch keywords",
            error: error.message
        });
    }
});

/**
 * GET /api/projects/:id
 * 获取单个项目详情（关联获取分类列表）
 */
router.get("/:id", async (req, res) => {
    try {
        const result = await query(
            `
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
                    ARRAY_AGG(c.name) FILTER (WHERE c.name IS NOT NULL),
                    ARRAY[]::varchar[]
                ) AS categories
            FROM public.projects p
            LEFT JOIN public.project_categories pc ON p.id = pc.project_id
            LEFT JOIN public.categories c ON pc.category_id = c.id
            WHERE p.id = $1
            GROUP BY p.id
            `,
            [req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found"
            });
        }

        res.json({
            success: true,
            data: result.rows[0]
        });

    } catch (error) {
        console.error("Project detail error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to fetch project",
            error: error.message
        });
    }
});

// /**
//  * POST /api/projects
//  * 创建/提交项目 (包含完整数据库事务)
//  */
// router.post("/", async (req, res) => {
//     const client = await pool.connect();

//     try {
//         const {
//             email,
//             userId: inputUserId,
//             name,
//             url,
//             description,
//             isPaid,
//             amount,
//             provider = "paypal",
//             keywords,
//             categories
//         } = req.body;

//         if (!url) {
//             return res.status(400).json({ success: false, message: "url is required" });
//         }

//         if (!email && !inputUserId) {
//             return res.status(400).json({ success: false, message: "email or userId is required" });
//         }

//         const normalizedUrl = normalizeUrl(url);
//         const domain = getDomain(normalizedUrl);

//         if (!domain) {
//             return res.status(400).json({ success: false, message: "Invalid URL" });
//         }

//         const projectName = (name && name.trim()) ? name.trim() : domain;
//         const faviconUrl = getFaviconUrl(domain);

//         const bidAmount = isPaid ? (parseFloat(amount) || 0) : 0;
//         const isPaidBool = Boolean(isPaid && bidAmount > 0);

//         const categoriesArr = parseCategoriesInput(categories, keywords);

//         await client.query("BEGIN");

//         // 1. 查/写 public.categories 表获取类别 ID
//         const categoryIds = await syncCategoryIds(client, categoriesArr);

//         // 2. 处理或查找 User
//         let userId = inputUserId;
//         if (!userId && email) {
//             const userCheck = await client.query(
//                 `SELECT id FROM public.users WHERE email = $1`,
//                 [email.trim().toLowerCase()]
//             );

//             if (userCheck.rows.length > 0) {
//                 userId = userCheck.rows[0].id;
//             } else {
//                 const newUser = await client.query(
//                     `INSERT INTO public.users (email, display_name) VALUES ($1, $2) RETURNING id`,
//                     [email.trim().toLowerCase(), email.split("@")[0]]
//                 );
//                 userId = newUser.rows[0].id;
//             }
//         }

//         const lastPaymentAt = isPaidBool ? new Date() : null;

//         // 3. 写入 projects 表
//         const projectResult = await client.query(
//             `
//             INSERT INTO public.projects
//             (
//                 user_id, name, url, domain,
//                 logo_url, favicon_url, logo_source,
//                 description, status,
//                 current_bid, total_funded, is_paid, is_recommended, last_payment_at
//             )
//             VALUES
//             (
//                 $1, $2, $3, $4,
//                 $5, $5, 'favicon',
//                 $6, 'active',
//                 $7, $7, $8, false, $9
//             )
//             RETURNING *
//             `,
//             [
//                 userId,
//                 projectName,
//                 normalizedUrl,
//                 domain,
//                 faviconUrl,
//                 description || null,
//                 bidAmount,
//                 isPaidBool,
//                 lastPaymentAt
//             ]
//         );

//         const newProject = projectResult.rows[0];

//         // 4. 写入 project_categories 中间表
//         if (categoryIds.length > 0) {
//             for (const catId of categoryIds) {
//                 await client.query(
//                     `
//                     INSERT INTO public.project_categories (project_id, category_id)
//                     VALUES ($1, $2)
//                     ON CONFLICT DO NOTHING
//                     `,
//                     [newProject.id, catId]
//                 );
//             }
//         }

//         // 5. 处理付费与竞价逻辑
//         if (isPaidBool) {
//             const bidResult = await client.query(
//                 `
//                 INSERT INTO public.bids (project_id, user_id, amount, status)
//                 VALUES ($1, $2, $3, 'active')
//                 RETURNING id
//                 `,
//                 [newProject.id, userId, bidAmount]
//             );

//             await client.query(
//                 `
//                 INSERT INTO public.payments (
//                     project_id, user_id, bid_id, provider, amount, status, paid_at
//                 )
//                 VALUES ($1, $2, $3, $4, $5, 'completed', NOW())
//                 `,
//                 [newProject.id, userId, bidResult.rows[0].id, provider, bidAmount]
//             );
//         }

//         await client.query("COMMIT");

//         // 附带返回 categories 给前端渲染
//         newProject.categories = categoriesArr;

//         res.status(201).json({
//             success: true,
//             message: "Project created successfully",
//             data: newProject
//         });

//     } catch (error) {
//         await client.query("ROLLBACK");
//         console.error("Project create error:", error.message, error.stack);

//         if (error.code === "23505") {
//             return res.status(409).json({ success: false, message: "Project URL already exists" });
//         }

//         res.status(500).json({
//             success: false,
//             message: "Failed to create project",
//             error: error.message
//         });
//     } finally {
//         client.release();
//     }
// });



/**
 * POST /api/projects
 * 创建/提交项目 (包含完整数据库事务)
 */
router.post("/", async (req, res) => {
    const client = await pool.connect();

    try {
        const {
            email,
            userId: inputUserId,
            name,
            url,
            description,
            isPaid,
            amount,
            provider = "paypal",
            keywords,
            categories
        } = req.body;

        if (!url) {
            return res.status(400).json({ success: false, message: "url is required" });
        }

        if (!email && !inputUserId) {
            return res.status(400).json({ success: false, message: "email or userId is required" });
        }

        const normalizedUrl = normalizeUrl(url);
        const domain = getDomain(normalizedUrl);

        if (!domain) {
            return res.status(400).json({ success: false, message: "Invalid URL" });
        }

        const projectName = (name && name.trim()) ? name.trim() : domain;
        const faviconUrl = getFaviconUrl(domain);

        // 安全解析数值类型，防止字符串导致异常
        const bidAmount = isPaid ? (parseFloat(amount) || 0) : 0;
        const isPaidBool = Boolean(isPaid && bidAmount > 0);

        const categoriesArr = parseCategoriesInput(categories, keywords);

        await client.query("BEGIN");

        // 1. 查/写 public.categories 表获取类别 ID
        const categoryIds = await syncCategoryIds(client, categoriesArr);

        // 2. 处理或查找 User
        let userId = inputUserId;
        if (!userId && email) {
            const userCheck = await client.query(
                `SELECT id FROM public.users WHERE email = $1`,
                [email.trim().toLowerCase()]
            );

            if (userCheck.rows.length > 0) {
                userId = userCheck.rows[0].id;
            } else {
                const newUser = await client.query(
                    `INSERT INTO public.users (email, display_name) VALUES ($1, $2) RETURNING id`,
                    [email.trim().toLowerCase(), email.split("@")[0]]
                );
                userId = newUser.rows[0].id;
            }
        }

        // 只有非付费（免费直接提交）的情况下才在创建时标记 last_payment_at
        const initialStatus = isPaidBool ? 'pending' : 'active';
        const initialIsPaid = !isPaidBool; // 免费提交则默认为已生效(true)，待付费提交则为 false
        const initialAmount = isPaidBool ? 0 : 0; // 初始金额记为 0，真实的金额由 capture-order 累加
        const lastPaymentAt = !isPaidBool ? new Date() : null;

        // 3. 校验项目是否已存在 (通过 domain 或 url 匹配)
        const checkProject = await client.query(
            `SELECT id, current_bid, total_funded FROM public.projects WHERE domain = $1 OR url = $2 LIMIT 1`,
            [domain, normalizedUrl]
        );

        let newProject;

        if (checkProject.rows.length > 0) {
            // A. 项目已存在：更新项目信息（不提前累加金额，交给 capture-order）
            const existingId = checkProject.rows[0].id;
            const projectResult = await client.query(
                `
                UPDATE public.projects
                SET
                    user_id = $1,
                    name = COALESCE($2, name),
                    description = COALESCE($3, description),
                    status = CASE WHEN $4 = true THEN status ELSE 'active' END,
                    updated_at = NOW()
                WHERE id = $5
                RETURNING *
                `,
                [
                    userId,
                    projectName,
                    description || null,
                    isPaidBool,
                    existingId
                ]
            );
            newProject = projectResult.rows[0];
        } else {
            // B. 项目不存在：正常插入新项目
            const projectResult = await client.query(
                `
                INSERT INTO public.projects
                (
                    user_id, name, url, domain,
                    logo_url, favicon_url, logo_source,
                    description, status,
                    current_bid, total_funded, is_paid, is_recommended, last_payment_at
                )
                VALUES
                (
                    $1, $2, $3, $4,
                    $5, $5, 'favicon',
                    $6, $7,
                    $8, $8, $9, false, $10
                )
                RETURNING *
                `,
                [
                    userId,
                    projectName,
                    normalizedUrl,
                    domain,
                    faviconUrl,
                    description || null,
                    initialStatus,
                    initialAmount,
                    initialIsPaid,
                    lastPaymentAt
                ]
            );
            newProject = projectResult.rows[0];
        }

        // 4. 写入 project_categories 中间表
        if (categoryIds.length > 0) {
            for (const catId of categoryIds) {
                await client.query(
                    `
                    INSERT INTO public.project_categories (project_id, category_id)
                    VALUES ($1, $2)
                    ON CONFLICT DO NOTHING
                    `,
                    [newProject.id, catId]
                );
            }
        }

        // 5. 如果是免费提交（isPaidBool为false），且无须调起 PayPal，逻辑直接在此结束；
        // 如果是付费提交，不提前在此处生成 payments completed 记录，避免与 capture-order 冲突导致双倍扣款。

        await client.query("COMMIT");

        // 附带返回 categories 给前端渲染
        newProject.categories = categoriesArr;

        res.status(201).json({
            success: true,
            message: "Project created successfully",
            data: newProject
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Project create error:", error.message, error.stack);

        if (error.code === "23505") {
            return res.status(409).json({ success: false, message: "Project URL already exists" });
        }

        res.status(500).json({
            success: false,
            message: "Failed to create project",
            error: error.message
        });
    } finally {
        client.release();
    }
});

/**
 * PATCH /api/projects/:id
 * 修改项目属性（支持更新标签/分类）
 */
router.patch("/:id", async (req, res) => {
    const client = await pool.connect();

    try {
        const {
            name,
            url,
            description,
            status,
            isRecommended,
            isPaid,
            keywords,
            categories
        } = req.body;

        const projectId = req.params.id;
        const fields = [];
        const values = [];
        let index = 1;

        if (name !== undefined) {
            fields.push(`name = $${index++}`);
            values.push(name.trim());
        }

        if (description !== undefined) {
            fields.push(`description = $${index++}`);
            values.push(description);
        }

        if (status !== undefined) {
            fields.push(`status = $${index++}`);
            values.push(status);
        }

        if (isRecommended !== undefined) {
            fields.push(`is_recommended = $${index++}`);
            values.push(Boolean(isRecommended));
        }

        if (isPaid !== undefined) {
            fields.push(`is_paid = $${index++}`);
            values.push(Boolean(isPaid));
        }

        if (url !== undefined) {
            const normalizedUrl = normalizeUrl(url);
            const domain = getDomain(normalizedUrl);

            if (!domain) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid URL"
                });
            }

            const faviconUrl = getFaviconUrl(domain);

            fields.push(`url = $${index++}`);
            values.push(normalizedUrl);

            fields.push(`domain = $${index++}`);
            values.push(domain);

            fields.push(`logo_url = $${index++}`);
            values.push(faviconUrl);

            fields.push(`favicon_url = $${index++}`);
            values.push(faviconUrl);

            fields.push(`logo_source = $${index++}`);
            values.push("favicon");

            fields.push(`logo_updated_at = NOW()`);
        }

        await client.query("BEGIN");

        // 1. 如果有传入分类/关键词字段，则同步更新分类关联表 project_categories
        if (categories !== undefined || keywords !== undefined) {
            const newCategoriesArr = parseCategoriesInput(categories, keywords);
            const categoryIds = await syncCategoryIds(client, newCategoriesArr);

            // 清理原有的关联关系
            await client.query(
                `DELETE FROM public.project_categories WHERE project_id = $1`,
                [projectId]
            );

            // 重新插入新的关联关系
            for (const catId of categoryIds) {
                await client.query(
                    `
                    INSERT INTO public.project_categories (project_id, category_id)
                    VALUES ($1, $2)
                    ON CONFLICT DO NOTHING
                    `,
                    [projectId, catId]
                );
            }
        }

        // 2. 更新基础项目信息
        let updatedProject;
        if (fields.length > 0) {
            fields.push(`updated_at = NOW()`);
            values.push(projectId);

            const result = await client.query(
                `
                UPDATE public.projects
                SET ${fields.join(", ")}
                WHERE id = $${index}
                RETURNING *
                `,
                values
            );

            if (result.rows.length === 0) {
                await client.query("ROLLBACK");
                return res.status(404).json({
                    success: false,
                    message: "Project not found"
                });
            }

            updatedProject = result.rows[0];
        } else {
            const result = await client.query(`SELECT * FROM public.projects WHERE id = $1`, [projectId]);
            if (result.rows.length === 0) {
                await client.query("ROLLBACK");
                return res.status(404).json({
                    success: false,
                    message: "Project not found"
                });
            }
            updatedProject = result.rows[0];
        }

        await client.query("COMMIT");

        res.json({
            success: true,
            message: "Project updated successfully",
            data: updatedProject
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Project update error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update project",
            error: error.message
        });
    } finally {
        client.release();
    }
});

/**
 * PATCH /api/projects/:id/recommend
 * 管理员快速设置/取消官方推荐
 */
router.patch("/:id/recommend", async (req, res) => {
    try {
        const { isRecommended } = req.body;

        const result = await query(
            `
            UPDATE public.projects
            SET is_recommended = $1, updated_at = NOW()
            WHERE id = $2
            RETURNING id, name, is_recommended
            `,
            [Boolean(isRecommended), req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found"
            });
        }

        res.json({
            success: true,
            message: "Project recommendation status updated",
            data: result.rows[0]
        });

    } catch (error) {
        console.error("Recommend status update error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to update recommendation status",
            error: error.message
        });
    }
});

/**
 * POST /api/projects/:id/click
 * 递增项目点击量
 */
router.post("/:id/click", async (req, res, next) => {
    const projectId = req.params.id;

    try {
        const result = await query(
            `
            UPDATE public.projects 
            SET total_clicks = COALESCE(total_clicks, 0) + 1,
                last_click_at = NOW()
            WHERE id = $1 AND status = 'active' 
            RETURNING id, total_clicks
            `,
            [projectId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found or inactive"
            });
        }

        const updatedProject = result.rows[0];

        return res.json({
            success: true,
            data: {
                id: updatedProject.id,
                clicks: updatedProject.total_clicks
            }
        });
    } catch (error) {
        console.error("Click update error:", error);
        next(error);
    }
});

module.exports = router;