const express = require("express");
const router = express.Router();
const { query } = require("../db"); // 引入你的数据库连接

// PayPal API 基础 URL 逻辑
const PAYPAL_MODE = process.env.PAYPAL_MODE || "sandbox";
const PAYPAL_API_BASE = PAYPAL_MODE === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

/**
 * 辅助函数：获取 PayPal Access Token
 */
async function getPayPalAccessToken() {
    const clientId = process.env.PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        throw new Error("Missing PayPal API credentials in environment variables.");
    }

    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetch(`${PAYPAL_API_BASE}/v1/oauth2/token`, {
        method: "POST",
        body: "grant_type=client_credentials",
        headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded"
        }
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(`Failed to fetch PayPal Token: ${JSON.stringify(data)}`);
    }

    return data.access_token;
}

/**
 * 1. POST /api/payments/create-order
 * 作用：生成 PayPal 订单并将订单号返回给前端
 * 接收：{ projectId: string|number, amount: number }
 */



router.post("/create-order", async (req, res) => {
    try {
        const { projectId, amount, userId: bodyUserId } = req.body;

        if (!projectId || !amount || parseFloat(amount) <= 0) {
            return res.status(400).json({ success: false, message: "Invalid projectId or amount" });
        }

        // 1. 获取合法的 user_id（优先取前端传入，如果没有则查 users 表里的默认用户）
        let userId = bodyUserId;
        if (!userId) {
            const userRes = await query("SELECT id FROM users LIMIT 1");
            if (userRes.rows.length === 0) {
                return res.status(500).json({
                    success: false,
                    message: "No valid user found in database. Please register/login first."
                });
            }
            userId = userRes.rows[0].id;
        }

        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
        const cleanUrl = projectId.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();

        let projectRes;

        // 2. 查找匹配的项目
        if (isUUID) {
            projectRes = await query(
                "SELECT id, name FROM projects WHERE id = $1 AND status NOT IN ('deleted', 'rejected')",
                [projectId]
            );
        } else {
            projectRes = await query(
                `SELECT id, name FROM projects 
                 WHERE (url LIKE $1 OR domain = $2) AND status NOT IN ('deleted', 'rejected')
                 ORDER BY created_at DESC LIMIT 1`,
                [`%${cleanUrl}%`, cleanUrl]
            );
        }

        let realProjectId;
        let projectName = cleanUrl;

        // 3. 项目不存在时自动创建项目（传入合法的 user_id）
        if (projectRes.rows.length === 0) {
            console.log(`未找到项目 ${projectId}，自动创建待支付项目记录...`);

            const insertProjectSql = `
                INSERT INTO projects (name, url, domain, status, is_paid, user_id, created_at, updated_at)
                VALUES ($1, $2, $3, 'pending', false, $4, NOW(), NOW())
                RETURNING id, name;
            `;
            const fullUrl = projectId.startsWith('http') ? projectId : `https://${cleanUrl}`;
            const newProject = await query(insertProjectSql, [cleanUrl, fullUrl, cleanUrl, userId]);

            realProjectId = newProject.rows[0].id;
            projectName = newProject.rows[0].name;
        } else {
            realProjectId = projectRes.rows[0].id;
            projectName = projectRes.rows[0].name;
        }

        // 4. 调用 PayPal 发起订单
        const formattedAmount = parseFloat(amount).toFixed(2);
        const accessToken = await getPayPalAccessToken();

        const paypalRes = await fetch(`${PAYPAL_API_BASE}/v2/checkout/orders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`
            },
            body: JSON.stringify({
                intent: "CAPTURE",
                purchase_units: [{
                    amount: { currency_code: "USD", value: formattedAmount },
                    description: `Fund for: ${projectName}`
                }]
            })
        });

        const orderData = await paypalRes.json();

        if (!paypalRes.ok) {
            console.error("PayPal Create Order Error:", orderData);
            return res.status(500).json({ success: false, message: "Failed to create PayPal order", error: orderData });
        }

        // 5. 插入 payments 表（使用正确的 provider_order_id 列名）
        const insertPaymentSql = `
            INSERT INTO payments (
                provider_order_id, 
                project_id, 
                user_id, 
                amount, 
                currency, 
                provider, 
                status, 
                created_at, 
                updated_at
            )
            VALUES ($1, $2, $3, $4, 'USD', 'paypal', 'pending', NOW(), NOW())
        `;
        await query(insertPaymentSql, [orderData.id, realProjectId, userId, formattedAmount]);

        return res.json({
            success: true,
            orderId: orderData.id,
            projectId: realProjectId
        });

    } catch (error) {
        console.error("❌ Create order error:", error);
        return res.status(500).json({
            success: false,
            message: "Server internal error",
            errorDetail: error.message
        });
    }
});

