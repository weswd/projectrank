

/* ============================================================
   ProjectRank
   API Integrated Version (Search scoped strictly to Leaderboard)
============================================================ */

const API_BASE = '/api';

// 本地 Data URL 矢量图兜底，零网络请求，100% 可用且不触发 404
const DEFAULT_LOGO_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><rect width='100%' height='100%' fill='%23f1f5f9' rx='6'/><text x='50%' y='50%' dominant-baseline='middle' text-anchor='middle' font-size='16' fill='%2394a3b8'>🌐</text></svg>";

let globalPresetKeywords = ["AI", "SaaS", "Productivity", "Developer", "Marketing", "Design", "Crypto", "Automation", "Finance", "Education"];

/* =========================
   SESSION & VISITOR TRACKING
========================= */

function initSession() {
    if (!localStorage.getItem('pr_visitor_id')) {
        localStorage.setItem('pr_visitor_id', 'v_' + Math.random().toString(36).substring(2) + Date.now());
    }
    if (!sessionStorage.getItem('pr_session_id')) {
        sessionStorage.setItem('pr_session_id', 's_' + Math.random().toString(36).substring(2) + Date.now());
    }
    sendHeartbeat();
}

async function sendHeartbeat() {
    try {
        await fetch(`${API_BASE}/online/heartbeat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                visitorId: localStorage.getItem('pr_visitor_id'),
                sessionId: sessionStorage.getItem('pr_session_id')
            })
        });
    } catch (err) { }
}

async function trackClick(event, projectId, url) {
    if (event && event.preventDefault) {
        event.preventDefault();
    }

    const targetId = String(projectId);
    const project = projects.find(p => String(p.id) === targetId);

    if (project) {
        project.clicks = (parseInt(project.clicks, 10) || 0) + 1;
        renderLeaderboard();
    }

    const totalEl = document.getElementById("clickCount");
    if (totalEl) {
        const currentTotal = parseInt(totalEl.textContent.replace(/,/g, ''), 10) || 0;
        totalEl.textContent = (currentTotal + 1).toLocaleString();
    }

    try {
        fetch(`${API_BASE}/projects/${projectId}/click`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                visitorId: localStorage.getItem('pr_visitor_id') || 'anonymous'
            })
        });
    } catch (err) {
        console.error('发送点击数失败:', err);
    }

    if (url) {
        const targetUrl = normalizeUrl(url);
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
}

// /* =========================
//    LANGUAGE
// ========================= */

// const translations = {
//     zh: {
//         leaderboard: "Leaderboard",
//         about: "About",
//         boostTitle: "提升你的排名",
//         boostSubtitle: "输入网址与竞价金额，让你的项目进入排行榜",
//         online: "在线",
//         totalClicks: "总点击量",
//         funded: "已资助",
//         projectUrl: "项目网址",
//         bidAmount: "竞价金额",
//         boostButton: "立即提升排名",
//         estimatedRank: "预计排名第",
//         rankUnit: "位",
//         clickTop: "点击量 Top 5",
//         fundTop: "充值金额 Top 5",
//         projectLeaderboard: "项目排行榜",
//         fundedRank: "金额榜",
//         hotRank: "热度榜",
//         recommendedRank: "官方推荐",
//         freeRank: "免费榜",
//         firstPage: "首页",
//         previousPage: "上一页",
//         nextPage: "下一页",
//         paymentTitle: "完成支付",
//         paymentDescription: "支付成功后，你的项目将自动加入排行榜。",
//         paymentProject: "项目排名提升",
//         paymentAmount: "支付金额",
//         projectSummary: "项目简介",
//         summaryPlaceholder: "一句话介绍你的项目",
//         contactEmail: "联系邮箱",
//         paypalText: "支付将通过 PayPal 安全完成。",
//         payNow: "使用 PayPal 支付",
//         securePayment: "🔒 安全支付 · 支付成功后自动更新排名",
//         skipSubmit: "不支付直接提交",
//         aboutText: "ProjectRank 是一个透明的项目排行榜，创作者既可免费提交展示产品，也可通过竞价快速提升曝光。发送邮件至 shshduuw1@gmail.com，获取官方推荐。",
//         kw1Placeholder: "关键词"
//     },
//     en: {
//         leaderboard: "Leaderboard",
//         about: "About",
//         boostTitle: "Boost your ranking",
//         boostSubtitle: "Enter your URL and bid to get your project on the leaderboard",
//         online: "Online",
//         totalClicks: "Total clicks",
//         funded: "Funded",
//         projectUrl: "Project URL",
//         bidAmount: "Bid amount",
//         boostButton: "Boost ranking",
//         estimatedRank: "Estimated rank #",
//         rankUnit: "",
//         clickTop: "Clicks Top 5",
//         fundTop: "Funded Top 5",
//         projectLeaderboard: "Project leaderboard",
//         fundedRank: "Funded",
//         hotRank: "Hot",
//         recommendedRank: "Recommended",
//         freeRank: "Free",
//         firstPage: "First",
//         previousPage: "Previous",
//         nextPage: "Next",
//         paymentTitle: "Complete payment",
//         paymentDescription: "After successful payment, your project will automatically join the leaderboard.",
//         paymentProject: "Ranking boost",
//         paymentAmount: "Payment",
//         projectSummary: "Project Tagline",
//         summaryPlaceholder: "One-line description of your project",
//         contactEmail: "Contact Email",
//         paypalText: "Your payment will be securely processed by PayPal.",
//         payNow: "Pay with PayPal",
//         securePayment: "🔒 Secure payment · Ranking updates automatically",
//         skipSubmit: "Submit without payment",
//         aboutText: "ProjectRank is a transparent leaderboard where creators showcase their products for free or boost visibility through custom bidding.Email us at shshduuw1@gmail.com to get officially featured.",
//         kw1Placeholder: "Keyword"
//     }
// };

// let currentLanguage = localStorage.getItem("projectrank-language") || "zh";

// function updateLanguage() {
//     const dict = translations[currentLanguage];

//     document.querySelectorAll("[data-i18n]").forEach(element => {
//         const key = element.dataset.i18n;
//         if (dict[key] !== undefined) {
//             element.textContent = dict[key];
//         }
//     });

//     document.querySelectorAll("[data-i18n-ph]").forEach(element => {
//         const key = element.dataset.i18nPh;
//         if (dict[key] !== undefined) {
//             element.placeholder = dict[key];
//         }
//     });

//     document.documentElement.lang = currentLanguage === "zh" ? "zh-CN" : "en";
//     localStorage.setItem("projectrank-language", currentLanguage);

//     renderLeaderboard();
// }

// document.getElementById("languageButton").addEventListener("click", () => {
//     currentLanguage = currentLanguage === "zh" ? "en" : "zh";
//     updateLanguage();
// });


/* =========================
   LANGUAGE (OPTIMIZED & PERSISTED)
========================= */

const STORAGE_KEY = "projectrank-language";

const translations = {
    zh: {
        leaderboard: "Leaderboard",
        about: "About",
        boostTitle: "提升你的排名",
        boostSubtitle: "输入网址与竞价金额，让你的项目进入排行榜",
        online: "在线",
        totalClicks: "总点击量",
        funded: "已资助",
        projectUrl: "项目网址",
        bidAmount: "竞价金额",
        boostButton: "立即提升排名",
        estimatedRank: "预计排名第",
        rankUnit: "位",
        clickTop: "点击量 Top 5",
        fundTop: "充值金额 Top 5",
        projectLeaderboard: "项目排行榜",
        fundedRank: "金额榜",
        hotRank: "热度榜",
        recommendedRank: "官方推荐",
        freeRank: "免费榜",
        firstPage: "首页",
        previousPage: "上一页",
        nextPage: "下一页",
        paymentTitle: "完成支付",
        paymentDescription: "支付成功后，你的项目将自动加入排行榜。",
        paymentProject: "项目排名提升",
        paymentAmount: "支付金额",
        projectSummary: "项目简介",
        summaryPlaceholder: "一句话介绍你的项目",
        contactEmail: "联系邮箱",
        paypalText: "支付将通过 PayPal 安全完成。",
        payNow: "使用 PayPal 支付",
        securePayment: "🔒 安全支付 · 支付成功后自动更新排名",
        skipSubmit: "不支付直接提交",
        aboutText: "ProjectRank 是一个透明的项目排行榜，创作者既可免费提交展示产品，也可通过竞价快速提升曝光。发送邮件至 shshduuw1@gmail.com，获取官方推荐。",
        kw1Placeholder: "关键词"
    },
    en: {
        leaderboard: "Leaderboard",
        about: "About",
        boostTitle: "Boost your ranking",
        boostSubtitle: "Enter your URL and bid to get your project on the leaderboard",
        online: "Online",
        totalClicks: "Total clicks",
        funded: "Funded",
        projectUrl: "Project URL",
        bidAmount: "Bid amount",
        boostButton: "Boost ranking",
        estimatedRank: "Estimated rank #",
        rankUnit: "",
        clickTop: "Clicks Top 5",
        fundTop: "Funded Top 5",
        projectLeaderboard: "Project leaderboard",
        fundedRank: "Funded",
        hotRank: "Hot",
        recommendedRank: "Recommended",
        freeRank: "Free",
        firstPage: "First",
        previousPage: "Previous",
        nextPage: "Next",
        paymentTitle: "Complete payment",
        paymentDescription: "After successful payment, your project will automatically join the leaderboard.",
        paymentProject: "Ranking boost",
        paymentAmount: "Payment",
        projectSummary: "Project Tagline",
        summaryPlaceholder: "One-line description of your project",
        contactEmail: "Contact Email",
        paypalText: "Your payment will be securely processed by PayPal.",
        payNow: "Pay with PayPal",
        securePayment: "🔒 Secure payment · Ranking updates automatically",
        skipSubmit: "Submit without payment",
        aboutText: "ProjectRank is a transparent leaderboard where creators showcase their products for free or boost visibility through custom bidding. Email us at shshduuw1@gmail.com to get officially featured.",
        kw1Placeholder: "Keyword"
    }
};

// 1. 获取持久化语言设置（兜底为 'zh'）
let currentLanguage = localStorage.getItem(STORAGE_KEY) || "zh";

/**
 * 刷新 UI 文本与状态
 */
function updateLanguage() {
    const dict = translations[currentLanguage] || translations.zh;

    // 更新标准文本节点 [data-i18n]
    document.querySelectorAll("[data-i18n]").forEach(element => {
        const key = element.dataset.i18n;
        if (dict[key] !== undefined) {
            element.textContent = dict[key];
        }
    });

    // 更新 Input Placeholder 节点 [data-i18n-ph]
    document.querySelectorAll("[data-i18n-ph]").forEach(element => {
        const key = element.dataset.i18nPh;
        if (dict[key] !== undefined) {
            element.placeholder = dict[key];
        }
    });

    // 同步设置 HTML lang 标识
    document.documentElement.lang = currentLanguage === "zh" ? "zh-CN" : "en";

    // 保存最新状态至 localStorage
    localStorage.setItem(STORAGE_KEY, currentLanguage);

    // 重新渲染依赖语言的动态元素（如排行榜分页等）
    if (typeof renderLeaderboard === "function") {
        renderLeaderboard();
    }
}

/**
 * 切换语言触发器
 */
function toggleLanguage() {
    currentLanguage = currentLanguage === "zh" ? "en" : "zh";
    updateLanguage();
}

/**
 * 初始化语言绑定与监听
 */
function initLanguageSystem() {
    // 绑定按钮事件
    const langBtn = document.getElementById("languageButton");
    if (langBtn) {
        langBtn.addEventListener("click", toggleLanguage);
    }

    // 监听多 Tab 标签页切换语言时的实时同步
    window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
            currentLanguage = e.newValue;
            updateLanguage();
        }
    });

    // 执行首次渲染
    updateLanguage();
}

// 确保 DOM 准备就绪后再初始化
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLanguageSystem);
} else {
    initLanguageSystem();
}


/* =========================
   LOGO & DOMAIN UTILS
========================= */

function normalizeUrl(url) {
    url = (url || '').trim();
    if (!url) return "";

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
        url = "https://" + url;
    }
    return url;
}

function getDomain(url) {
    try {
        return new URL(normalizeUrl(url)).hostname.replace(/^www\./, "");
    } catch {
        return url.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    }
}

function getLogoUrl(url) {
    const domain = getDomain(url);
    return "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(domain) + "&sz=128";
}

/* =========================
   KEYWORD SYSTEM & API INTEGRATION
========================= */

async function loadPresetKeywords() {
    try {
        const res = await fetch(`${API_BASE}/projects/keywords`);
        const result = await res.json();

        if (result.success && Array.isArray(result.data) && result.data.length > 0) {
            globalPresetKeywords = result.data;
        }
    } catch (err) {
        console.warn("使用默认预设关键词库:", err);
    } finally {
        renderTagButtons(globalPresetKeywords, []);
        setupComboSelect("kwInput1", "comboDropdown1", "comboClearBtn1");
    }
}

function renderTagButtons(keywords, activeList = []) {
    const tagsContainer = document.getElementById("projectKeywordsContainer");
    if (!tagsContainer) return;

    tagsContainer.innerHTML = keywords.map(tag => {
        const isActive = activeList.includes(tag);
        return `<button type="button" class="tag ${isActive ? 'active' : ''}" data-val="${tag}">${tag}</button>`;
    }).join('');

    tagsContainer.querySelectorAll(".tag").forEach(tagBtn => {
        tagBtn.addEventListener("click", () => {
            const activeCount = tagsContainer.querySelectorAll(".tag.active").length;

            // 如果当前未选中且已经选了2个，阻止继续选中并弹窗提示
            if (!tagBtn.classList.contains("active") && activeCount >= 2) {
                showToast(currentLanguage === "zh" ? "最多只能选择 2 个分类" : "You can select up to 2 categories");
                return;
            }

            tagBtn.classList.toggle("active");
        });
    });
}

document.getElementById("projectUrl").addEventListener("blur", async (e) => {
    const url = e.target.value.trim();
    if (!url) return;

    try {
        const res = await fetch(`${API_BASE}/keywords?url=${encodeURIComponent(url)}`);
        const result = await res.json();

        if (result.success && Array.isArray(result.data) && result.data.length > 0) {
            renderTagButtons(globalPresetKeywords, result.data);
        }
    } catch (err) {
        console.error("域名关键字匹配请求失败", err);
    }
});

/* =========================
   KEYWORD COMBO SEARCH (FOR LEADERBOARD ONLY)
========================= */

let searchDebounceTimer = null;

function setupComboSelect(inputId, dropdownId, clearBtnId) {
    const input = document.getElementById(inputId);
    const dropdown = document.getElementById(dropdownId);
    const clearBtn = document.getElementById(clearBtnId);
    if (!input || !dropdown) return;

    function updateClearBtnVisibility() {
        if (clearBtn) {
            clearBtn.style.display = input.value.trim() ? "block" : "none";
        }
    }

    function renderOptions(filter = "") {
        const matches = globalPresetKeywords.filter(item =>
            item.toLowerCase().includes(filter.toLowerCase())
        );

        if (matches.length === 0) {
            dropdown.innerHTML = `<div class="combo-option" style="color:#aaa;">无匹配项</div>`;
        } else {
            dropdown.innerHTML = matches.map(item => `<div class="combo-option" data-value="${item}">${item}</div>`).join('');
        }
    }

    function triggerDebouncedSearch() {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            currentPage = 1;
            fetchProjectData(); // 仅检索排行榜
        }, 300);
    }

    input.addEventListener("focus", () => {
        renderOptions(input.value);
        dropdown.classList.add("show");
    });

    input.addEventListener("input", () => {
        updateClearBtnVisibility();
        renderOptions(input.value);
        dropdown.classList.add("show");
        triggerDebouncedSearch();
    });

    dropdown.addEventListener("click", (e) => {
        const opt = e.target.closest(".combo-option");
        if (opt && opt.dataset.value) {
            input.value = opt.dataset.value;
            updateClearBtnVisibility();
            dropdown.classList.remove("show");
            currentPage = 1;
            fetchProjectData(); // 仅检索排行榜
        }
    });

    if (clearBtn) {
        clearBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            input.value = "";
            clearBtn.style.display = "none";
            dropdown.classList.remove("show");
            input.focus();
            currentPage = 1;
            fetchProjectData(); // 仅检索排行榜
        });
    }
}

document.addEventListener("click", (e) => {
    if (!e.target.closest("#comboWrapper1")) {
        const drop = document.getElementById("comboDropdown1");
        if (drop) drop.classList.remove("show");
    }
});

/* =========================
   TOP 5 INDEPENDENT FETCH
========================= */

let top5ClickList = [];
let top5FundedList = [];

async function fetchTop5Data() {
    try {
        // 请求不受任何关键词过滤的全量 Top 5 数据
        const res = await fetch(`${API_BASE}/rankings?mode=funded&page=1`);
        const result = await res.json();

        if (result.success && result.data && Array.isArray(result.data.items)) {
            const rawItems = result.data.items.map(item => ({
                id: String(item.id),
                domain: item.domain || getDomainFromUrl(item.url),
                clicks: parseFloat(item.total_clicks) || 0,
                funded: parseFloat(item.total_funded) || 0,
                time: item.last_payment_at ? formatRelativeTime(item.last_payment_at) : 'just now',
                rawUrl: item.url || `https://${item.domain}`
            }));

            top5ClickList = [...rawItems].sort((a, b) => b.clicks - a.clicks).slice(0, 5);
            top5FundedList = [...rawItems].sort((a, b) => b.funded - a.funded).slice(0, 5);

            renderTop5();
        }
    } catch (err) {
        console.error('加载 Top 5 数据失败', err);
    }
}

