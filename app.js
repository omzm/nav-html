// 收藏夹（纯前端版）：数据来自 data.js，无后端、无数据库
'use strict';

const $ = (sel) => document.querySelector(sel);

let unlocked = false;
let privateCats = [];
let activeCat = null; // null = 全部分类（仅用于侧边栏高亮与滚动定位）

const ALL_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 10.75L12 3l9 7.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 9.75V20h13V9.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 20v-6h5v6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GLOBE_ICON = '<svg class="globe" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/></svg>';
const EXT_ICON = '<svg class="card-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>';

/* ---------- 工具 ---------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function isSvg(s) { return typeof s === 'string' && s.trim().startsWith('<svg'); }
function isEmojiIcon(s) {
  return typeof s === 'string' && s.trim() && !/^https?:\/\//i.test(s) && !isSvg(s) && [...s.trim()].length <= 4;
}
function domainOf(url) { try { return new URL(url).hostname; } catch { return ''; } }

let toastTimer;
/* 提示条图标（照墨鱼的配色：成功绿勾 #4ade80、提醒黄叹号 #facc15），手绘 SVG */
const TOAST_ICONS = {
  success: '<svg viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.2"/><path d="m8.2 12.4 2.5 2.5 5.1-5.4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.2"/><path d="M12 7.6v5"/><path d="M12 16.4h.01"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.8" y="10.5" width="14.4" height="9.6" rx="2"/><path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9"/><path d="M12 14.6v1.8"/></svg>',
};
function toast(msg, type = 'success') {
  const el = $('#toast');
  el.innerHTML = (TOAST_ICONS[type] || TOAST_ICONS.success) + '<span></span>';
  el.querySelector('span').textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ---------- 私密分类解码（XOR 123 + Base64，名字/描述/链接一起编码；只是混淆，不是加密） ---------- */
function decodeSecret() {
  const bin = atob(SECRET_DATA);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ 123;
  return JSON.parse(new TextDecoder().decode(bytes));
}

/* ---------- 渲染 ---------- */
function currentCats() {
  return unlocked ? NAV_DATA.concat(privateCats) : NAV_DATA;
}

function iconHtml(icon) {
  if (isSvg(icon)) {
    if (/currentColor/.test(icon)) return icon;
    // 双色图标（含白色抠图细节，如邮箱接码）：保持原样，只标 data-mono 供深色模式反相
    if (/#fff|#ffffff/i.test(icon)) return icon.replace('<svg', '<svg data-mono');
    // 单色图标：写死的纯黑/深灰 fill 换成 currentColor，跟随文字颜色（侧边栏是灰、选中变蓝、深色变浅），不再一团黑；
    // 完全没写 fill 的（默认纯黑）给 svg 根加 fill="currentColor" 让路径继承
    let s = icon.replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"');
    if (!/fill="/.test(s)) s = s.replace('<svg', '<svg fill="currentColor"');
    return s;
  }
  if (isEmojiIcon(icon)) return `<span class="emoji">${esc(icon)}</span>`;
  return '';
}

function cardIconHtml(link) {
  const icon = (link.icon || '').trim();
  if (/^https?:\/\//i.test(icon)) {
    return `<img src="${esc(icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.innerHTML=window.__globe">`;
  }
  if (isEmojiIcon(icon)) return `<span class="emoji">${esc(icon)}</span>`;
  const domain = domainOf(link.url);
  if (!domain) return GLOBE_ICON;
  const primary = `https://www.faviconextractor.com/favicon/${encodeURIComponent(domain)}?larger=true`;
  const fallback = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
  return `<img src="${esc(primary)}" alt="" loading="lazy" decoding="async" data-fallback="${esc(fallback)}" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.removeAttribute('data-fallback');}else{this.parentNode.innerHTML=window.__globe}">`;
}
window.__globe = GLOBE_ICON;

function renderNav() {
  const nav = $('#catNav');
  nav.innerHTML = '';
  const mk = (label, icon, idx) => {
    const btn = document.createElement('button');
    btn.className = 'cat-item' + (activeCat === idx ? ' active' : '');
    btn.dataset.idx = idx === null ? 'all' : String(idx);
    if (activeCat === idx) btn.setAttribute('aria-current', 'true');
    btn.innerHTML = `<span class="cat-icon">${icon}</span><span>${esc(label)}</span>`;
    btn.addEventListener('click', () => selectCategory(idx));
    nav.appendChild(btn);
  };
  mk('全部分类', ALL_ICON, null);
  currentCats().forEach((cat, i) => mk(cat.name, iconHtml(cat.icon) || GLOBE_ICON, i));
}

function renderSections(query) {
  const wrap = $('#sections');
  wrap.innerHTML = '';
  const q = (query || '').trim().toLowerCase();
  let visible = 0;
  currentCats().forEach((cat, i) => {
    const links = q
      ? cat.links.filter((l) => `${l.title} ${l.desc || ''}`.toLowerCase().includes(q))
      : cat.links;
    if (!links.length) return;
    visible += links.length;
    const sec = document.createElement('section');
    sec.className = 'cat-section';
    sec.id = `cat-${i}`;
    sec.innerHTML = `
      <div class="cat-head">
        <div class="cat-head-icon">${iconHtml(cat.icon) || GLOBE_ICON}</div>
        <div><h2>${esc(cat.name)}</h2><p>${q ? `${links.length} / ${cat.links.length}` : cat.links.length} 个网站</p></div>
      </div>
      <div class="grid"></div>`;
    const grid = sec.querySelector('.grid');
    for (const link of links) {
      const a = document.createElement('a');
      a.className = 'card';
      a.href = link.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.innerHTML = `
        <div class="card-row">
          <div class="card-icon">${cardIconHtml(link)}</div>
          <div class="card-body">
            <div class="card-title-row"><span class="card-title">${esc(link.title)}</span>${EXT_ICON}</div>
            <p class="card-desc">${esc(link.desc || '')}</p>
          </div>
        </div>`;
      grid.appendChild(a);
    }
    wrap.appendChild(sec);
  });
  $('#emptyState').hidden = visible > 0;
}

function renderAll() {
  renderNav();
  renderSections($('#searchInput').value);
}

/* ---------- 交互 ---------- */
/* 清空搜索框并恢复 UI（清除按钮 + 快捷键提示），不重新渲染 */
function resetSearchUI() {
  const input = $('#searchInput');
  input.value = '';
  $('#searchClear').hidden = true;
  $('#searchKbd').style.display = '';
}

function selectCategory(idx) {
  activeCat = idx;
  // 搜索过滤中目标分类可能已被过滤掉（点了没反应），先清空搜索再定位
  if ($('#searchInput').value) { resetSearchUI(); renderSections(''); }
  // 原地更新高亮（不重建按钮，键盘焦点不会丢）
  const key = idx === null ? 'all' : String(idx);
  document.querySelectorAll('#catNav .cat-item').forEach((b) => {
    const on = b.dataset.idx === key;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
  closeSidebar();
  requestAnimationFrame(() => {
    if (idx === null) {
      $('#pageHeader').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      document.getElementById(`cat-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

function unlock() {
  if (unlocked) { toast('隐私模式已处于开启状态', 'warn'); return; }
  try { privateCats = decodeSecret(); } catch { toast('隐私数据解码失败', 'warn'); return; }
  unlocked = true;
  $('#privateBanner').hidden = false;
  renderAll();
  toast('隐私模式已开启');
  const firstPriv = NAV_DATA.length;
  setTimeout(() => document.getElementById(`cat-${firstPriv}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
}
function lock() {
  if (!unlocked) return;
  unlocked = false;
  privateCats = [];
  if (activeCat !== null && activeCat >= NAV_DATA.length) activeCat = null;
  $('#privateBanner').hidden = true;
  renderAll();
  toast('隐私模式已关闭', 'lock');
}

const searchInput = $('#searchInput');
searchInput.addEventListener('input', () => {
  const v = searchInput.value;
  $('#searchClear').hidden = !v;
  $('#searchKbd').style.display = v ? 'none' : '';
  const phrase = v.trim();
  if (phrase === '开门') {
    resetSearchUI();
    searchInput.blur();
    unlock();
    return;
  }
  if (phrase === '关门') {
    resetSearchUI();
    searchInput.blur();
    lock();
    return;
  }
  renderSections(v);
});
$('#searchClear').addEventListener('click', () => {
  resetSearchUI();
  renderSections('');
  searchInput.focus();
});
searchInput.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return; // 输入法选词中的回车/Esc 不处理
  if (e.key === 'Enter' && searchInput.value.trim()) {
    document.querySelector('#sections .card')?.click(); // 回车打开第一个结果
  } else if (e.key === 'Escape' && searchInput.value) {
    resetSearchUI();
    renderSections('');
  }
});
$('#exitPrivate').addEventListener('click', lock);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#sidebar').classList.contains('open')) { closeSidebar(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    searchInput.focus();
    searchInput.select();
  }
});

/* ---------- 侧边栏（移动端抽屉） ---------- */
function openSidebar() { $('#sidebar').classList.add('open'); $('#overlay').hidden = false; document.body.style.overflow = 'hidden'; }
function closeSidebar() { $('#sidebar').classList.remove('open'); $('#overlay').hidden = true; document.body.style.overflow = ''; }
document.querySelectorAll('[data-open-sidebar]').forEach((b) => b.addEventListener('click', openSidebar));
$('#sidebarClose').addEventListener('click', closeSidebar);
$('#overlay').addEventListener('click', closeSidebar);
{
  const mq = window.matchMedia('(min-width: 1024px)');
  const onChange = (e) => { if (e.matches) closeSidebar(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
}

/* ---------- 主题 ---------- */
$('#themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* 忽略 */ }
});

/* ---------- 滚动：移动顶栏 + 返回顶部进度环 ---------- */
const ring = $('#ringFg');
const mobileBar = $('#mobileBar');
const pageHeader = $('#pageHeader');
const CIRC = 2 * Math.PI * 22;
ring.style.strokeDasharray = String(CIRC);
ring.style.strokeDashoffset = String(CIRC);
/* 滚动时用 rAF 循环逐帧读实时 scrollY 更新进度环：
   只靠 scroll 事件在 iOS 惯性滚动下触发太稀，环会一格一格跳；逐帧跟随才顺滑。
   位置连续多帧不变后自动停循环，不空转。 */
let ringRunning = false;
let ringLastY = -1;
let ringStill = 0;
function ringLoop() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - innerHeight;
  ring.style.strokeDashoffset = String(CIRC * (1 - (max > 0 ? Math.min(y / max, 1) : 0)));
  mobileBar.classList.toggle('show', y > pageHeader.offsetHeight);
  if (y === ringLastY) {
    if (++ringStill > 8) { ringRunning = false; return; }
  } else {
    ringStill = 0;
    ringLastY = y;
  }
  requestAnimationFrame(ringLoop);
}
window.addEventListener('scroll', () => {
  if (!ringRunning) {
    ringRunning = true;
    ringStill = 0;
    requestAnimationFrame(ringLoop);
  }
}, { passive: true });
$('#backTop').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

/* ---------- 运行计时 ---------- */
function tickUptime() {
  const diff = Math.max(0, Date.now() - new Date(SITE_CONFIG.startDate).getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  $('#uptime').textContent = `已稳定运行 ${d} 天 ${h} 时 ${m} 分 ${s} 秒`;
}

/* ---------- 每日一言：接口直连（支持跨域），失败用本地句子按日期轮换 ---------- */
const FALLBACK_QUOTES = [
  '生活总会给你答案，但不会马上把一切都告诉你。',
  '保持热爱，奔赴山海。',
  '日拱一卒，功不唐捐。',
  '把每一天当作最好的一天来过。',
  '所有的努力，都不会被辜负。',
  '慢慢来，比较快。',
];
function loadQuote() {
  const dayIdx = Math.floor((Date.now() + 8 * 3600000) / 86400000) % FALLBACK_QUOTES.length;
  // 不用 AbortSignal.timeout：Safari < 16.4 没有它，会直接抛错、连带后面的壁纸加载一起中断
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3000);
  fetch('https://v.api.aa1.cn/api/yiyan/index.php', { signal: ctl.signal })
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error('bad'))))
    .then((t) => {
      const quote = t.replace(/<[^>]*>/g, '').trim();
      $('#dailyQuote').textContent = quote || FALLBACK_QUOTES[dayIdx];
    })
    .catch(() => { $('#dailyQuote').textContent = FALLBACK_QUOTES[dayIdx]; })
    .finally(() => clearTimeout(timer));
}

/* ---------- 壁纸：预加载后淡入，失败保留渐变底 ---------- */
function loadWallpaper() {
  const bg = $('#bannerBg');
  // 先试每日更新的 CDN 地址，失败退回仓库里的本地 wallpaper.jpg，再失败就用渐变底
  // jsDelivr 对分支地址的缓存可能很久：带上日期参数（北京时间 01:00 换日，晚于 00:30 的更新），每天强制取新图
  const day = Math.floor((Date.now() + 7 * 3600000) / 86400000);
  const remote = SITE_CONFIG.wallpaper ? `${SITE_CONFIG.wallpaper}?d=${day}` : '';
  const sources = [remote, SITE_CONFIG.wallpaperFallback].filter(Boolean);
  const tryNext = (i) => {
    if (i >= sources.length) { bg.classList.add('loaded'); return; }
    const img = new Image();
    img.onload = () => { bg.style.backgroundImage = `url("${sources[i]}")`; bg.classList.add('loaded'); };
    img.onerror = () => tryNext(i + 1);
    img.src = sources[i];
  };
  tryNext(0);
}

/* ---------- 初始化 ---------- */
document.title = `${SITE_CONFIG.title} - 个人收藏的常用网站导航`;
$('#versionText').textContent = `v${SITE_CONFIG.version}`;
$('#year').textContent = String(new Date().getFullYear());
$('#mailLink').href = `mailto:${SITE_CONFIG.email}`;
$('#searchKbd').textContent = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') ? '⌘ K' : 'Ctrl K';
renderAll();
tickUptime();
setInterval(tickUptime, 1000);
loadQuote();
loadWallpaper();
