// FC 27 PC 端实时行情 & 每日更新客户端
// 数据接口：FUTMCP REST API (https://futmcp.com/v1/...) — 支持 PC 与主机双平台，无需登录 EA 账号

const STORAGE_SETTINGS = "fc27_settings_v1";
const STORAGE_PORTFOLIO = "fc27_portfolio_v1";

const DEFAULT_SETTINGS = {
  apiBase: "https://futmcp.com",
  apiKey: "",
};

const state = {
  activeTab: "market",
  activeSubTab: "new",
  settings: loadSettings(),
  portfolio: loadPortfolio(),
  currentModalItem: null,
  loadedUpdates: { new: false, sbcs: false, events: false },
  lastMarketQuery: null,
};

// ==================== 基础工具函数 ====================

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.settings));
}

function loadPortfolio() {
  try {
    const raw = localStorage.getItem(STORAGE_PORTFOLIO);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePortfolio() {
  localStorage.setItem(STORAGE_PORTFOLIO, JSON.stringify(state.portfolio));
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function setApiStatus(ok) {
  const dot = document.getElementById("apiStatusDot");
  dot.classList.remove("ok", "err");
  dot.classList.add(ok ? "ok" : "err");
}

function formatCoins(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "暂无报价";
  return Math.round(Number(val)).toLocaleString("zh-CN");
}

function formatTimeAgo(unixSec) {
  if (!unixSec) return "";
  const ts = unixSec > 1e12 ? Math.floor(unixSec / 1000) : Number(unixSec);
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (diff < 60) return "刚刚更新";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  return `${Math.floor(diff / 86400)} 天前`;
}

function formatCountdown(unixSec) {
  if (!unixSec) return "长期 / 未知截止";
  const ts = unixSec > 1e12 ? Math.floor(unixSec / 1000) : Number(unixSec);
  const diff = ts - Math.floor(Date.now() / 1000);
  if (diff <= 0) return "已截止";
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  if (d > 0) return `剩余 ${d}天 ${h}小时`;
  if (h > 0) return `剩余 ${h}小时 ${m}分`;
  return `剩余 ${m}分钟`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==================== API 请求层 ====================

async function apiGet(path, params = {}) {
  const base = (state.settings.apiBase || DEFAULT_SETTINGS.apiBase).replace(/\/+$/, "");
  const url = new URL(base + path);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      url.searchParams.set(k, String(v));
    }
  });

  const headers = { Accept: "application/json" };
  if (state.settings.apiKey && state.settings.apiKey.trim()) {
    headers["Authorization"] = `Bearer ${state.settings.apiKey.trim()}`;
  }

  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error("请求超时（15秒）。若手机直连 futmcp.com 较慢，请在「设置」中填入 Cloudflare Worker 中转地址或开启代理。"));
    }, 15000);
  });

  try {
    const res = await Promise.race([
      fetch(url.toString(), {
        method: "GET",
        headers,
      }),
      timeoutPromise,
    ]);
    clearTimeout(timerId);
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}${errBody ? ": " + errBody.slice(0, 120) : ""}`);
    }
    const data = await res.json();
    setApiStatus(true);
    return data;
  } catch (err) {
    clearTimeout(timerId);
    setApiStatus(false);
    throw err;
  }
}

// ==================== 兼容解析器（防止第三方字段细微变动） ====================

function extractPlatformPrice(item, platform) {
  if (!item || typeof item !== "object") return { price: null, readAt: null };
  const prices = item.prices || {};
  const raw = prices[platform] ?? item[`price_${platform}`] ?? item[`${platform}_price`];

  if (typeof raw === "number") {
    return { price: raw, readAt: item.observed_at || null };
  }
  if (raw && typeof raw === "object") {
    const val = raw.price ?? raw.lowest ?? raw.buy_now ?? raw.value ?? raw.min ?? null;
    const readAt = raw.read_at ?? raw.observed_at ?? raw.updated_at ?? item.observed_at ?? null;
    return { price: typeof val === "number" ? val : (val ? Number(val) : null), readAt };
  }
  return { price: null, readAt: null };
}

function normalizeItem(raw) {
  const pc = extractPlatformPrice(raw, "pc");
  const consoleP = extractPlatformPrice(raw, "console");
  return {
    id: String(raw.id ?? raw.item_id ?? ""),
    asset_id: raw.asset_id ?? null,
    name: raw.name || raw.player_name || "未知球员",
    rating: Number(raw.rating ?? raw.ovr ?? 0),
    position: raw.position || raw.pos || "--",
    version: raw.version || (raw.special ? "特殊卡" : "普金"),
    special: Boolean(raw.special),
    club: raw.club || "",
    league: raw.league || "",
    nation: raw.nation || "",
    pcPrice: pc.price,
    pcReadAt: pc.readAt,
    consolePrice: consoleP.price,
    raw,
  };
}

function extractHistoryPoints(data, platform) {
  if (!data) return [];
  const pObj = data[platform] || data.prices?.[platform] || data.series?.[platform] || null;
  let arr = [];
  if (Array.isArray(pObj)) {
    arr = pObj;
  } else if (pObj && Array.isArray(pObj.points)) {
    arr = pObj.points;
  } else if (pObj && Array.isArray(pObj.history)) {
    arr = pObj.history;
  } else if (Array.isArray(data.points)) {
    arr = data.points;
  }

  return arr
    .map((pt) => {
      if (Array.isArray(pt) && pt.length >= 2) {
        return { t: Number(pt[0]), p: Number(pt[1]) };
      }
      if (pt && typeof pt === "object") {
        return {
          t: Number(pt.time ?? pt.timestamp ?? pt.t ?? 0),
          p: Number(pt.price ?? pt.p ?? pt.value ?? 0),
        };
      }
      return null;
    })
    .filter((pt) => pt && pt.p > 0);
}

// ==================== TAB 1: PC 实时查价 ====================

async function fetchMarket(params, labelText = "") {
  const listEl = document.getElementById("marketList");
  const metaEl = document.getElementById("marketMeta");
  listEl.innerHTML = `<div class="empty-state">正在从 FUTMCP 拉取 PC 端最新价格...</div>`;
  state.lastMarketQuery = { params, labelText };

  try {
    const res = await apiGet("/v1/items", params);
    const rawList = Array.isArray(res) ? res : (res.items || res.data || []);
    const items = rawList.map(normalizeItem);

    const obs = res.observed_at ? formatTimeAgo(res.observed_at) : "实时";
    const staleWarn = res.stale ? " · ⚠ 数据超过30分钟未刷新" : "";
    metaEl.innerHTML = `<span>${escapeHtml(labelText || "PC 市场查询")}（共 ${items.length} 条）</span><span>${obs}${staleWarn}</span>`;

    if (!items.length) {
      listEl.innerHTML = `<div class="empty-state">未找到匹配球员。请尝试输入球员英文姓氏（例如 Mbappe、Salah、Yamal）或调整评分筛选。</div>`;
      return;
    }

    listEl.innerHTML = items.map(renderPlayerCardHtml).join("");
    bindPlayerCardEvents(listEl, items);
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试加载", () => fetchMarket(params, labelText));
  }
}

function renderPlayerCardHtml(item) {
  const badgeClass = item.special ? "special" : (item.rating < 75 ? "silver" : "");
  const pcText = item.pcPrice !== null ? formatCoins(item.pcPrice) : "暂无 PC 价";
  const pcClass = item.pcPrice !== null ? "pc-price" : "pc-price null-price";
  const consoleText = item.consolePrice !== null ? `主机 ${formatCoins(item.consolePrice)}` : "主机暂无";
  const metaLine = [item.club, item.league, item.nation].filter(Boolean).join(" · ");

  return `
    <div class="player-card" data-id="${escapeHtml(item.id)}">
      <div class="rating-badge ${badgeClass}">
        <span class="rating-num">${item.rating || "--"}</span>
        <span class="rating-pos">${escapeHtml(item.position)}</span>
      </div>
      <div class="player-info">
        <div class="player-name">${escapeHtml(item.name)}</div>
        <div class="player-meta">${escapeHtml(metaLine || "EA FC 27 Ultimate Team")}</div>
        <span class="version-tag">${escapeHtml(item.version)}</span>
      </div>
      <div class="player-price-col">
        <div class="${pcClass}">${pcText}</div>
        <div class="console-ref">${consoleText}</div>
        <button class="btn-watch-mini" data-watch-id="${escapeHtml(item.id)}">+ 盯盘</button>
      </div>
    </div>
  `;
}

function bindPlayerCardEvents(container, items) {
  const map = new Map(items.map((i) => [i.id, i]));
  container.querySelectorAll(".player-card").forEach((card) => {
    card.addEventListener("click", (e) => {
      const watchBtn = e.target.closest("[data-watch-id]");
      const item = map.get(card.dataset.id);
      if (!item) return;
      if (watchBtn) {
        e.stopPropagation();
        openPlayerModal(item, true);
      } else {
        openPlayerModal(item, false);
      }
    });
  });
}

function runMarketSearch() {
  const q = document.getElementById("searchInput").value.trim();
  const sort = document.getElementById("sortSelect").value;
  const ratingRange = document.getElementById("ratingFilter").value;

  const params = {
    price_platform: "pc",
    sort,
    limit: 30,
  };

  if (q) {
    params.q = q;
  } else {
    params.price_min = 1;
    if (!ratingRange) {
      params.rating_min = 85;
    }
  }

  if (ratingRange) {
    const [rMin, rMax] = ratingRange.split("-");
    params.rating_min = rMin;
    params.rating_max = rMax;
  }

  if (sort === "price_asc" || sort === "price_desc") {
    params.price_min = 1;
  }

  document.querySelectorAll("#quickFilterRow .chip").forEach((c) => c.classList.remove("active"));
  fetchMarket(params, q ? `搜索「${q}」` : "条件筛选");
}

function runPreset(preset) {
  document.getElementById("searchInput").value = "";
  document.getElementById("ratingFilter").value = "";

  if (preset === "top") {
    document.getElementById("sortSelect").value = "price_desc";
    fetchMarket(
      { rating_min: 88, price_platform: "pc", price_min: 10000, sort: "price_desc", limit: 30 },
      "PC 热门高评 88+"
    );
    return;
  }

  const m = preset.match(/^fodder(\d+)$/);
  if (m) {
    const r = Number(m[1]);
    document.getElementById("sortSelect").value = "price_asc";
    document.getElementById("ratingFilter").value = `${r}-${r}`;
    fetchMarket(
      { rating_min: r, rating_max: r, price_platform: "pc", price_min: 1, sort: "price_asc", limit: 25 },
      `PC 最便宜 ${r} 评分狗粮`
    );
  }
}

// ==================== 球员详情 & 24H/7D SVG 走势图 ====================

async function openPlayerModal(item, focusWatch = false) {
  state.currentModalItem = item;
  document.getElementById("modalPlayerName").textContent = `${item.rating} ${item.name} (${item.position})`;
  document.getElementById("modalPlayerSub").textContent = [item.version, item.club, item.league, item.nation]
    .filter(Boolean)
    .join(" · ");
  document.getElementById("modalPcPrice").textContent = item.pcPrice !== null ? `${formatCoins(item.pcPrice)} 金币` : "暂无 PC 价";
  document.getElementById("modalPcTime").textContent = item.pcReadAt ? `确认时间：${formatTimeAgo(item.pcReadAt)}` : "";
  document.getElementById("modalConsolePrice").textContent =
    item.consolePrice !== null ? `${formatCoins(item.consolePrice)} 金币` : "暂无";
  document.getElementById("modalRawJson").textContent = JSON.stringify(item.raw, null, 2);

  // 预填盯盘表单
  const existing = state.portfolio.find((p) => p.id === item.id);
  document.getElementById("watchBuyPrice").value = existing ? existing.buyPrice : (item.pcPrice || "");
  document.getElementById("watchQty").value = existing ? existing.qty : 1;
  document.getElementById("watchTargetPrice").value = existing?.targetPrice || "";

  document.getElementById("playerModal").classList.remove("hidden");
  document.querySelectorAll(".chart-range-btns .mini-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.hours === "24");
  });

  loadPriceHistory(item.id, 24);

  if (focusWatch) {
    setTimeout(() => document.getElementById("watchBuyPrice").focus(), 200);
  }
}

async function loadPriceHistory(itemId, hours = 24) {
  const container = document.getElementById("chartContainer");
  const statsEl = document.getElementById("chartStats");
  container.innerHTML = `<div class="empty-state small">正在加载 PC 端 ${hours} 小时走势...</div>`;
  statsEl.innerHTML = "";

  try {
    const res = await apiGet(`/v1/items/${encodeURIComponent(itemId)}/prices`, { hours });
    const points = extractHistoryPoints(res, "pc");

    if (points.length < 2) {
      container.innerHTML = `<div class="empty-state small">该卡在最近 ${hours} 小时内 PC 端成交/报价记录不足，暂无法绘线。</div>`;
      return;
    }

    const prices = points.map((d) => d.p);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const firstP = prices[0];
    const lastP = prices[prices.length - 1];
    const diffPct = firstP > 0 ? (((lastP - firstP) / firstP) * 100).toFixed(1) : "0.0";

    const w = 320;
    const h = 130;
    const padX = 8;
    const padY = 14;
    const spanY = Math.max(1, maxP - minP);

    const coords = points.map((pt, idx) => {
      const x = padX + (idx / (points.length - 1)) * (w - padX * 2);
      const y = h - padY - ((pt.p - minP) / spanY) * (h - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const lineColor = lastP >= firstP ? "#22c55e" : "#ef4444";
    const areaPoints = `${padX},${h - padY} ${coords.join(" ")} ${w - padX},${h - padY}`;

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="135" preserveAspectRatio="none">
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.32" />
            <stop offset="100%" stop-color="${lineColor}" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <polygon points="${areaPoints}" fill="url(#chartGrad)" />
        <polyline points="${coords.join(" ")}" fill="none" stroke="${lineColor}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
    `;

    statsEl.innerHTML = `
      <span>最低：${formatCoins(minP)}</span>
      <span>最高：${formatCoins(maxP)}</span>
      <span class="${Number(diffPct) >= 0 ? "profit-pos" : "profit-neg"}">区间涨跌：${Number(diffPct) >= 0 ? "+" : ""}${diffPct}%</span>
    `;
  } catch (err) {
    container.innerHTML = `<div class="empty-state small">走势加载失败：${escapeHtml(err.message)}</div>`;
  }
}