/* =========================
   LEADERBOARD API FETCHING
========================= */

let projects = [];
let totalProjects = 0;

let currentMode = "funded";
let currentPage = 1;
const pageSize = 50;

// /* =========================
//    LEADERBOARD API FETCHING
// ========================= */

async function fetchProjectData() {
    try {
        const kw1Input = document.getElementById("kwInput1");
        const kw1 = kw1Input ? kw1Input.value.trim() : "";

        // 1. 直传 mode，让后端直接命中 p.is_recommended = true 的 SQL 查询
        const params = new URLSearchParams({
            mode: currentMode,
            page: currentPage
        });

        if (kw1) params.append("category", kw1); // 🔒 严格保持不动

        const res = await fetch(`${API_BASE}/rankings?${params.toString()}`);
        const result = await res.json();

        if (result.success && result.data) {
            let rawItems = result.data.items || [];

            // 🔍 打印元数据
            if (rawItems.length > 0) {
                console.log("👉 后端返回的第一条数据元数据:", rawItems[0]);
            }

            // 1. 免费榜过滤（仅前端辅助微调）
            if (currentMode === "free") {
                rawItems = rawItems.filter(item => (parseFloat(item.total_funded) || 0) === 0);
            }
            // 2. 官方推荐排序：不做任何过滤兜底，完全展示后端返回的数据，按最新推荐/更新时间降序排列
            else if (currentMode === "recommended") {
                rawItems.sort((a, b) => {
                    const timeA = new Date(a.recommended_at || a.last_payment_at || a.created_at || 0).getTime();
                    const timeB = new Date(b.recommended_at || b.last_payment_at || b.created_at || 0).getTime();
                    return timeB - timeA;
                });
            }

            projects = rawItems.map(item => {
                const clicks = parseFloat(item.total_clicks) || 0;
                const funded = parseFloat(item.total_funded) || 0;

                let parsedTags = [];
                const rawKeywords = item.keywords || item.categories || item.tags || item.category;

                if (Array.isArray(rawKeywords) && rawKeywords.length > 0) {
                    parsedTags = rawKeywords.map(k => typeof k === 'object' ? k.name : k);
                } else if (typeof rawKeywords === 'string' && rawKeywords.trim()) {
                    parsedTags = rawKeywords.replace(/^\{|\}$/g, '').split(',').map(s => s.replace(/^"|"$/g, '').trim()).filter(Boolean);
                }

                const timeDisplay = item.last_payment_at ? formatRelativeTime(item.last_payment_at) : 'just now';

                return {
                    id: String(item.id),
                    name: item.name || item.domain,
                    domain: item.domain || getDomainFromUrl(item.url),
                    logoUrl: item.logo_url || item.favicon_url || '',
                    clicks: clicks,
                    funded: funded,
                    time: timeDisplay,
                    tags: parsedTags,
                    description: item.description || 'Modern project management and online service.',
                    rawUrl: item.url || `https://${item.domain}`
                };
            });


            totalProjects = (currentMode === "free" || currentMode === "recommended")
                ? projects.length
                : (result.data.total || projects.length);

            const totalClicks = result.data.total_clicks_all ?? projects.reduce((sum, item) => sum + item.clicks, 0);
            const totalFunded = result.data.total_funded_all ?? projects.reduce((sum, item) => sum + item.funded, 0);

            const clickElem = document.getElementById("clickCount");
            const fundedElem = document.getElementById("fundedCount");
            if (clickElem) clickElem.textContent = totalClicks.toLocaleString();
            if (fundedElem) fundedElem.textContent = typeof formatMoney === 'function' ? formatMoney(totalFunded) : `$${totalFunded.toFixed(2)}`;

            renderLeaderboard();
        }
    } catch (err) {
        console.error('Failed to load ranking data', err);
        renderLeaderboard();
    }
}

