// FC 27 PC 端实时行情 & 每日更新客户端 v2.0（支持球员头像 + 中文搜索与翻译）
// 数据接口：FUTMCP REST API (https://futmcp.com/v1/...) — 不登录 EA 账号，零封号风险

const STORAGE_SETTINGS = "fc27_settings_v1";
const STORAGE_PORTFOLIO = "fc27_portfolio_v1";
const STORAGE_TRANS_CACHE = "fc27_trans_cache_v2";

const DEFAULT_SETTINGS = {
  apiBase: "https://futmcp.com",
  apiKey: "",
  autoTranslate: true,
  showImages: true,
};

const state = {
  activeTab: "market",
  activeSubTab: "new",
  settings: loadSettings(),
  portfolio: loadPortfolio(),
  transCache: loadTransCache(),
  currentModalItem: null,
  loadedUpdates: { new: false, sbcs: false, events: false },
  lastMarketQuery: null,
};

// ==================== 内置中文词典（零延迟秒翻） ====================

const POS_CN = {
  GK: "门将", CB: "中卫", LB: "左后卫", RB: "右后卫", LWB: "左翼卫", RWB: "右翼卫",
  CDM: "后腰", CM: "中前卫", CAM: "前腰", LM: "左前卫", RM: "右前卫",
  LW: "左边锋", RW: "右边锋", CF: "影锋", ST: "前锋",
};

const VERSION_CN = {
  "rare": "稀有普金", "common": "普通普金", "gold rare": "稀有金卡", "gold common": "普通金卡",
  "silver rare": "稀有银卡", "silver common": "普通银卡", "bronze rare": "稀有铜卡",
  "team of the week": "周黑 TOTW", "totw": "周黑 TOTW", "icon": "传奇 Icon", "hero": "英雄 Hero",
  "base icon": "基础传奇", "base hero": "基础英雄", "potm": "月最佳 POTM",
  "player of the month": "月最佳 POTM", "toty": "年度最佳 TOTY", "tots": "赛季最佳 TOTS",
  "sbc": "SBC 专属", "showdown": "对决 Showdown", "trailblazers": "开拓者",
  "centurions": "百夫长", "thunderstruck": "雷霆", "winter wildcards": "冬季百搭",
  "future stars": "未来之星", "fut birthday": "生日卡", "rush": "冲刺 Rush",
  "rttk": "欧战动态 RTTK", "rttf": "淘汰赛动态 RTTF", "track stars": "田径之星",
  "globetrotters": "环球旅行者", "numero fut": "号码卡", "grassroot greats": "草根巨星",
  "dreamchasers": "追梦者", "immortals": "不朽传奇", "shapeshifters": "变位卡",
  "futties": "粉卡 FUTTIES", "special": "特殊卡", "promo": "活动卡", "evo": "进化卡",
};

const LEAGUE_CN = {
  "premier league": "英超", "laliga ea sports": "西甲", "laliga": "西甲",
  "bundesliga": "德甲", "serie a enilive": "意甲", "serie a": "意甲",
  "ligue 1 mcdonald's": "法甲", "ligue 1": "法甲", "mls": "美职联",
  "roshn saudi league": "沙特联", "saudi pro league": "沙特联",
  "eredivisie": "荷甲", "liga portugal": "葡超", "trendyol süper lig": "土超",
  "super lig": "土超", "barclays wsl": "英女超", "liga f": "西女超",
  "arkema première ligue": "法女甲", "nwsl": "美女职", "frauen-bundesliga": "德女甲",
  "icons": "传奇", "heroes": "英雄", "efl championship": "英冠",
};

const NATION_CN = {
  "france": "法国", "spain": "西班牙", "england": "英格兰", "brazil": "巴西",
  "argentina": "阿根廷", "germany": "德国", "portugal": "葡萄牙", "netherlands": "荷兰",
  "italy": "意大利", "belgium": "比利时", "norway": "挪威", "uruguay": "乌拉圭",
  "croatia": "克罗地亚", "korea republic": "韩国", "japan": "日本", "egypt": "埃及",
  "poland": "波兰", "colombia": "哥伦比亚", "morocco": "摩洛哥", "nigeria": "尼日利亚",
  "senegal": "塞内加尔", "switzerland": "瑞士", "denmark": "丹麦", "austria": "奥地利",
  "sweden": "瑞典", "united states": "美国", "canada": "加拿大", "scotland": "苏格兰",
  "wales": "威尔士", "serbia": "塞尔维亚", "turkey": "土耳其", "türkiye": "土耳其",
  "georgia": "格鲁吉亚", "ghana": "加纳", "cameroon": "喀麦隆", "ivory coast": "科特迪瓦",
  "côte d'ivoire": "科特迪瓦", "algeria": "阿尔及利亚", "mexico": "墨西哥",
  "chile": "智利", "ecuador": "厄瓜多尔", "ukraine": "乌克兰", "slovenia": "斯洛文尼亚",
  "slovakia": "斯洛伐克", "hungary": "匈牙利", "czechia": "捷克", "china pr": "中国",
  "australia": "澳大利亚",
};