// ==================== TAB 2: 每日更新 / SBC / 活动 ====================

async function loadNewContent() {
  const listEl = document.getElementById("newContentList");
  const metaEl = document.getElementById("newMeta");
  listEl.innerHTML = `<div class="empty-state">正在拉取 FC 27 每日上新与即将截止内容...</div>`;

  try {
    const res = await apiGet("/v1/new");
    state.loadedUpdates.new = true;

    const obs = res.observed_at || res.until ? formatTimeAgo(res.observed_at || res.until) : "刚刚";
    metaEl.innerHTML = `<span>近 48 小时上新 & 48 小时内截止</span><span>${obs}</span>`;

    // 兼容提取各类字段
    const newEvents = res.events || res.new_events || res.new?.events || [];
    const newSbcs = res.sbcs || res.sbc_sets || res.new_sbcs || res.new?.sbcs || [];
    const endingEvents = res.ending_events || res.ending?.events || [];
    const endingSbcs = res.ending_sbcs || res.ending_sbc_sets || res.ending?.sbcs || [];

    let html = "";

    if (newEvents.length) {
      html += `<div class="section-heading">🆕 新上线活动 / 卡池 / 进化 (${newEvents.length})</div>`;
      html += newEvents.map((ev) => renderSimpleEventCard(ev, "上新", "pill-new")).join("");
    }
    if (newSbcs.length) {
      html += `<div class="section-heading">🧩 新上线 SBC (${newSbcs.length})</div>`;
      html += newSbcs.map((s) => renderSimpleSbcCard(s, "新SBC", "pill-new")).join("");
    }
    if (endingSbcs.length) {
      html += `<div class="section-heading">⏳ 48小时内即将截止 SBC (${endingSbcs.length})</div>`;
      html += endingSbcs.map((s) => renderSimpleSbcCard(s, "即将截止", "pill-end")).join("");
    }
    if (endingEvents.length) {
      html += `<div class="section-heading">⏳ 48小时内即将截止活动 (${endingEvents.length})</div>`;
      html += endingEvents.map((ev) => renderSimpleEventCard(ev, "即将截止", "pill-end")).join("");
    }

    if (!html) {
      html = `<div class="empty-state">最近 48 小时暂无新上线的活动或即将截止内容。</div>`;
    }

    html += `
      <details class="raw-json-details">
        <summary>查看 /v1/new 原始 JSON</summary>
        <pre>${escapeHtml(JSON.stringify(res, null, 2))}</pre>
      </details>
    `;

    listEl.innerHTML = html;
    bindEventCardClicks(listEl);
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试拉取", loadNewContent);
  }
}