function formatRelativeTime(dateString) {
    try {
        const date = new Date(dateString);
        const now = new Date();
        const diffInSeconds = Math.floor((now - date) / 1000);

        if (diffInSeconds < 60) return 'just now';
        if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
        if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
        return `${Math.floor(diffInSeconds / 86400)}d ago`;
    } catch (e) {
        return 'recently';
    }
}

function getDomainFromUrl(url) {
    if (!url) return '';
    try {
        const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
        return parsed.hostname;
    } catch (e) {
        return url;
    }
}

/* =========================
   SEARCH & SWITCH LISTENERS
========================= */

document.querySelectorAll(".switch-button").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".switch-button").forEach(item => item.classList.remove("active"));
        button.classList.add("active");

        currentMode = button.dataset.mode;
        currentPage = 1;

        fetchProjectData();
    });
});

/* =========================
   RANK BADGE
========================= */

function rankDisplay(rank) {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    return rank;
}

/* =========================
   RENDER TOP 5
========================= */

function renderTop5() {
    const clickListEl = document.getElementById("clickTopList");
    const fundedListEl = document.getElementById("fundedTopList");

    if (clickListEl) {
        clickListEl.innerHTML = top5ClickList.map((project, index) => {
            const safeDomain = escapeHtml(project.domain);
            const safeRawUrl = escapeHtml(project.rawUrl);
            const safeId = escapeHtml(project.id);
            const logo = getLogoUrl(project.domain);

            return `
            <div class="top-item">
                <span class="top-rank">${rankDisplay(index + 1)}</span>
                <a class="top-logo-link" href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                    <span class="top-logo-box">
                        <img src="${logo}" alt="${safeDomain}" loading="lazy" onerror="this.onerror=null; this.src='${DEFAULT_LOGO_SVG}';">
                    </span>
                </a>
                <a class="top-domain" href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                    ${safeDomain}
                </a>
                <span class="top-value">${formatClicks(project.clicks)}</span>
            </div>
            `;
        }).join("");
    }

    if (fundedListEl) {
        fundedListEl.innerHTML = top5FundedList.map((project, index) => {
            const safeDomain = escapeHtml(project.domain);
            const safeRawUrl = escapeHtml(project.rawUrl);
            const safeId = escapeHtml(project.id);
            const logo = getLogoUrl(project.domain);

            return `
            <div class="top-item">
                <span class="top-rank">${rankDisplay(index + 1)}</span>
                <a class="top-logo-link" href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                    <span class="top-logo-box">
                        <img src="${logo}" alt="${safeDomain}" loading="lazy" onerror="this.onerror=null; this.src='${DEFAULT_LOGO_SVG}';">
                    </span>
                </a>
                <a class="top-domain" href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                    ${safeDomain}
                </a>
                <span class="top-time">${project.time}</span>
            </div>
            `;
        }).join("");
    }
}