const CLUB_CN = {
  "real madrid": "皇马", "fc barcelona": "巴萨", "barcelona": "巴萨",
  "manchester city": "曼城", "man city": "曼城", "arsenal": "阿森纳",
  "liverpool": "利物浦", "chelsea": "切尔西", "manchester united": "曼联",
  "man utd": "曼联", "tottenham hotspur": "热刺", "spurs": "热刺",
  "fc bayern münchen": "拜仁", "bayern munich": "拜仁", "borussia dortmund": "多特蒙德",
  "bayer 04 leverkusen": "勒沃库森", "rb leipzig": "莱比锡", "paris sg": "大巴黎",
  "paris saint-germain": "大巴黎", "inter": "国米", "lombardia fc": "国米",
  "ac milan": "AC米兰", "milano fc": "AC米兰", "juventus": "尤文",
  "napoli": "那不勒斯", "roma": "罗马", "atalanta": "亚特兰大",
  "atlético de madrid": "马竞", "atletico madrid": "马竞", "athletic club": "毕尔巴鄂",
  "real sociedad": "皇家社会", "villarreal cf": "比利亚雷亚尔",
  "newcastle utd": "纽卡", "aston villa": "维拉", "brighton": "布莱顿",
  "al nassr": "利雅得胜利", "al hilal": "利雅得新月", "al ittihad": "吉达联合",
  "inter miami cf": "迈阿密国际", "sporting cp": "葡萄牙体育", "sl benfica": "本菲卡",
  "fc porto": "波尔图", "ajax": "阿贾克斯", "psv": "埃因霍温",
};

// 热门现役 + 传奇/英雄 球星中英对照（双向：展示翻中文 + 搜中文转英文）
const PLAYER_CN = {
  "mbappe": "姆巴佩", "haaland": "哈兰德", "bellingham": "贝林厄姆", "vinicius": "维尼修斯",
  "yamal": "亚马尔", "rodri": "罗德里", "salah": "萨拉赫", "messi": "梅西",
  "cristiano ronaldo": "C罗", "kane": "凯恩", "de bruyne": "德布劳内", "van dijk": "范戴克",
  "lewandowski": "莱万", "pedri": "佩德里", "valverde": "巴尔韦德", "palmer": "帕尔默",
  "saka": "萨卡", "wirtz": "维尔茨", "musiala": "穆西亚拉", "foden": "福登",
  "lautaro martinez": "劳塔罗", "griezmann": "格列兹曼", "son": "孙兴慜", "neymar": "内马尔",
  "dembele": "登贝莱", "raphinha": "拉菲尼亚", "courtois": "库尔图瓦", "alisson": "阿利松",
  "donnarumma": "多纳鲁马", "ter stegen": "特尔施特根", "oblak": "奥布拉克", "saliba": "萨利巴",
  "rudiger": "吕迪格", "ruben dias": "鲁本·迪亚斯", "theo hernandez": "特奥", "hakimi": "阿什拉夫",
  "alexander-arnold": "阿诺德", "rice": "赖斯", "odegaard": "厄德高", "bruno fernandes": "B费",
  "bernardo silva": "B席", "vitinha": "维蒂尼亚", "kimmich": "基米希", "barella": "巴雷拉",
  "bastoni": "巴斯托尼", "rafael leao": "莱奥", "osimhen": "奥斯梅恩", "gyokeres": "约克雷斯",
  "isak": "伊萨克", "julian alvarez": "阿尔瓦雷斯", "rodrygo": "罗德里戈", "gavi": "加维",
  "olmo": "奥尔莫", "kvaratskhelia": "克瓦拉茨赫利亚", "benzema": "本泽马", "modric": "莫德里奇",
  "kroos": "克罗斯", "mac allister": "麦卡利斯特", "tchouameni": "楚阿梅尼", "camavinga": "卡马文加",
  "militao": "米利唐", "carvajal": "卡瓦哈尔", "kounde": "孔德", "araujo": "阿劳霍",
  "frimpong": "弗林蓬", "grimaldo": "格里马尔多", "nico williams": "尼科·威廉姆斯",
  "doue": "杜埃", "barcola": "巴尔科拉", "joao neves": "若昂·内维斯", "nuno mendes": "努诺·门德斯",
  "marmoush": "马尔穆什", "olise": "奥利塞", "caicedo": "凯塞多", "enzo fernandez": "恩佐",
  "de jong": "德容", "cubarsi": "库巴西", "pacho": "帕乔", "gabriel": "加布里埃尔",
  "gvardiol": "格瓦迪奥尔", "konate": "科纳特", "upamecano": "于帕梅卡诺", "schlotterbeck": "施洛特贝克",
  "kobel": "科贝尔", "maignan": "迈尼昂", "ederson": "埃德森", "martinez": "大马丁",
  // 传奇 & 英雄
  "ronaldo": "罗纳尔多", "ronaldinho": "罗纳尔迪尼奥", "zidane": "齐达内", "gullit": "古利特",
  "vieira": "维埃拉", "maldini": "马尔蒂尼", "cruyff": "克鲁伊夫", "pele": "贝利",
  "maradona": "马拉多纳", "henry": "亨利", "eusebio": "尤西比奥", "beckham": "贝克汉姆",
  "roberto carlos": "卡洛斯", "cafu": "卡福", "buffon": "布冯", "yashin": "雅辛",
  "van der sar": "范德萨", "puyol": "普约尔", "ferdinand": "费迪南德", "matthaus": "马特乌斯",
  "pirlo": "皮尔洛", "kaka": "卡卡", "bale": "贝尔", "hazard": "阿扎尔", "drogba": "德罗巴",
  "rooney": "鲁尼", "cantona": "坎通纳", "ibrahimovic": "伊布", "puskas": "普斯卡什",
  "garrincha": "加林查", "best": "乔治·贝斯特", "jairzinho": "雅伊尔津霍", "ribéry": "里贝里",
  "ribery": "里贝里", "thuram": "图拉姆", "blanc": "布兰科", "desailly": "德塞利",
  "zanetti": "萨内蒂", "lahm": "拉姆", "xavi": "哈维", "iniesta": "伊涅斯塔",
  "gerrard": "杰拉德", "lampard": "兰帕德", "scholes": "斯科尔斯", "del piero": "皮耶罗",
  "baggio": "巴乔", "totti": "托蒂", "rummenigge": "鲁梅尼格", "ginola": "吉诺拉",
  "toure": "亚亚·图雷", "marchisio": "马尔基西奥", "di natale": "迪纳塔莱", "lucio": "卢西奥",
  "stam": "斯塔姆", "kompany": "孔帕尼", "ramires": "拉米雷斯", "ze roberto": "泽罗伯托",
  // 女足高评热门
  "putellas": "普特亚斯", "bonmati": "邦马蒂", "graham hansen": "汉森", "kerr": "克尔",
  "sophia smith": "史密斯", "reiten": "赖滕", "chawinga": "查温加", "mia hamm": "米娅·哈姆",
};