function renderSimpleEventCard(ev, pillText, pillClass) {
  const id = ev.id ?? ev.event_id ?? "";
  const title = ev.name || ev.title || `活动 #${id}`;
  const kind = ev.kind || ev.type || ev.category || "";
  const endTs = ev.end_time || ev.ends_at || ev.expires_at;
  const count = ev.item_count != null ? ` · 包含 ${ev.item_count} 张卡` : "";

  return `
    <div class="update-card clickable-event" data-event-id="${escapeHtml(id)}" data-event-name="${escapeHtml(title)}">
      <div class="update-card-top">
        <div class="update-title">${escapeHtml(title)}</div>
        <span class="pill ${pillClass}">${escapeHtml(pillText)}</span>
      </div>
      <div class="update-sub">
        ${kind ? escapeHtml(kind.toUpperCase()) + " · " : ""}${formatCountdown(endTs)}${count}
      </div>
    </div>
  `;
}

function renderSimpleSbcCard(s, pillText, pillClass) {
  const title = s.name || s.title || "未命名 SBC";
  const endTs = s.end_time || s.ends_at || s.expires_at;
  const desc = s.description || "";
  const pcCost = s.cost?.pc ?? s.prices?.pc ?? s.pc_cost ?? null;
  const challenges = Array.isArray(s.challenges) ? s.challenges : [];

  let chalHtml = "";
  if (challenges.length) {
    chalHtml = `
      <details class="sbc-challenges">
        <summary>查看 ${challenges.length} 个挑战要求</summary>
        ${challenges
          .map((ch) => {
            const reqs = Array.isArray(ch.requirements) ? ch.requirements : [];
            const chCost = ch.cost?.pc ?? ch.prices?.pc ?? null;
            return `
              <div class="challenge-item">
                <div class="challenge-name">${escapeHtml(ch.name || "挑战")} ${chCost ? `· PC约 ${formatCoins(chCost)}` : ""}</div>
                ${
                  reqs.length
                    ? `<ul class="req-list">${reqs.map((r) => `<li>${escapeHtml(typeof r === "string" ? r : r.text || JSON.stringify(r))}</li>`).join("")}</ul>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </details>
    `;
  }

  return `
    <div class="update-card">
      <div class="update-card-top">
        <div class="update-title">${escapeHtml(title)}</div>
        <span class="pill ${pillClass}">${escapeHtml(pillText)}</span>
      </div>
      <div class="update-sub">
        ${formatCountdown(endTs)}${pcCost ? ` · PC 预估成本 ${formatCoins(pcCost)} 金币` : ""}
        ${desc ? `<br/>${escapeHtml(desc)}` : ""}
      </div>
      ${chalHtml}
    </div>
  `;
}

async function loadSbcs(q = "") {
  const listEl = document.getElementById("sbcList");
  const metaEl = document.getElementById("sbcMeta");
  listEl.innerHTML = `<div class="empty-state">正在加载进行中的 SBC...</div>`;

  try {
    const res = await apiGet("/v1/sbcs", q ? { q } : {});
    state.loadedUpdates.sbcs = true;
    const sets = Array.isArray(res) ? res : (res.sets || res.sbcs || []);
    const obs = res.observed_at ? formatTimeAgo(res.observed_at) : "实时";
    metaEl.innerHTML = `<span>当前进行中 ${sets.length} 个 SBC</span><span>${obs}</span>`;

    if (!sets.length) {
      listEl.innerHTML = `<div class="empty-state">没有匹配的进行中 SBC。</div>`;
      return;
    }

    listEl.innerHTML = sets
      .map((s) => renderSimpleSbcCard(s, s.repeatable ? "可重复" : "进行中", "pill-info"))
      .join("");
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试加载", () => loadSbcs(q));
  }
}

async function loadEvents() {
  const listEl = document.getElementById("eventsList");
  const metaEl = document.getElementById("eventsMeta");
  listEl.innerHTML = `<div class="empty-state">正在加载当前市场活动...</div>`;

  try {
    const res = await apiGet("/v1/events");
    state.loadedUpdates.events = true;
    const events = Array.isArray(res) ? res : (res.events || res.data || []);
    metaEl.innerHTML = `<span>共 ${events.length} 个市场活动（点击查看包含球员）</span>`;

    if (!events.length) {
      listEl.innerHTML = `<div class="empty-state">暂无进行中的市场活动数据。</div>`;
      return;
    }

    listEl.innerHTML = events
      .map((ev) => renderSimpleEventCard(ev, ev.kind || ev.type || "活动", "pill-info"))
      .join("");
    bindEventCardClicks(listEl);
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试加载", loadEvents);
  }
}

function bindEventCardClicks(container) {
  container.querySelectorAll(".clickable-event").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.eventId;
      const name = el.dataset.eventName;
      if (id) openEventModal(id, name);
    });
  });
}