/* =========================
   FORMAT
========================= */

function formatClicks(value) {
    return Number(value || 0).toLocaleString();
}

function formatMoney(value) {
    return "$" + Number(value || 0).toLocaleString("en-US");
}

/* =========================
   RENDER LEADERBOARD
========================= */

function escapeHtml(str) {
    if (typeof str !== 'string') return String(str || '');
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "\\'");
}

function renderLeaderboard() {
    const listContainer = document.getElementById("rankingList");
    if (!listContainer) return;

    if (!projects || projects.length === 0) {
        listContainer.innerHTML = `<div style="text-align:center; padding: 40px; color: #888;">No projects found.</div>`;
        const pageInfo = document.getElementById("pageInfo");
        if (pageInfo) pageInfo.textContent = `0–0 / 0`;
        return;
    }

    const total = totalProjects || projects.length;
    const totalPages = Math.ceil(total / pageSize) || 1;

    if (currentPage > totalPages) currentPage = totalPages;

    const start = (currentPage - 1) * pageSize;
    const end = Math.min(start + pageSize, total);

    const pageInfoElem = document.getElementById("pageInfo");
    if (pageInfoElem) {
        pageInfoElem.textContent = `${total === 0 ? 0 : start + 1}–${end} / ${total}`;
    }

    listContainer.innerHTML = projects.map((project, index) => {
        const rank = start + index + 1;

        let rankClass = "";
        if (rank === 1) rankClass = "rank-one";
        if (rank === 2) rankClass = "rank-two";
        if (rank === 3) rankClass = "rank-three";

        const safeDomain = escapeHtml(project.domain);
        const safeRawUrl = escapeHtml(project.rawUrl);
        const safeDescription = escapeHtml(project.description);
        const safeId = escapeHtml(project.id);
        const logoUrl = project.logoUrl || getLogoUrl(project.domain);

        const displayClicks = typeof formatClicks === 'function' ? formatClicks(project.clicks) : project.clicks.toLocaleString();
        const displayMoney = typeof formatMoney === 'function' ? formatMoney(project.funded) : `$${project.funded.toLocaleString()}`;

        const tagsHtml = (project.tags || []).map(tag => `<span>${escapeHtml(tag)}</span>`).join("");
        const rankNumDisplay = typeof rankDisplay === 'function' ? rankDisplay(rank) : rank;

        return `
        <article class="ranking-item ${rankClass}">
            <div class="rank-number">
                ${rankNumDisplay}
            </div>

            <a class="project-logo-link" href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                <div class="project-logo-box">
                    <img src="${logoUrl}" alt="${safeDomain}" loading="lazy" onerror="this.onerror=null; this.src='${DEFAULT_LOGO_SVG}';">
                </div>
            </a>

            <div>
                <div class="project-title">
                    <strong>
                        <a href="${safeRawUrl}" target="_blank" rel="noopener noreferrer" onclick="trackClick(event, '${safeId}', '${safeRawUrl}')">
                            ${safeDomain}
                        </a>
                    </strong>

                    <div class="project-tags">
                        ${tagsHtml}
                    </div>
                </div>

                <p class="project-description">
                    ${safeDescription}
                </p>

                <div class="project-meta">
                    <strong class="click-num">${displayClicks}</strong> clicks · ${project.time}
                </div>
            </div>

            <div class="project-money">
                <strong>${displayMoney}</strong>
                <span data-i18n="funded">funded</span>
            </div>
        </article>
        `;
    }).join("");

    if (typeof renderPagination === 'function') {
        renderPagination(totalPages);
    }
}