// 玩家常用中文外号 -> 英文搜索词
const CN_SEARCH_ALIAS = {
  "姆总": "Mbappe", "忍者神龟": "Mbappe", "魔人": "Haaland", "哈宝": "Haaland",
  "大罗": "Ronaldo", "肥罗": "Ronaldo", "外星人": "Ronaldo",
  "c罗": "Cristiano Ronaldo", "总裁": "Cristiano Ronaldo",
  "小罗": "Ronaldinho", "小熊": "Vinicius", "维尼": "Vinicius", "贝林": "Bellingham",
  "丁丁": "De Bruyne", "范迪克": "van Dijk", "法老": "Salah", "孙哥": "Son",
  "格子": "Griezmann", "马儿": "Neymar", "魔笛": "Modric", "裤袜": "Courtois",
  "b费": "Bruno Fernandes", "b席": "Bernardo Silva", "阿宽": "Kroos", "钱多多": "Donnarumma",
  "特狮": "Ter Stegen", "莱万多夫斯基": "Lewandowski", "小蜘蛛": "Julian Alvarez",
  "k77": "Kvaratskhelia", "拉师傅": "Rashford", "凯皇": "Kane",
  "古爹": "Gullit", "老马": "Maradona", "球王": "Messi", "煤老板": "Messi",
  "大帝": "Henry", "齐祖": "Zidane", "小贝": "Beckham", "卡神": "Kaka",
};

// ==================== 基础存储与工具 ====================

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