/**
 * 2. POST /api/payments/capture-order
 * 作用：扣款核销，并原子更新数据库的项目资助总额与状态
 * 接收：{ orderId: string, projectId: string|number }
 */

router.post("/capture-order", async (req, res) => {
    try {
        const { orderId, projectId } = req.body;

        if (!orderId) {
            return res.status(400).json({ success: false, message: "Missing orderId" });
        }

        const accessToken = await getPayPalAccessToken();

        // 1. 请求 PayPal 执行捕获扣款
        const paypalRes = await fetch(`${PAYPAL_API_BASE}/v2/checkout/orders/${orderId}/capture`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`
            }
        });

        const captureData = await paypalRes.json();

        if (!paypalRes.ok || captureData.status !== "COMPLETED") {
            console.error("PayPal Capture Order Error:", captureData);
            return res.status(500).json({
                success: false,
                message: "Payment capture failed",
                details: captureData
            });
        }

        // 提取实际支付金额与 Capture ID
        const capturedAmount = parseFloat(captureData.purchase_units[0].payments.captures[0].amount.value);
        const captureId = captureData.purchase_units[0].payments.captures[0].id;

        // 2. 数据库事务处理（同步更新支付记录和项目状态）
        await query("BEGIN");

        // 更新 payments 状态为 completed，并使用正确的列名 provider_order_id 和 provider_capture_id
        const paymentRes = await query(
            `UPDATE payments 
             SET 
                status = 'completed', 
                provider_capture_id = $1, 
                paid_at = NOW(), 
                updated_at = NOW() 
             WHERE provider_order_id = $2
             RETURNING project_id`,
            [captureId, orderId]
        );

        let realProjectId = paymentRes.rows[0]?.project_id;

        // 兜底方案：如果 payments 表里没拿到 project_id，通过 projectId 参数（域名或 UUID）查询补全
        if (!realProjectId && projectId) {
            const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
            if (isUUID) {
                realProjectId = projectId;
            } else {
                const cleanUrl = projectId.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
                const pRes = await query(
                    "SELECT id FROM projects WHERE (url LIKE $1 OR domain = $2) AND status NOT IN ('deleted', 'rejected') LIMIT 1",
                    [`%${cleanUrl}%`, cleanUrl]
                );
                if (pRes.rows.length > 0) {
                    realProjectId = pRes.rows[0].id;
                }
            }
        }

        if (!realProjectId) {
            await query("ROLLBACK");
            return res.status(404).json({ success: false, message: "Associated project not found for update" });
        }

        // 3. 累加项目金额，同步将项目状态置为 'active'（正常展示）
        // ✅ 修改 UPDATE SQL：
        const updateProjectSql = `
    UPDATE projects 
    SET 
        total_funded = COALESCE(total_funded, 0) + $1, -- 累加真实扣款金额
        current_bid = GREATEST(COALESCE(current_bid, 0), $1), -- 当前最高出价取最大值
        is_paid = true,
        status = 'active',
        last_payment_at = NOW(),
        updated_at = NOW()
    WHERE id = $2
    RETURNING id, name, total_funded, status;
`;
        const updatedProjectRes = await query(updateProjectSql, [capturedAmount, realProjectId]);

        await query("COMMIT");

        return res.json({
            success: true,
            message: "Payment captured successfully",
            project: updatedProjectRes.rows[0],
            paymentDetails: {
                orderId,
                captureId,
                amount: capturedAmount
            }
        });

    } catch (error) {
        await query("ROLLBACK");
        console.error("Capture order endpoint error:", error);
        return res.status(500).json({ success: false, message: "Transaction failed", error: error.message });
    }
});

module.exports = router;