/* =========================
   PAGINATION & OTHER UTILS
========================= */

function renderPagination(totalPages) {
    const pagination = document.getElementById("pagination");
    if (!pagination) return;

    let html = "";
    html += `<button data-page="1" ${currentPage === 1 ? "disabled" : ""}>${translations[currentLanguage].firstPage}</button>`;
    html += `<button data-page="${Math.max(1, currentPage - 1)}" ${currentPage === 1 ? "disabled" : ""}>${translations[currentLanguage].previousPage}</button>`;

    let pages = [];
    if (totalPages <= 7) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
        pages.push(1);
        if (currentPage > 4) pages.push("...");
        const start = Math.max(2, currentPage - 1);
        const end = Math.min(totalPages - 1, currentPage + 1);
        for (let i = start; i <= end; i++) pages.push(i);
        if (currentPage < totalPages - 3) pages.push("...");
        pages.push(totalPages);
    }

    pages.forEach(page => {
        if (page === "...") {
            html += `<span>...</span>`;
            return;
        }
        html += `<button class="${currentPage === page ? "active" : ""}" data-page="${page}">${page}</button>`;
    });

    html += `<button data-page="${Math.min(totalPages, currentPage + 1)}" ${currentPage === totalPages ? "disabled" : ""}>${translations[currentLanguage].nextPage}</button>`;

    pagination.innerHTML = html;

    pagination.querySelectorAll("button[data-page]").forEach(button => {
        button.addEventListener("click", () => {
            currentPage = Number(button.dataset.page);
            fetchProjectData();
            document.getElementById("leaderboard").scrollIntoView({ behavior: "smooth", block: "start" });
        });
    });
}