function loadTransCache() {
  try {
    const raw = localStorage.getItem(STORAGE_TRANS_CACHE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveTransCache() {
  try {
    const keys = Object.keys(state.transCache);
    if (keys.length > 800) {
      keys.slice(0, 200).forEach((k) => delete state.transCache[k]);
    }
    localStorage.setItem(STORAGE_TRANS_CACHE, JSON.stringify(state.transCache));
  } catch {
    // 忽略本地配额溢出
  }
}

function normStr(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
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

// ==================== 翻译引擎（本地词典 + 异步缓存翻译） ====================

function lookupDict(dict, text) {
  if (!text) return "";
  const k = normStr(text);
  if (dict[k]) return dict[k];
  for (const [dk, dv] of Object.entries(dict)) {
    if (k.includes(dk)) return dv;
  }
  return "";
}

function translatePos(pos) {
  const up = String(pos || "").toUpperCase().trim();
  return POS_CN[up] ? `${POS_CN[up]}` : up || "--";
}

function translateVersion(ver, isSpecial) {
  const hit = lookupDict(VERSION_CN, ver);
  if (hit) return hit;
  return ver || (isSpecial ? "特殊卡" : "普金");
}

function translatePlayerNameLocal(name) {
  if (!name) return "";
  const k = normStr(name);
  if (PLAYER_CN[k]) return PLAYER_CN[k];
  // 按长键优先匹配（防止 cristiano ronaldo 被 ronaldo 抢先匹配）
  const keys = Object.keys(PLAYER_CN).sort((a, b) => b.length - a.length);
  for (const dk of keys) {
    if (k.includes(dk)) return PLAYER_CN[dk];
  }
  if (state.transCache["p:" + name]) return state.transCache["p:" + name];
  return "";
}

function translateMetaLine(item) {
  const club = lookupDict(CLUB_CN, item.club) || item.club;
  const league = lookupDict(LEAGUE_CN, item.league) || item.league;
  const nation = lookupDict(NATION_CN, item.nation) || item.nation;
  return [club, league, nation].filter(Boolean).join(" · ");
}

function translateSbcReqLocal(text) {
  let s = String(text || "");
  const rules = [
    [/Min\.\s*Team Rating:\s*/gi, "最低球队评分："],
    [/Min\.\s*Squad Rating:\s*/gi, "最低球队评分："],
    [/Min\.\s*Squad Total Chemistry Points:\s*/gi, "最低总化学反应："],
    [/Min\.\s*Chemistry:\s*/gi, "最低化学反应："],
    [/Number of Players in Squad:\s*/gi, "阵容球员人数："],
    [/Exact Players in Squad:\s*/gi, "阵容人数必须为："],
    [/Team of the Week/gi, "周黑(TOTW)"],
    [/Player Quality:\s*Min\.\s*Gold/gi, "球员品质：至少金卡"],
    [/Player Quality:\s*Min\.\s*Silver/gi, "球员品质：至少银卡"],
    [/Player Quality:\s*Min\.\s*Bronze/gi, "球员品质：至少铜卡"],
    [/Player Level:\s*Min\.\s*Gold/gi, "球员品质：至少金卡"],
    [/Rare:\s*Min\.\s*/gi, "稀有卡至少："],
    [/Min\.\s*(\d+)\s*Players?/gi, "至少 $1 名球员"],
    [/Max\.\s*(\d+)\s*Players?/gi, "最多 $1 名球员"],
    [/Players from/gi, "球员来自"],
    [/Same League Count:\s*Min\.\s*/gi, "同联赛至少："],
    [/Same League Count:\s*Max\.\s*/gi, "同联赛最多："],
    [/Same Nation Count:\s*Min\.\s*/gi, "同国籍至少："],
    [/Same Club Count:\s*Min\.\s*/gi, "同俱乐部至少："],
    [/Leagues:\s*Min\.\s*/gi, "联赛数量至少："],
    [/Nationalities:\s*Min\.\s*/gi, "国籍数量至少："],
    [/Clubs:\s*Min\.\s*/gi, "俱乐部数量至少："],
  ];
  rules.forEach(([re, rep]) => { s = s.replace(re, rep); });
  return s;
}

// 中文搜索词转英文查询词
async function resolveSearchQueryToEn(rawInput) {
  const q = String(rawInput || "").trim();
  if (!q || !/[\u4e00-\u9fff]/.test(q)) return q;

  const lower = q.toLowerCase();
  if (CN_SEARCH_ALIAS[lower]) return CN_SEARCH_ALIAS[lower];

  // 反查内置球星词典
  for (const [en, cn] of Object.entries(PLAYER_CN)) {
    if (cn === q || cn.includes(q) || q.includes(cn)) return en;
  }
  // 反查缓存
  for (const [k, v] of Object.entries(state.transCache)) {
    if (k.startsWith("p:") && v && (v.includes(q) || q.includes(v))) {
      return k.slice(2);
    }
  }
  // 在线中译英兜底
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=zh-CN|en`
    );
    const data = await res.json();
    const en = (data?.responseData?.translatedText || "").trim();
    if (en && !/[\u4e00-\u9fff]/.test(en)) return en;
  } catch {
    // 忽略翻译失败，直接原样搜索
  }
  return q;
}

// 轻量限流在线英译中队列（用于 SBC、活动和冷门球星）
const transQueue = [];
let transBusy = false;

function enqueueTranslate(text, cachePrefix, onDone) {
  if (!state.settings.autoTranslate || !text || /[\u4e00-\u9fff]/.test(text)) return;
  const cacheKey = cachePrefix + text;
  if (state.transCache[cacheKey]) {
    onDone(state.transCache[cacheKey]);
    return;
  }
  transQueue.push({ text, cacheKey, onDone });
  if (!transBusy) processTransQueue();
}

async function processTransQueue() {
  transBusy = true;
  while (transQueue.length > 0) {
    const task = transQueue.shift();
    if (state.transCache[task.cacheKey]) {
      task.onDone(state.transCache[task.cacheKey]);
      continue;
    }
    try {
      const res = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(task.text.slice(0, 260))}&langpair=en|zh-CN`
      );
      if (res.ok) {
        const data = await res.json();
        const zh = (data?.responseData?.translatedText || "").trim();
        if (zh && zh.toLowerCase() !== task.text.toLowerCase() && !zh.includes("MYMEMORY WARNING")) {
          state.transCache[task.cacheKey] = zh;
          saveTransCache();
          task.onDone(zh);
        }
      }
    } catch {
      // 网络失败静默保留英文
    }
    await new Promise((r) => setTimeout(r, 180));
  }
  transBusy = false;
}

function hydrateAutoTranslations(rootEl) {
  if (!state.settings.autoTranslate || !rootEl) return;
  rootEl.querySelectorAll("[data-tr-text]").forEach((el) => {
    const src = el.dataset.trText;
    const prefix = el.dataset.trPrefix || "t:";
    if (!src) return;
    enqueueTranslate(src, prefix, (zh) => {
      if (!document.body.contains(el)) return;
      if (el.dataset.trMode === "name") {
        el.innerHTML = `${escapeHtml(zh)} <span class="tr-en-inline">${escapeHtml(src)}</span>`;
      } else {
        el.textContent = zh;
      }
    });
  });
}

// ==================== 球员头像多级兜底引擎 ====================

function getPlayerImageUrls(item) {
  const urls = [];
  const raw = item.raw || {};
  const direct = raw.image || raw.image_url || raw.portrait || raw.avatar;
  if (direct && /^https?:\/\//.test(direct)) urls.push(direct);

  const id = String(item.id || "").trim();
  const assetId = String(item.asset_id || item.id || "").replace(/\D/g, "");

  if (item.special && /^\d+$/.test(id) && id !== assetId) {
    urls.push(`https://www.ea.com/ea-sports-fc/ultimate-team/web-app/content/27A3C9F1-6B2E-4D7A-8C1F-2E9B5A4D6C7E/2027/fut/items/images/mobile/portraits/p${id}.png`);
  }
  if (assetId) {
    urls.push(`https://www.ea.com/ea-sports-fc/ultimate-team/web-app/content/27A3C9F1-6B2E-4D7A-8C1F-2E9B5A4D6C7E/2027/fut/items/images/mobile/portraits/${assetId}.png`);
    urls.push(`https://eafc27.content.easports.com/fc/fltOnlineAssets/27A3C9F1-6B2E-4D7A-8C1F-2E9B5A4D6C7E/2027/fut/items/images/mobile/portraits/${assetId}.png`);
    urls.push(`https://www.ea.com/ea-sports-fc/ultimate-team/web-app/content/26E4D4D6-8DBB-4A9A-BD99-9C47D3AA341D/2026/fut/items/images/mobile/portraits/${assetId}.png`);
    urls.push(`https://www.ea.com/ea-sports-fc/ultimate-team/web-app/content/25E4CDAE-799B-45BE-B257-667FDCDE8044/2025/fut/items/images/mobile/portraits/${assetId}.png`);
    const pad = assetId.padStart(6, "0");
    urls.push(`https://cdn.sofifa.net/players/${pad.slice(0, 3)}/${pad.slice(3)}/25_120.png`);
    urls.push(`https://cdn.sofifa.net/players/${pad.slice(0, 3)}/${pad.slice(3)}/24_120.png`);
  }
  return [...new Set(urls)];
}

window.__imgFallback = function (img) {
  const list = (img.dataset.fallbacks || "").split("|").filter(Boolean);
  const nextIdx = Number(img.dataset.idx || "0") + 1;
  if (nextIdx < list.length) {
    img.dataset.idx = String(nextIdx);
    img.src = list[nextIdx];
  } else {
    img.style.display = "none";
  }
};

function renderAvatarImgHtml(item, className = "player-portrait") {
  if (!state.settings.showImages) return "";
  const urls = getPlayerImageUrls(item);
  if (!urls.length) return "";
  return `<img class="${className}" src="${escapeHtml(urls[0])}" data-fallbacks="${escapeHtml(urls.join("|"))}" data-idx="0" loading="lazy" referrerpolicy="no-referrer" onerror="window.__imgFallback(this)" alt="" />`;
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
      fetch(url.toString(), { method: "GET", headers }),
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

// ==================== 数据兼容解析 ====================

function extractPlatformPrice(item, platform) {
  if (!item || typeof item !== "object") return { price: null, readAt: null };
  const prices = item.prices || {};
  const raw = prices[platform] ?? item[`price_${platform}`] ?? item[`${platform}_price`];
  if (typeof raw === "number") return { price: raw, readAt: item.observed_at || null };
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
  const name = raw.name || raw.player_name || "未知球员";
  return {
    id: String(raw.id ?? raw.item_id ?? ""),
    asset_id: raw.asset_id ?? raw.player_id ?? null,
    name,
    cnName: translatePlayerNameLocal(name),
    rating: Number(raw.rating ?? raw.ovr ?? 0),
    position: raw.position || raw.pos || "--",
    posCn: translatePos(raw.position || raw.pos),
    version: raw.version || (raw.special ? "特殊卡" : "普金"),
    versionCn: translateVersion(raw.version, raw.special),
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
  if (Array.isArray(pObj)) arr = pObj;
  else if (pObj && Array.isArray(pObj.points)) arr = pObj.points;
  else if (pObj && Array.isArray(pObj.history)) arr = pObj.history;
  else if (Array.isArray(data.points)) arr = data.points;

  return arr
    .map((pt) => {
      if (Array.isArray(pt) && pt.length >= 2) return { t: Number(pt[0]), p: Number(pt[1]) };
      if (pt && typeof pt === "object") {
        return { t: Number(pt.time ?? pt.timestamp ?? pt.t ?? 0), p: Number(pt.price ?? pt.p ?? pt.value ?? 0) };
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
      listEl.innerHTML = `<div class="empty-state">未找到匹配球员。可试搜常见中文名（如 姆巴佩、哈兰德、大罗）或英文姓氏。</div>`;
      return;
    }

    listEl.innerHTML = items.map(renderPlayerCardHtml).join("");
    bindPlayerCardEvents(listEl, items);
    hydrateAutoTranslations(listEl);
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试加载", () => fetchMarket(params, labelText));
  }
}

function renderPlayerCardHtml(item) {
  const badgeClass = item.special ? "special" : (item.rating < 75 ? "silver" : "");
  const pcText = item.pcPrice !== null ? formatCoins(item.pcPrice) : "暂无 PC 价";
  const pcClass = item.pcPrice !== null ? "pc-price" : "pc-price null-price";
  const consoleText = item.consolePrice !== null ? `主机 ${formatCoins(item.consolePrice)}` : "主机暂无";
  const metaLine = translateMetaLine(item) || "EA FC 27 Ultimate Team";

  const nameHtml = item.cnName
    ? `${escapeHtml(item.cnName)} <span class="tr-en-inline">${escapeHtml(item.name)}</span>`
    : `<span data-tr-text="${escapeHtml(item.name)}" data-tr-prefix="p:" data-tr-mode="name">${escapeHtml(item.name)}</span>`;

  return `
    <div class="player-card" data-id="${escapeHtml(item.id)}">
      <div class="player-avatar-wrap ${badgeClass}">
        ${renderAvatarImgHtml(item, "player-portrait")}
        <div class="avatar-ovr">${item.rating || "--"}</div>
        <div class="avatar-pos">${escapeHtml(item.posCn)}</div>
      </div>
      <div class="player-info">
        <div class="player-name">${nameHtml}</div>
        <div class="player-meta">${escapeHtml(metaLine)}</div>
        <span class="version-tag">${escapeHtml(item.versionCn)}</span>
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

async function runMarketSearch() {
  const rawQ = document.getElementById("searchInput").value.trim();
  const sort = document.getElementById("sortSelect").value;
  const ratingRange = document.getElementById("ratingFilter").value;

  let q = rawQ;
  if (rawQ && /[\u4e00-\u9fff]/.test(rawQ)) {
    showToast(`正在将「${rawQ}」匹配为球星英文名...`);
    q = await resolveSearchQueryToEn(rawQ);
  }

  const params = { price_platform: "pc", sort, limit: 30 };
  if (q) {
    params.q = q;
  } else {
    params.price_min = 1;
    if (!ratingRange) params.rating_min = 85;
  }

  if (ratingRange) {
    const [rMin, rMax] = ratingRange.split("-");
    params.rating_min = rMin;
    params.rating_max = rMax;
  }
  if (sort === "price_asc" || sort === "price_desc") params.price_min = 1;

  document.querySelectorAll("#quickFilterRow .chip").forEach((c) => c.classList.remove("active"));
  const label = rawQ ? (rawQ !== q ? `搜索「${rawQ} → ${q}」` : `搜索「${rawQ}」`) : "条件筛选";
  fetchMarket(params, label);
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

// ==================== 球员详情 & 走势图 ====================

async function openPlayerModal(item, focusWatch = false) {
  state.currentModalItem = item;
  const displayName = item.cnName ? `${item.cnName} (${item.name})` : item.name;
  document.getElementById("modalPlayerName").textContent = `${item.rating} ${displayName} · ${item.posCn}`;
  document.getElementById("modalPlayerSub").textContent = [item.versionCn, translateMetaLine(item)]
    .filter(Boolean)
    .join(" · ");

  // 在弹窗顶部动态插入球员大头像
  const modalHeader = document.querySelector("#playerModal .modal-header");
  let avatarSlot = document.getElementById("modalAvatarSlot");
  if (!avatarSlot && modalHeader) {
    avatarSlot = document.createElement("div");
    avatarSlot.id = "modalAvatarSlot";
    avatarSlot.className = "modal-avatar-slot";
    modalHeader.insertBefore(avatarSlot, modalHeader.firstChild);
  }
  if (avatarSlot) {
    avatarSlot.innerHTML = renderAvatarImgHtml(item, "modal-portrait");
  }

  document.getElementById("modalPcPrice").textContent = item.pcPrice !== null ? `${formatCoins(item.pcPrice)} 金币` : "暂无 PC 价";
  document.getElementById("modalPcTime").textContent = item.pcReadAt ? `确认时间：${formatTimeAgo(item.pcReadAt)}` : "";
  document.getElementById("modalConsolePrice").textContent =
    item.consolePrice !== null ? `${formatCoins(item.consolePrice)} 金币` : "暂无";
  document.getElementById("modalRawJson").textContent = JSON.stringify(item.raw, null, 2);

  const existing = state.portfolio.find((p) => p.id === item.id);
  document.getElementById("watchBuyPrice").value = existing ? existing.buyPrice : (item.pcPrice || "");
  document.getElementById("watchQty").value = existing ? existing.qty : 1;
  document.getElementById("watchTargetPrice").value = existing?.targetPrice || "";

  document.getElementById("playerModal").classList.remove("hidden");
  document.querySelectorAll(".chart-range-btns .mini-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.hours === "24");
  });

  loadPriceHistory(item.id, 24);
  if (focusWatch) setTimeout(() => document.getElementById("watchBuyPrice").focus(), 200);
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
      container.innerHTML = `<div class="empty-state small">该卡最近 ${hours} 小时内 PC 报价记录不足，暂无法绘线。</div>`;
      return;
    }

    const prices = points.map((d) => d.p);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const firstP = prices[0];
    const lastP = prices[prices.length - 1];
    const diffPct = firstP > 0 ? (((lastP - firstP) / firstP) * 100).toFixed(1) : "0.0";

    const w = 320, h = 130, padX = 8, padY = 14;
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

// ==================== TAB 2: 每日更新 / SBC / 活动（自动中文化） ====================

async function loadNewContent() {
  const listEl = document.getElementById("newContentList");
  const metaEl = document.getElementById("newMeta");
  listEl.innerHTML = `<div class="empty-state">正在拉取 FC 27 每日上新与即将截止内容...</div>`;

  try {
    const res = await apiGet("/v1/new");
    state.loadedUpdates.new = true;
    const obs = res.observed_at || res.until ? formatTimeAgo(res.observed_at || res.until) : "刚刚";
    metaEl.innerHTML = `<span>近 48 小时上新 & 48 小时内截止</span><span>${obs}</span>`;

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

    if (!html) html = `<div class="empty-state">最近 48 小时暂无新上线的活动或即将截止内容。</div>`;
    html += `<details class="raw-json-details"><summary>查看 /v1/new 原始 JSON</summary><pre>${escapeHtml(JSON.stringify(res, null, 2))}</pre></details>`;
    listEl.innerHTML = html;
    bindEventCardClicks(listEl);
    hydrateAutoTranslations(listEl);
  } catch (err) {
    listEl.innerHTML = renderErrorCard(err.message, "重试拉取", loadNewContent);
  }
}

function renderSimpleEventCard(ev, pillText, pillClass) {
  const id = ev.id ?? ev.event_id ?? "";
  const title = ev.name || ev.title || `活动 #${id}`;
  const kindRaw = ev.kind || ev.type || ev.category || "";
  const kindCn = translateVersion(kindRaw, true);
  const endTs = ev.end_time || ev.ends_at || ev.expires_at;
  const count = ev.item_count != null ? ` · 包含 ${ev.item_count} 张卡` : "";
  const cached = state.transCache["e:" + title];

  return `
    <div class="update-card clickable-event" data-event-id="${escapeHtml(id)}" data-event-name="${escapeHtml(cached || title)}">
      <div class="update-card-top">
        <div>
          <div class="update-title" data-tr-text="${escapeHtml(title)}" data-tr-prefix="e:">${escapeHtml(cached || title)}</div>
          <div class="tr-en-sub">${escapeHtml(title)}</div>
        </div>
        <span class="pill ${pillClass}">${escapeHtml(pillText)}</span>
      </div>
      <div class="update-sub">
        ${kindCn ? escapeHtml(kindCn) + " · " : ""}${formatCountdown(endTs)}${count}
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
  const cachedTitle = state.transCache["s:" + title];
  const cachedDesc = desc ? state.transCache["d:" + desc] : "";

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
                    ? `<ul class="req-list">${reqs.map((r) => `<li>${escapeHtml(translateSbcReqLocal(typeof r === "string" ? r : r.text || JSON.stringify(r)))}</li>`).join("")}</ul>`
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
        <div>
          <div class="update-title" data-tr-text="${escapeHtml(title)}" data-tr-prefix="s:">${escapeHtml(cachedTitle || title)}</div>
          <div class="tr-en-sub">${escapeHtml(title)}</div>
        </div>
        <span class="pill ${pillClass}">${escapeHtml(pillText)}</span>
      </div>
      <div class="update-sub">
        ${formatCountdown(endTs)}${pcCost ? ` · PC 预估成本 ${formatCoins(pcCost)} 金币` : ""}
        ${desc ? `<div class="tr-desc" data-tr-text="${escapeHtml(desc)}" data-tr-prefix="d:">${escapeHtml(cachedDesc || desc)}</div>` : ""}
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
    hydrateAutoTranslations(listEl);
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
      .map((ev) => renderSimpleEventCard(ev, translateVersion(ev.kind || ev.type, true) || "活动", "pill-info"))
      .join("");
    bindEventCardClicks(listEl);
    hydrateAutoTranslations(listEl);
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
    const items = (res.items || []).map(normalizeItem);
    if (!items.length) {
      box.innerHTML = `<div class="empty-state">该活动暂未关联可交易球员卡。</div>`;
      return;
    }
    box.innerHTML = items.map(renderPlayerCardHtml).join("");
    bindPlayerCardEvents(box, items);
    hydrateAutoTranslations(box);
  } catch (err) {
    box.innerHTML = renderErrorCard(err.message, "重试", () => openEventModal(eventId, eventName));
  }
}

// ==================== TAB 3: 我的持仓 & 盯盘 ====================

function renderPortfolio() {
  const listEl = document.getElementById("portfolioList");
  let totalCost = 0, totalValue = 0, totalNetProfit = 0;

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
      const cn = p.cnName || translatePlayerNameLocal(p.name);

      return `
        <div class="pf-card ${hitTarget ? "hit-target" : ""}">
          <div class="pf-row-top">
            <div class="pf-head-left">
              ${renderAvatarImgHtml(p, "pf-avatar")}
              <div>
                <div class="player-name">${p.rating || ""} ${escapeHtml(cn || p.name)} <span class="version-tag">${escapeHtml(p.versionCn || translateVersion(p.version))}</span></div>
                <div class="player-meta">持仓 ${qty} 张${p.targetPrice ? ` · 目标价 ${formatCoins(p.targetPrice)}` : ""}${hitTarget ? " · 🔔 已到目标价！" : ""}</div>
              </div>
            </div>
            <button class="btn-danger-sm" data-del-pf="${escapeHtml(p.id)}">移除</button>
          </div>
          <div class="pf-stats">
            <div><div class="pf-stat-label">买入单价</div><div class="pf-stat-val">${formatCoins(buy)}</div></div>
            <div><div class="pf-stat-label">PC 现价</div><div class="pf-stat-val" style="color:var(--accent)">${cur != null ? formatCoins(cur) : "待刷新"}</div></div>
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
        entry.asset_id = item.asset_id || entry.asset_id;
        entry.updatedAt = Math.floor(Date.now() / 1000);
        okCount++;
      }
    } catch {
      // 单条失败跳过
    }
  }
  savePortfolio();
  renderPortfolio();
  btn.disabled = false;
  btn.textContent = "一键刷新全部 PC 现价";
  showToast(`已更新 ${okCount}/${state.portfolio.length} 张卡的 PC 现价`);
}

// ==================== 5% 税费计算器 & 错误卡片 ====================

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
    ${profit !== null ? `• 税后净利润：<strong class="${profit >= 0 ? "profit-pos" : "profit-neg"}">${profit >= 0 ? "+" : ""}${formatCoins(profit)}</strong> 金币` : ""}
  `;
}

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

// ==================== 动态注入头像与翻译排版样式 ====================

function injectUpgradeStyles() {
  if (document.getElementById("fc27-v2-style")) return;
  const style = document.createElement("style");
  style.id = "fc27-v2-style";
  style.textContent = `
    .player-avatar-wrap {
      position: relative;
      width: 54px;
      height: 62px;
      border-radius: 12px;
      background: linear-gradient(155deg, #d97706 0%, #78350f 100%);
      border: 1px solid rgba(255,255,255,0.22);
      overflow: hidden;
      flex-shrink: 0;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .player-avatar-wrap.special {
      background: linear-gradient(155deg, #2563eb 0%, #7c3aed 100%);
    }
    .player-avatar-wrap.silver {
      background: linear-gradient(155deg, #64748b 0%, #334155 100%);
    }
    .player-portrait {
      position: absolute;
      inset: 4px 0 0 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
      z-index: 1;
    }
    .avatar-ovr {
      position: absolute;
      top: 3px;
      left: 4px;
      z-index: 2;
      font-size: 13px;
      font-weight: 900;
      color: #fff;
      text-shadow: 0 1px 4px rgba(0,0,0,0.85);
      line-height: 1;
    }
    .avatar-pos {
      position: relative;
      z-index: 2;
      width: 100%;
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      color: #fff;
      background: linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0.1));
      padding: 2px 2px 3px;
    }
    .tr-en-inline {
      font-size: 11px;
      font-weight: 500;
      color: var(--text-muted);
      margin-left: 3px;
    }
    .tr-en-sub {
      font-size: 11px;
      color: var(--text-muted);
      margin-top: 2px;
      opacity: 0.78;
    }
    .tr-desc {
      margin-top: 4px;
      color: #cbd5e1;
    }
    .modal-avatar-slot {
      width: 52px;
      height: 52px;
      border-radius: 12px;
      background: var(--bg);
      border: 1px solid var(--border);
      overflow: hidden;
      flex-shrink: 0;
      margin-right: 10px;
    }
    .modal-portrait {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
    }
    .pf-head-left {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }
    .pf-avatar {
      width: 38px;
      height: 38px;
      border-radius: 9px;
      background: var(--bg);
      object-fit: cover;
      object-position: top center;
      flex-shrink: 0;
    }
    .toggle-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 0;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
    }
    .toggle-row input[type="checkbox"] {
      width: 20px;
      height: 20px;
      accent-color: var(--accent);
    }
  `;
  document.head.appendChild(style);
}

// ==================== 页面切换与初始化 ====================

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
    settings: "网络与显示设置",
  };
  document.getElementById("pageTitle").textContent = titles[tab] || "FC 27 PC行情";

  if (tab === "updates") {
    if (state.activeSubTab === "new" && !state.loadedUpdates.new) loadNewContent();
    if (state.activeSubTab === "sbcs" && !state.loadedUpdates.sbcs) loadSbcs();
    if (state.activeSubTab === "events" && !state.loadedUpdates.events) loadEvents();
  }
  if (tab === "portfolio") renderPortfolio();
}

function initSettingsExtras() {
  const settingsPanel = document.getElementById("tab-settings");
  if (!settingsPanel || document.getElementById("chkAutoTranslate")) return;

  const card = document.createElement("div");
  card.className = "settings-card";
  card.innerHTML = `
    <h3>图片与中文翻译设置</h3>
    <div class="toggle-row">
      <span>显示球员头像（多级 CDN 自动兜底）</span>
      <input type="checkbox" id="chkShowImages" ${state.settings.showImages ? "checked" : ""} />
    </div>
    <div class="toggle-row">
      <span>开启在线中文翻译（自动翻 SBC / 活动 / 冷门球星）</span>
      <input type="checkbox" id="chkAutoTranslate" ${state.settings.autoTranslate ? "checked" : ""} />
    </div>
    <button id="btnClearTransCache" class="btn-secondary full-width">清空本地翻译缓存</button>
  `;
  settingsPanel.insertBefore(card, settingsPanel.firstChild);

  document.getElementById("chkShowImages").addEventListener("change", (e) => {
    state.settings.showImages = e.target.checked;
    saveSettings();
    showToast(e.target.checked ? "已开启球员头像" : "已关闭球员头像");
  });
  document.getElementById("chkAutoTranslate").addEventListener("change", (e) => {
    state.settings.autoTranslate = e.target.checked;
    saveSettings();
    showToast(e.target.checked ? "已开启在线自动翻译" : "仅使用离线词典翻译");
  });
  document.getElementById("btnClearTransCache").addEventListener("click", () => {
    state.transCache = {};
    localStorage.removeItem(STORAGE_TRANS_CACHE);
    showToast("已清空翻译缓存");
  });
}

function init() {
  injectUpgradeStyles();
  initSettingsExtras();

  const searchInput = document.getElementById("searchInput");
  if (searchInput) searchInput.placeholder = "搜球员中文或英文名（如 姆巴佩 / 哈兰德 / 大罗）";

  document.getElementById("apiBaseInput").value = state.settings.apiBase;
  document.getElementById("apiKeyInput").value = state.settings.apiKey;

  document.querySelectorAll(".bottom-nav .nav-item").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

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

  document.getElementById("btnSearch").addEventListener("click", runMarketSearch);
  searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") runMarketSearch(); });
  document.getElementById("sortSelect").addEventListener("change", runMarketSearch);
  document.getElementById("ratingFilter").addEventListener("change", runMarketSearch);

  document.querySelectorAll("#quickFilterRow .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll("#quickFilterRow .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      runPreset(chip.dataset.preset);
    });
  });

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

  document.querySelectorAll(".chart-range-btns .mini-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.currentModalItem) return;
      document.querySelectorAll(".chart-range-btns .mini-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      loadPriceHistory(state.currentModalItem.id, Number(btn.dataset.hours));
    });
  });

  document.getElementById("btnSaveWatch").addEventListener("click", () => {
    const item = state.currentModalItem;
    if (!item) return;
    const buyPrice = Number(document.getElementById("watchBuyPrice").value) || 0;
    const qty = Math.max(1, Number(document.getElementById("watchQty").value) || 1);
    const targetPrice = Number(document.getElementById("watchTargetPrice").value) || null;

    const idx = state.portfolio.findIndex((p) => p.id === item.id);
    const record = {
      id: item.id,
      asset_id: item.asset_id,
      name: item.name,
      cnName: item.cnName,
      rating: item.rating,
      position: item.position,
      version: item.version,
      versionCn: item.versionCn,
      special: item.special,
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
    showToast(`已将 ${item.cnName || item.name} 加入持仓盯盘`);
  });

  document.getElementById("btnRefreshPortfolio").addEventListener("click", refreshAllPortfolioPrices);
  document.getElementById("btnOpenTaxCalc").addEventListener("click", () => {
    document.getElementById("taxModal").classList.remove("hidden");
  });
  document.getElementById("taxBuyInput").addEventListener("input", updateTaxCalc);
  document.getElementById("taxSellInput").addEventListener("input", updateTaxCalc);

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
        rating_min: 86, rating_max: 86, price_platform: "pc", price_min: 1, sort: "price_asc", limit: 1,
      });
      box.textContent = `✅ 连接成功（耗时 ${Date.now() - t0}ms）\n返回样例：\n${JSON.stringify(res, null, 2).slice(0, 800)}`;
    } catch (err) {
      box.textContent = `❌ 连接失败：\n${err.message}`;
    }
  });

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
    } catch {
      showToast("导入失败：JSON 格式不正确");
    }
  });

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => document.getElementById(el.dataset.close).classList.add("hidden"));
  });

  runPreset("top");
}

document.addEventListener("DOMContentLoaded", init);