async function openEventModal(eventId, eventName) {
  document.getElementById("eventModalTitle").textContent = eventName || "活动详情";
  document.getElementById("eventModalSub").textContent = "按 PC 端价格从高到低展示";
  const box = document.getElementById("eventModalItems");
  box.innerHTML = `<div class="empty-state">正在加载活动关联球员 PC 价格...</div>`;
  document.getElementById("eventModal").classList.remove("hidden");

  try {
    const res = await apiGet(`/v1/events/${encodeURIComponent(eventId)}`, {
      price_platform: "pc",
      sort: "price_desc",
      limit: 50,
    });
    const rawItems = res.items || [];
    const items = rawItems.map(normalizeItem);
    if (!items.length) {
      box.innerHTML = `<div class="empty-state">该活动暂未关联可交易球员卡。</div>`;
      return;
    }
    box.innerHTML = items.map(renderPlayerCardHtml).join("");
    bindPlayerCardEvents(box, items);
  } catch (err) {
    box.innerHTML = renderErrorCard(err.message, "重试", () => openEventModal(eventId, eventName));
  }
}

// ==================== TAB 3: 我的持仓 & 盯盘（本地存储，零封号） ====================

function renderPortfolio() {
  const listEl = document.getElementById("portfolioList");
  let totalCost = 0;
  let totalValue = 0;
  let totalNetProfit = 0;

  state.portfolio.forEach((p) => {
    const qty = Number(p.qty) || 1;
    const buy = Number(p.buyPrice) || 0;
    const cur = p.currentPcPrice != null ? Number(p.currentPcPrice) : buy;
    totalCost += buy * qty;
    totalValue += cur * qty;
    totalNetProfit += (Math.floor(cur * 0.95) - buy) * qty;
  });

  document.getElementById("pfTotalCost").textContent = formatCoins(totalCost);
  document.getElementById("pfTotalValue").textContent = formatCoins(totalValue);

  const roi = totalCost > 0 ? ((totalNetProfit / totalCost) * 100).toFixed(1) : "0.0";
  const pfEl = document.getElementById("pfNetProfit");
  pfEl.textContent = `${totalNetProfit >= 0 ? "+" : ""}${formatCoins(totalNetProfit)} (${totalNetProfit >= 0 ? "+" : ""}${roi}%)`;
  pfEl.className = `summary-val big ${totalNetProfit >= 0 ? "profit-pos" : "profit-neg"}`;

  if (!state.portfolio.length) {
    listEl.innerHTML = `<div class="empty-state">还没有添加盯盘或持仓球员，去「PC行情」页点任意球员的「+盯盘」即可记录。</div>`;
    return;
  }

  listEl.innerHTML = state.portfolio
    .map((p) => {
      const qty = Number(p.qty) || 1;
      const buy = Number(p.buyPrice) || 0;
      const cur = p.currentPcPrice != null ? Number(p.currentPcPrice) : null;
      const netEach = cur != null ? Math.floor(cur * 0.95) - buy : null;
      const netTotal = netEach != null ? netEach * qty : null;
      const hitTarget = p.targetPrice && cur != null && cur >= Number(p.targetPrice);

      return `
        <div class="pf-card ${hitTarget ? "hit-target" : ""}">
          <div class="pf-row-top">
            <div>
              <div class="player-name">${p.rating || ""} ${escapeHtml(p.name)} <span class="version-tag">${escapeHtml(p.version || "")}</span></div>
              <div class="player-meta">持仓 ${qty} 张${p.targetPrice ? ` · 目标价 ${formatCoins(p.targetPrice)}` : ""}${hitTarget ? " · 🔔 已到目标价！" : ""}</div>
            </div>
            <button class="btn-danger-sm" data-del-pf="${escapeHtml(p.id)}">移除</button>
          </div>
          <div class="pf-stats">
            <div>
              <div class="pf-stat-label">买入单价</div>
              <div class="pf-stat-val">${formatCoins(buy)}</div>
            </div>
            <div>
              <div class="pf-stat-label">PC 现价</div>
              <div class="pf-stat-val" style="color:var(--accent)">${cur != null ? formatCoins(cur) : "待刷新"}</div>
            </div>
            <div>
              <div class="pf-stat-label">税后净盈亏</div>
              <div class="pf-stat-val ${netTotal == null ? "" : netTotal >= 0 ? "profit-pos" : "profit-neg"}">
                ${netTotal == null ? "--" : `${netTotal >= 0 ? "+" : ""}${formatCoins(netTotal)}`}
              </div>
            </div>
          </div>
          <div class="pf-footer">
            <span>上次刷新：${p.updatedAt ? formatTimeAgo(p.updatedAt) : "刚添加"}</span>
            <span>保本卖出价：${formatCoins(Math.ceil(buy / 0.95))}</span>
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-del-pf]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.delPf;
      state.portfolio = state.portfolio.filter((x) => x.id !== id);
      savePortfolio();
      renderPortfolio();
      showToast("已从持仓中移除");
    });
  });
}

async function refreshAllPortfolioPrices() {
  if (!state.portfolio.length) {
    showToast("持仓列表为空");
    return;
  }
  const btn = document.getElementById("btnRefreshPortfolio");
  btn.disabled = true;
  btn.textContent = "正在刷新 PC 现价...";

  let okCount = 0;
  for (const entry of state.portfolio) {
    try {
      const res = await apiGet(`/v1/items/${encodeURIComponent(entry.id)}`);
      const item = normalizeItem(res.item || res);
      if (item.pcPrice !== null) {
        entry.currentPcPrice = item.pcPrice;
        entry.updatedAt = Math.floor(Date.now() / 1000);
        okCount++;
      }
    } catch {
      // 单条失败不中断其余刷新
    }
  }

  savePortfolio();
  renderPortfolio();
  btn.disabled = false;
  btn.textContent = "一键刷新全部 PC 现价";
  showToast(`已更新 ${okCount}/${state.portfolio.length} 张卡的 PC 现价`);
}

// ==================== 5% 税费计算器 ====================

function updateTaxCalc() {
  const buy = Number(document.getElementById("taxBuyInput").value);
  const sell = Number(document.getElementById("taxSellInput").value);
  const out = document.getElementById("taxCalcResult");

  if (!buy && !sell) {
    out.textContent = "输入买入价和卖出价，自动计算 5% 扣税与保本价。";
    return;
  }

  const breakEven = buy > 0 ? Math.ceil(buy / 0.95) : 0;
  const tax = sell > 0 ? Math.ceil(sell * 0.05) : 0;
  const received = sell > 0 ? Math.floor(sell * 0.95) : 0;
  const profit = sell > 0 && buy > 0 ? received - buy : null;

  out.innerHTML = `
    ${buy > 0 ? `• 保本卖出价：<strong>${formatCoins(breakEven)}</strong> 金币<br/>` : ""}
    ${sell > 0 ? `• EA 扣除 5% 税费：<strong>${formatCoins(tax)}</strong> 金币<br/>• 实际到手：<strong>${formatCoins(received)}</strong> 金币<br/>` : ""}
    ${
      profit !== null
        ? `• 税后净利润：<strong class="${profit >= 0 ? "profit-pos" : "profit-neg"}">${profit >= 0 ? "+" : ""}${formatCoins(profit)}</strong> 金币`
        : ""
    }
  `;
}

// ==================== 错误卡片 ====================

function renderErrorCard(msg, btnText, onRetry) {
  const id = "retry_" + Math.random().toString(36).slice(2, 8);
  setTimeout(() => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener("click", onRetry);
  }, 0);

  return `
    <div class="error-card">
      <div><strong>拉取数据失败</strong></div>
      <div style="margin-top:6px;">${escapeHtml(msg)}</div>
      <div style="margin-top:6px; font-size:11px; opacity:0.85;">
        提示：如果国内手机网络直连 futmcp.com 失败，可打开代理或在「设置」中填入 Cloudflare Worker 中转地址。
      </div>
      <button id="${id}" class="btn-secondary">${escapeHtml(btnText)}</button>
    </div>
  `;
}

// ==================== 事件绑定与初始化 ====================

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(`tab-${tab}`).classList.add("active");

  document.querySelectorAll(".bottom-nav .nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.tab === tab);
  });

  const titles = {
    market: "FC 27 实时行情",
    updates: "每日更新与 SBC",
    portfolio: "我的持仓与盯盘",
    settings: "网络与备份设置",
  };
  document.getElementById("pageTitle").textContent = titles[tab] || "FC 27 PC行情";

  if (tab === "updates") {
    if (state.activeSubTab === "new" && !state.loadedUpdates.new) loadNewContent();
    if (state.activeSubTab === "sbcs" && !state.loadedUpdates.sbcs) loadSbcs();
    if (state.activeSubTab === "events" && !state.loadedUpdates.events) loadEvents();
  }
  if (tab === "portfolio") {
    renderPortfolio();
  }
}

function init() {
  // 填充设置表单
  document.getElementById("apiBaseInput").value = state.settings.apiBase;
  document.getElementById("apiKeyInput").value = state.settings.apiKey;

  // 底部导航
  document.querySelectorAll(".bottom-nav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // 顶部快捷刷新
  document.getElementById("btnQuickRefresh").addEventListener("click", () => {
    if (state.activeTab === "market" && state.lastMarketQuery) {
      fetchMarket(state.lastMarketQuery.params, state.lastMarketQuery.labelText);
    } else if (state.activeTab === "updates") {
      if (state.activeSubTab === "new") loadNewContent();
      if (state.activeSubTab === "sbcs") loadSbcs(document.getElementById("sbcSearchInput").value.trim());
      if (state.activeSubTab === "events") loadEvents();
    } else if (state.activeTab === "portfolio") {
      refreshAllPortfolioPrices();
    }
  });

  // 搜索与筛选
  document.getElementById("btnSearch").addEventListener("click", runMarketSearch);
  document.getElementById("searchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") runMarketSearch();
  });
  document.getElementById("sortSelect").addEventListener("change", runMarketSearch);
  document.getElementById("ratingFilter").addEventListener("change", runMarketSearch);

  document.querySelectorAll("#quickFilterRow .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#quickFilterRow .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      runPreset(chip.dataset.preset);
    });
  });

  // 每日更新子标签
  document.querySelectorAll(".segment-control .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sub = btn.dataset.subtab;
      state.activeSubTab = sub;
      document.querySelectorAll(".segment-control .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".subtab-panel").forEach((p) => p.classList.remove("active"));
      document.getElementById(`subtab-${sub}`).classList.add("active");

      if (sub === "new" && !state.loadedUpdates.new) loadNewContent();
      if (sub === "sbcs" && !state.loadedUpdates.sbcs) loadSbcs();
      if (sub === "events" && !state.loadedUpdates.events) loadEvents();
    });
  });

  document.getElementById("btnSbcSearch").addEventListener("click", () => {
    loadSbcs(document.getElementById("sbcSearchInput").value.trim());
  });
  document.getElementById("sbcSearchInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") loadSbcs(document.getElementById("sbcSearchInput").value.trim());
  });

  // 走势图周期切换
  document.querySelectorAll(".chart-range-btns .mini-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.currentModalItem) return;
      document.querySelectorAll(".chart-range-btns .mini-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      loadPriceHistory(state.currentModalItem.id, Number(btn.dataset.hours));
    });
  });

  // 保存到持仓
  document.getElementById("btnSaveWatch").addEventListener("click", () => {
    const item = state.currentModalItem;
    if (!item) return;
    const buyPrice = Number(document.getElementById("watchBuyPrice").value) || 0;
    const qty = Math.max(1, Number(document.getElementById("watchQty").value) || 1);
    const targetPrice = Number(document.getElementById("watchTargetPrice").value) || null;

    const idx = state.portfolio.findIndex((p) => p.id === item.id);
    const record = {
      id: item.id,
      name: item.name,
      rating: item.rating,
      position: item.position,
      version: item.version,
      buyPrice,
      qty,
      targetPrice,
      currentPcPrice: item.pcPrice,
      updatedAt: Math.floor(Date.now() / 1000),
    };

    if (idx >= 0) state.portfolio[idx] = record;
    else state.portfolio.unshift(record);

    savePortfolio();
    document.getElementById("playerModal").classList.add("hidden");
    showToast(`已将 ${item.name} 加入持仓盯盘`);
  });

  // 持仓按钮与税费计算器
  document.getElementById("btnRefreshPortfolio").addEventListener("click", refreshAllPortfolioPrices);
  document.getElementById("btnOpenTaxCalc").addEventListener("click", () => {
    document.getElementById("taxModal").classList.remove("hidden");
  });
  document.getElementById("taxBuyInput").addEventListener("input", updateTaxCalc);
  document.getElementById("taxSellInput").addEventListener("input", updateTaxCalc);

  // 设置保存与测试
  document.getElementById("btnSaveSettings").addEventListener("click", () => {
    state.settings.apiBase = document.getElementById("apiBaseInput").value.trim() || DEFAULT_SETTINGS.apiBase;
    state.settings.apiKey = document.getElementById("apiKeyInput").value.trim();
    saveSettings();
    showToast("设置已保存");
  });

  document.getElementById("btnTestApi").addEventListener("click", async () => {
    const box = document.getElementById("testResultBox");
    box.classList.remove("hidden");
    box.textContent = "正在测试接口连通性...";
    const t0 = Date.now();
    try {
      const res = await apiGet("/v1/items", {
        rating_min: 86,
        rating_max: 86,
        price_platform: "pc",
        price_min: 1,
        sort: "price_asc",
        limit: 1,
      });
      const ms = Date.now() - t0;
      box.textContent = `✅ 连接成功（耗时 ${ms}ms）\n返回样例：\n${JSON.stringify(res, null, 2).slice(0, 800)}`;
    } catch (err) {
      box.textContent = `❌ 连接失败：\n${err.message}`;
    }
  });

  // 备份导入导出
  document.getElementById("btnExportData").addEventListener("click", async () => {
    const txt = JSON.stringify(state.portfolio);
    try {
      await navigator.clipboard.writeText(txt);
      showToast("持仓 JSON 已复制到剪贴板");
    } catch {
      prompt("请全选复制下方备份内容：", txt);
    }
  });

  document.getElementById("btnImportData").addEventListener("click", () => {
    const txt = prompt("请粘贴之前导出的持仓 JSON 内容：");
    if (!txt) return;
    try {
      const parsed = JSON.parse(txt);
      if (!Array.isArray(parsed)) throw new Error("格式不是数组");
      state.portfolio = parsed;
      savePortfolio();
      renderPortfolio();
      showToast(`已导入 ${parsed.length} 条持仓记录`);
    } catch (e) {
      showToast("导入失败：JSON 格式不正确");
    }
  });

  // 统一关闭弹窗
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => {
      document.getElementById(el.dataset.close).classList.add("hidden");
    });
  });

  // 启动默认加载 PC 热门高评
  runPreset("top");
}

document.addEventListener("DOMContentLoaded", init);