/* =========================
   ONLINE USERS
========================= */

let onlineUsers = 0;

async function updateOnlineUsers() {
    try {
        const res = await fetch(`${API_BASE}/online`);
        const result = await res.json();
        if (result.success && result.data && result.data.onlineUsers !== undefined) {
            onlineUsers = result.data.onlineUsers;
            // // 加上基数 100
            // onlineUsers = Number(result.data.onlineUsers) + 100;
        }
    } catch (err) { 
        // 接口失败时的兜底默认人数（100 + 0）
        // onlineUsers = 100;
    }

    const onlineElem = document.getElementById("onlineCount");
    const navElem = document.getElementById("navOnline");
    if (onlineElem) onlineElem.textContent = onlineUsers.toLocaleString();
    if (navElem) navElem.textContent = onlineUsers.toLocaleString();
}

setInterval(() => {
    sendHeartbeat();
    updateOnlineUsers();
}, 5000);

/* =========================
   ESTIMATED RANK & MODAL
========================= */

// const bidInput = document.getElementById("bidAmount");
// const rankElement = document.getElementById("estimatedRank");

// function calculateRank() {
//     if (!bidInput || !rankElement) return;
//     const amount = Number(bidInput.value) || 0;
//     let rank;

//     if (amount >= 20000) rank = 1;
//     else if (amount >= 18000) rank = 2;
//     else if (amount >= 16000) rank = 3;
//     else if (amount >= 14000) rank = 4;
//     else if (amount >= 10000) rank = 8;
//     else if (amount >= 5000) rank = 19;
//     else if (amount >= 1000) rank = 31;
//     else rank = 43;

//     rankElement.textContent = rank;
// }

// if (bidInput) {
//     bidInput.addEventListener("input", calculateRank);
// }


/* =========================
   ESTIMATED RANK & MODAL (FRONTEND REALTIME)
========================= */

/* =========================
   ESTIMATED RANK & MODAL
========================= */

const bidInput = document.getElementById("bidAmount");
const rankElement = document.getElementById("estimatedRank");

let rankDebounceTimer = null;
let cachedHotTotal = null; // 缓存热度榜总数，避免重复请求后台

async function calculateRank() {
    if (!bidInput || !rankElement) return;

    const amount = parseFloat(bidInput.value) || 0;

    // 1. 如果输入 <= 0，直接向后台获取热度榜的项目总数并显示为最后一位
    if (amount <= 0) {
        try {
            // 如果未缓存过，从后台获取热度榜 (mode=clicks) 的数据
            if (cachedHotTotal === null) {
                const res = await fetch(`${API_BASE}/rankings?mode=clicks&page=1`);
                const result = await res.json();
                if (result.success && result.data) {
                    cachedHotTotal = result.data.total ?? (result.data.items ? result.data.items.length : 0);
                }
            }
            const hotTotal = cachedHotTotal || 0;
            rankElement.textContent = hotTotal > 0 ? hotTotal + 1 : 1;
        } catch (err) {
            console.error("获取热度榜总数失败:", err);
            rankElement.textContent = "--";
        }
        return;
    }

    // 2. 如果当前榜单没有任何项目，默认预估为第 1 名
    if (!projects || projects.length === 0) {
        rankElement.textContent = 1;
        return;
    }

    // 3. 输入大于 0 时，统计资金 (funded) 大于或等于当前输入金额的数量
    let higherBidCount = 0;
    for (let i = 0; i < projects.length; i++) {
        const itemFunded = parseFloat(projects[i].funded) || 0;
        if (itemFunded >= amount) {
            higherBidCount++;
        }
    }

    // 4. 计算预计排名并渲染
    rankElement.textContent = higherBidCount + 1;
}

// 绑定输入事件：防抖 200ms 处理打字输入
if (bidInput) {
    bidInput.addEventListener("input", () => {
        clearTimeout(rankDebounceTimer);
        rankDebounceTimer = setTimeout(calculateRank, 200);
    });
}
const modal = document.getElementById("paymentModal");
const boostButton = document.getElementById("boostButton");
const closeModal = document.getElementById("closeModal");
const paymentDomain = document.getElementById("paymentDomain");
const paymentAmount = document.getElementById("paymentAmount");
const paymentLogo = document.getElementById("paymentLogo");

if (boostButton) {
    boostButton.addEventListener("click", () => {
        const inputUrl = document.getElementById("projectUrl").value.trim();
        const amount = Number(bidInput.value);

        if (!inputUrl) {
            showToast(currentLanguage === "zh" ? "请输入项目网址" : "Please enter your project URL");
            return;
        }

        // 校验分类：获取当前选中的分类标签
        const activeTags = Array.from(document.querySelectorAll("#projectKeywordsContainer .tag.active"))
            .map(t => t.textContent.trim());

        if (activeTags.length === 0) {
            showToast(currentLanguage === "zh" ? "请至少选择 1 个项目分类" : "Please select at least 1 category");
            return;
        }

        if (activeTags.length > 2) {
            showToast(currentLanguage === "zh" ? "最多只能选择 2 个分类" : "You can select up to 2 categories");
            return;
        }

        const normalized = normalizeUrl(inputUrl);
        // ...后续逻辑保持不变
        const domain = getDomain(normalized);

        paymentDomain.textContent = domain;
        paymentAmount.textContent = formatMoney(amount);
        paymentLogo.src = getLogoUrl(normalized);

        paymentLogo.onerror = () => {
            paymentLogo.onerror = null;
            paymentLogo.src = DEFAULT_LOGO_SVG;
        };

        modal.classList.remove("hidden");
    });
}

if (closeModal) closeModal.addEventListener("click", () => modal.classList.add("hidden"));
if (modal) {
    modal.addEventListener("click", event => {
        if (event.target === modal) modal.classList.add("hidden");
    });
}
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && modal) modal.classList.add("hidden");
});

/* =========================
   SUBMISSION LOGIC
========================= */

function validateAndGetFormData(isFree = false) {
    const summaryInput = document.getElementById("projectSummary").value.trim();
    const emailInput = document.getElementById("contactEmail").value.trim();
    const emailReg = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!summaryInput) {
        showToast(currentLanguage === "zh" ? "请输入项目简介" : "Please enter your project tagline");
        return null;
    }

    if (!emailInput || !emailReg.test(emailInput)) {
        showToast(currentLanguage === "zh" ? "请输入有效的电子邮箱地址" : "Please enter a valid email address");
        return null;
    }

    const activeTags = Array.from(document.querySelectorAll("#projectKeywordsContainer .tag.active"))
        .map(t => t.textContent.trim());

    // 必填校验：未选择分类时拦截
    if (activeTags.length === 0) {
        showToast(currentLanguage === "zh" ? "请至少选择 1 个项目分类" : "Please select at least 1 category");
        return null;
    }

    // 数量限制校验：超过 2 个分类时拦截
    if (activeTags.length > 2) {
        showToast(currentLanguage === "zh" ? "最多只能选择 2 个分类" : "You can select up to 2 categories");
        return null;
    }

    const finalAmount = isFree ? 0 : (Number(bidInput.value) || 0);

    return {
        url: document.getElementById("projectUrl").value.trim(),
        amount: finalAmount,
        summary: summaryInput,
        email: emailInput,
        categories: activeTags, // 直接使用实际选中的数组，移除 ['SaaS'] 默认值
        isPaid: !isFree
    };
}

async function submitProjectToBackend(formData) {
    try {
        const payload = {
            url: formData.url,
            email: formData.email,
            description: formData.summary,
            keywords: formData.categories,
            categories: formData.categories,
            isPaid: formData.isPaid,
            amount: formData.amount,
            provider: 'paypal'
        };

        const res = await fetch(`${API_BASE}/projects`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await res.json();

        if (!res.ok) {
            return {
                success: false,
                message: result.message || (res.status === 409 ? "该项目网址已存在" : "提交失败")
            };
        }

        return result;
    } catch (err) {
        console.error("后台存储异常", err);
        return { success: false, message: err.message || "网络请求异常" };
    }
}

// document.getElementById("paymentButton").addEventListener("click", async () => {
//     const formData = validateAndGetFormData(false);
//     if (!formData) return;

//     const res = await submitProjectToBackend(formData);

//     if (!res.success) {
//         showToast(res.message || (currentLanguage === "zh" ? "提交失败，项目网址可能已存在" : "Submission failed, URL may already exist"));
//         return;
//     }

//     fetchProjectData();
//     fetchTop5Data(); // 提交新项目后刷新 Top 5
//     showToast(currentLanguage === "zh" ? "支付并提交成功！项目已加入排行榜。" : "Paid and submitted successfully! Project added to leaderboard.");
//     modal.classList.add("hidden");
// });



/* ========================================================
   修复：点击支付按钮时，只渲染 PayPal SDK，不提示成功
======================================================== */

document.getElementById("paymentButton").addEventListener("click", async () => {
    // 1. 表单基础校验
    const formData = validateAndGetFormData(false);
    if (!formData) return;

    // 2. 先把项目提交到后端，拿到数据库生成的 UUID projectId
    const submitRes = await submitProjectToBackend(formData);

    if (!submitRes.success || !submitRes.data || !submitRes.data.id) {
        showToast(submitRes.message || "创建项目失败，请检查网址是否重复");
        return;
    }

    // 获取数据库真正的 UUID (比如 "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11")
    const realProjectId = submitRes.data.id;

    // 3. 隐藏原生按钮，准备渲染 PayPal SDK 容器
    const payBtn = document.getElementById("paymentButton");
    let paypalContainer = document.getElementById("modal-paypal-container");

    if (!paypalContainer) {
        paypalContainer = document.createElement("div");
        paypalContainer.id = "modal-paypal-container";
        paypalContainer.style.marginTop = "15px";
        payBtn.parentNode.insertBefore(paypalContainer, payBtn.nextSibling);
    }

    payBtn.style.display = "none";
    paypalContainer.innerHTML = "";

    if (typeof paypal === "undefined") {
        showToast(currentLanguage === "zh" ? "PayPal SDK 未加载，请检查网络" : "PayPal SDK not loaded");
        payBtn.style.display = "block";
        return;
    }

    // 4. 使用真正的 realProjectId 调起 PayPal 下单
    paypal.Buttons({
        style: {
            layout: 'vertical',
            color: 'gold',
            shape: 'rect',
            label: 'paypal'
        },

        createOrder: async function () {
            const res = await fetch(`${API_BASE}/payments/create-order`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    projectId: realProjectId, // 👈 传真实的 UUID，不再传 "6666.com"
                    amount: formData.amount
                })
            });

            const data = await res.json();
            if (!data.success) {
                showToast(data.message || "创建订单失败");
                throw new Error(data.message);
            }

            return data.orderId;
        },

        onApprove: async function (data) {
            try {
                // 向后端发起扣款核销
                const captureRes = await fetch(`${API_BASE}/payments/capture-order`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        orderId: data.orderID,
                        projectId: realProjectId // 👈 传真实的 UUID
                    })
                });

                const captureResult = await captureRes.json();

                if (captureResult.success) {
                    fetchProjectData();
                    fetchTop5Data();
                    showToast(currentLanguage === "zh" ? "🎉 支付并提交成功！项目已加入排行榜。" : "Paid and submitted successfully!");
                    modal.classList.add("hidden");
                } else {
                    showToast("支付核销失败: " + (captureResult.message || "请重试"));
                }
            } catch (err) {
                console.error("Capture Error:", err);
                showToast("支付处理异常，请重试");
            } finally {
                payBtn.style.display = "block";
                paypalContainer.innerHTML = "";
            }
        },

        onError: function (err) {
            console.error("PayPal Error:", err);
            showToast(currentLanguage === "zh" ? "支付发生错误或已取消" : "Payment error or cancelled");
            payBtn.style.display = "block";
            paypalContainer.innerHTML = "";
        }
    }).render("#modal-paypal-container");
});




document.getElementById("skipSubmitBtn").addEventListener("click", async () => {
    const formData = validateAndGetFormData(true);
    if (!formData) return;

    const res = await submitProjectToBackend(formData);

    if (!res.success) {
        showToast(res.message || (currentLanguage === "zh" ? "提交失败，项目网址可能已存在" : "Submission failed, URL may already exist"));
        return;
    }

    fetchProjectData();
    fetchTop5Data(); // 提交新项目后刷新 Top 5
    showToast(currentLanguage === "zh" ? "已免费提交！金额设为 $0 并成功加入排行榜。" : "Submitted for free! Amount set to $0 and added to leaderboard.");
    modal.classList.add("hidden");
});


// ... 你现有的代码（例如 fetchProjectData、renderLeaderboard 等） ...


/* ========================================================
   赞助/竞价弹窗与 PayPal 支付逻辑 (Fund Modal & PayPal SDK)
======================================================== */

let currentSelectedProjectId = null;

/**
 * 打开赞助弹窗，并动态加载 PayPal 按钮
 */
function openFundModal(projectId, projectName) {
    currentSelectedProjectId = projectId;

    // 设置项目名称
    const nameElem = document.getElementById("modalProjectName");
    if (nameElem) nameElem.textContent = projectName || `Project #${projectId}`;

    // 显示弹窗
    const modal = document.getElementById("fundModal");
    if (modal) modal.style.display = "flex";

    // 清空并重新渲染 PayPal 按钮
    renderPayPalButtons(projectId);
}

/**
 * 关闭赞助弹窗
 */
function closeFundModal() {
    const modal = document.getElementById("fundModal");
    if (modal) modal.style.display = "none";

    // 清空容器，防止重新打开时重复渲染
    const container = document.getElementById("paypal-button-container");
    if (container) container.innerHTML = "";

    currentSelectedProjectId = null;
}

/**
 * 渲染 PayPal 按钮组件
 */
function renderPayPalButtons(projectId) {
    const container = document.getElementById("paypal-button-container");
    if (!container) return;

    container.innerHTML = ""; // 先清空旧按钮

    if (typeof paypal === "undefined") {
        container.innerHTML = "<p style='color:red;'>PayPal SDK 无法加载，请检查网络或 Client ID 配置</p>";
        return;
    }

    paypal.Buttons({
        style: {
            layout: 'vertical',
            color: 'gold',
            shape: 'rect',
            label: 'paypal'
        },

        // 1. 创建订单（请求后端 API）
        createOrder: async function () {
            const amountInput = document.getElementById("fundAmountInput");
            // const amount = amountInput ? amountInput.value : "10.00";
            const amount = amountInput ? parseFloat(amountInput.value) || 0.1 : 0.1;

            const res = await fetch("/api/payments/create-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ projectId, amount })
            });

            const data = await res.json();
            if (!data.success) {
                alert("创建订单失败: " + (data.message || "未知错误"));
                throw new Error(data.message);
            }

            return data.orderId;
        },

        // 2. 授权成功，执行扣款（请求后端 API）
        onApprove: async function (data) {
            const res = await fetch("/api/payments/capture-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    orderId: data.orderID,
                    projectId: projectId
                })
            });

            const captureResult = await res.json();

            if (captureResult.success) {
                alert("🎉 赞助成功！排行榜数据已更新。");
                closeFundModal();

                // 重新刷新排行榜列表
                if (typeof fetchProjectData === "function") {
                    fetchProjectData();
                }
            } else {
                alert("支付核销失败：" + (captureResult.message || "请联系管理员"));
            }
        },

        // 3. 错误处理
        onError: function (err) {
            console.error("PayPal Error:", err);
            alert("支付过程中触发错误，请重试或检查控制台。");
        }
    }).render("#paypal-button-container");
}

/* =========================
   TOAST
========================= */

let toastTimer;

function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

/* =========================
   INITIALIZE
========================= */


initSession();
updateLanguage();
calculateRank();

// 初始化加载公共预设关键词并渲染 Tag 与下拉搜索框
loadPresetKeywords();

// 分别加载 Top 5（保持固定）和 排行榜（响应搜索）
fetchTop5Data();
fetchProjectData();
updateOnlineUsers();