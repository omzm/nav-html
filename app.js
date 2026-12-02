'use strict';

const $ = (sel) => document.querySelector(sel);

let unlocked = false;
let privateCats = [];
let activeCat = null;
let viewMode = 'default';
let scrollLockUntil = 0;   // 点击分类后的一小段时间内，滚动不改写侧边栏高亮

/* ---------- 图标 ---------- */
const ALL_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 10.75L12 3l9 7.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 9.75V20h13V9.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 20v-6h5v6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GLOBE_ICON = '<svg class="globe" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/></svg>';
const EXT_ICON = '<svg class="card-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>';
const COPY_ICON = '<svg class="card-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="11" height="11" rx="2" stroke-width="2"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>';
const FILE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 3v5h5"/></svg>';
const LIST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.5 6H21M8.5 12H21M8.5 18H21M3.6 6h.01M3.6 12h.01M3.6 18h.01"/></svg>';
const FOLDER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

/* ---------- 工具函数 ---------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function isSvg(s) { return typeof s === 'string' && s.trim().startsWith('<svg'); }
function isEmojiIcon(s) {
  return typeof s === 'string' && s.trim() && !/^https?:\/\//i.test(s) && !isSvg(s) && [...s.trim()].length <= 4;
}
function domainOf(url) { try { return new URL(url).hostname; } catch { return ''; } }
function onMedia(mq, fn) {
  if (mq.addEventListener) mq.addEventListener('change', fn); else if (mq.addListener) mq.addListener(fn);
}

let toastTimer;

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

function decodeSecret() {
  const bin = atob(SECRET_DATA);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ 123;
  return JSON.parse(new TextDecoder().decode(bytes));
}

function currentCats() {
  return unlocked ? NAV_DATA.concat(privateCats) : NAV_DATA;
}

function iconHtml(icon) {
  if (isSvg(icon)) {
    if (/currentColor/.test(icon)) return icon;

    if (/#fff|#ffffff/i.test(icon)) return icon.replace('<svg', '<svg data-mono');

    let s = icon.replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"');
    if (!/fill="/.test(s)) s = s.replace('<svg', '<svg fill="currentColor"');
    return s;
  }
  if (isEmojiIcon(icon)) return `<span class="emoji">${esc(icon)}</span>`;
  return '';
}

// 图标加载失败的处理统一放在 #sections 上（error 不冒泡，用捕获阶段），
// 卡片里不再写内联 onerror，以后想加严格的 CSP 也不会被挡。
function cardIconHtml(link) {
  const icon = (link.icon || '').trim();
  if (/^https?:\/\//i.test(icon)) {
    return `<img src="${esc(icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  if (isEmojiIcon(icon)) return `<span class="emoji">${esc(icon)}</span>`;
  const domain = domainOf(link.url);
  if (!domain) return GLOBE_ICON;
  const primary = `https://www.faviconextractor.com/favicon/${encodeURIComponent(domain)}?larger=true`;
  const fallback = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
  return `<img src="${esc(primary)}" alt="" loading="lazy" decoding="async" data-fallback="${esc(fallback)}">`;
}
$('#sections').addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.fallback) {
    img.src = img.dataset.fallback;
    delete img.dataset.fallback;
  } else if (img.parentNode) {
    img.parentNode.innerHTML = GLOBE_ICON;
  }
}, true);

/* ---------- 渲染 ---------- */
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

function syncNav() {
  const key = activeCat === null ? 'all' : String(activeCat);
  document.querySelectorAll('#catNav .cat-item').forEach((b) => {
    const on = b.dataset.idx === key;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  });
}

function setActive(idx) {
  if (idx === activeCat) return;
  activeCat = idx;
  syncNav();
}

// 根据滚动位置更新侧边栏高亮：取最后一个顶部已经越过阅读线的分类
function updateActive() {
  if (viewMode !== 'default' || Date.now() < scrollLockUntil) return;
  let idx = null;
  for (const s of document.querySelectorAll('#sections .cat-section')) {
    if (s.getBoundingClientRect().top <= 120) idx = Number(s.id.slice(4)); else break;
  }
  setActive(idx);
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
        <div><h2>${esc(cat.name)}</h2></div>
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

async function copyLink(url, title) {
  try {
    await navigator.clipboard.writeText(url);
    toast(`已复制 ${title}`);
    return;
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = url;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  if (ok) toast(`已复制 ${title}`);
  else toast('复制失败，请长按卡片复制链接', 'warn');
}

function renderFiles(query) {
  const wrap = $('#sections');
  wrap.innerHTML = '';
  const q = (query || '').trim().toLowerCase();
  let visible = 0;
  RAW_FILE_CATS.forEach((cat) => {
    const files = q ? cat.files.filter((f) => `${f.title} ${f.desc || ''} ${f.author || ''}`.toLowerCase().includes(q)) : cat.files;
    if (!files.length) return;
    visible += files.length;
    const sec = document.createElement('section');
    sec.className = 'cat-section';
    sec.innerHTML = `
      <div class="cat-head">
        <div class="cat-head-icon">${iconHtml(cat.icon) || FILE_ICON}</div>
        <div><h2>${esc(cat.name)}</h2></div>
      </div>
      <div class="grid"></div>`;
    const grid = sec.querySelector('.grid');
    for (const f of files) {
      const a = document.createElement('a');
      a.className = 'card';
      a.href = f.url;
      a.addEventListener('click', (e) => { e.preventDefault(); copyLink(f.url, f.title); });
      a.innerHTML = `
        <div class="card-row">
          <div class="card-icon file-icon">${FILE_ICON}</div>
          <div class="card-body">
            <div class="card-title-row"><span class="card-title">${esc(f.title)}</span>${COPY_ICON}</div>
            <p class="card-desc">${esc(f.desc || '')}</p>
            ${f.author ? `<p class="card-author">${esc(f.author)}</p>` : ''}
          </div>
        </div>`;
      grid.appendChild(a);
    }
    wrap.appendChild(sec);
  });
  $('#emptyState').hidden = visible > 0;
}

// animate=false 时不播放淡入动画：搜索每敲一个字都会重渲染，带动画会不停闪烁。
function renderContent(query, animate = false) {
  $('#sections').classList.toggle('no-anim', !animate);
  if (viewMode === 'files') renderFiles(query); else renderSections(query);
  requestAnimationFrame(refreshScrollUI);   // 页面高度变了，刷新进度环和侧边栏高亮
}

function renderAll(animate = false) {
  renderNav();
  renderContent($('#searchInput').value, animate);
}

/* ---------- 视图切换（默认 / 文件） ---------- */
const toggleEl = document.createElement('div');
toggleEl.className = 'view-toggle';
toggleEl.setAttribute('role', 'group');
toggleEl.setAttribute('aria-label', '视图切换');
toggleEl.innerHTML = `
  <button class="view-btn active" data-view="default" aria-pressed="true">${LIST_ICON}默认</button>
  <button class="view-btn" data-view="files" aria-pressed="false">${FOLDER_ICON}文件</button>`;
toggleEl.querySelectorAll('.view-btn').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.view !== viewMode) setView(b.dataset.view);
}));
{
  // 切换按钮固定放在内容区顶部，不依赖第一个分类标题（搜不到结果时它会消失）
  const viewBar = document.createElement('div');
  viewBar.className = 'view-bar';
  viewBar.appendChild(toggleEl);
  $('#sections').before(viewBar);
}

function setView(mode, render = true) {
  viewMode = mode;
  toggleEl.querySelectorAll('.view-btn').forEach((b) => {
    const on = b.dataset.view === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  if (render) renderContent($('#searchInput').value, true);
}

/* ---------- 搜索 ---------- */
const searchInput = $('#searchInput');
let renderTimer = 0;

function resetSearchUI() {
  searchInput.value = '';
  $('#searchClear').hidden = true;
  $('#searchKbd').style.display = '';
}
function cancelRender() { clearTimeout(renderTimer); renderTimer = 0; }
function flushRender() { cancelRender(); renderContent(searchInput.value); }
function scheduleRender() { cancelRender(); renderTimer = setTimeout(flushRender, 90); }
function clearSearch() { cancelRender(); resetSearchUI(); renderContent(''); }

function selectCategory(idx) {
  const hadSearch = !!searchInput.value;
  const switched = viewMode !== 'default';
  if (switched) setView('default', false);
  if (hadSearch) { cancelRender(); resetSearchUI(); }
  if (switched || hadSearch) renderContent('');

  activeCat = idx;
  scrollLockUntil = Date.now() + 1000;
  syncNav();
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
  if (unlocked) { toast('隐私模式已处于开启状态', 'warn'); renderContent(''); return; }
  try { privateCats = decodeSecret(); } catch { toast('隐私数据解码失败', 'warn'); renderContent(''); return; }
  unlocked = true;
  setView('default', false);   // 隐私分类只在默认视图里显示，文件视图下先切回来
  $('#privateBanner').hidden = false;
  renderAll(true);
  toast('隐私模式已开启');
  const firstPriv = NAV_DATA.length;
  setTimeout(() => document.getElementById(`cat-${firstPriv}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
}
function lock() {
  // 输入框已被清空：即使状态没变，也要把被「关」「开」等中间字符过滤过的内容恢复
  if (!unlocked) { renderContent(''); return; }
  unlocked = false;
  privateCats = [];
  if (activeCat !== null && activeCat >= NAV_DATA.length) activeCat = null;
  $('#privateBanner').hidden = true;
  renderAll(true);
  toast('隐私模式已关闭', 'lock');
}

searchInput.addEventListener('input', () => {
  const v = searchInput.value;
  $('#searchClear').hidden = !v;
  $('#searchKbd').style.display = v ? 'none' : '';
  const phrase = v.trim();
  if (phrase === '开门') {
    cancelRender();
    resetSearchUI();
    searchInput.blur();
    unlock();
    return;
  }
  if (phrase === '关门') {
    cancelRender();
    resetSearchUI();
    searchInput.blur();
    lock();
    return;
  }
  scheduleRender();   // 防抖：连续输入时只渲染最后一次
});
$('#searchClear').addEventListener('click', () => {
  clearSearch();
  searchInput.focus();
});
searchInput.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && searchInput.value.trim()) {
    if (renderTimer) flushRender();   // 防抖还没触发时，先渲染出最新结果再打开第一个
    document.querySelector('#sections .card')?.click();
  } else if (e.key === 'Escape' && searchInput.value) {
    clearSearch();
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

/* ---------- 侧边栏（手机抽屉） ---------- */
let sidebarOpener = null;
function openSidebar(e) {
  sidebarOpener = (e && e.currentTarget) || document.activeElement;
  $('#sidebar').classList.add('open');
  $('#overlay').hidden = false;
  document.body.style.overflow = 'hidden';
  $('#sidebarClose').focus({ preventScroll: true });
}
function closeSidebar() {
  const wasOpen = $('#sidebar').classList.contains('open');
  $('#sidebar').classList.remove('open');
  $('#overlay').hidden = true;
  document.body.style.overflow = '';
  // 关闭后把焦点还给打开它的按钮（按钮不可见时不还，比如窗口被拉宽到桌面布局）
  if (wasOpen && sidebarOpener && sidebarOpener.isConnected && sidebarOpener.getClientRects().length) {
    sidebarOpener.focus({ preventScroll: true });
  }
  sidebarOpener = null;
}
document.querySelectorAll('[data-open-sidebar]').forEach((b) => b.addEventListener('click', openSidebar));
$('#sidebarClose').addEventListener('click', closeSidebar);
$('#overlay').addEventListener('click', closeSidebar);
onMedia(window.matchMedia('(min-width: 1024px)'), (e) => { if (e.matches) closeSidebar(); });

/* ---------- 主题 ---------- */
$('#themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch {  }
});
// 没手动选过主题时，跟随系统深浅色的实时变化
onMedia(window.matchMedia('(prefers-color-scheme: dark)'), (e) => {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch {  }
  if (!saved) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
});

/* ---------- 滚动：进度环 / 顶部栏 / 侧边栏高亮 ---------- */
const ring = $('#ringFg');
const mobileBar = $('#mobileBar');
const pageHeader = $('#pageHeader');
const CIRC = 2 * Math.PI * 22;
ring.style.strokeDasharray = String(CIRC);
ring.style.strokeDashoffset = String(CIRC);

function refreshScrollUI() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - innerHeight;
  ring.style.strokeDashoffset = String(CIRC * (1 - (max > 0 ? Math.min(y / max, 1) : 0)));
  mobileBar.classList.toggle('show', y > pageHeader.offsetHeight);
  updateActive();
}

let ringRunning = false;
let ringLastY = -1;
let ringStill = 0;
function ringLoop() {
  refreshScrollUI();
  const y = window.scrollY;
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

/* ---------- 运行时长 / 一言 / 壁纸 ---------- */
function tickUptime() {
  const diff = Math.max(0, Date.now() - new Date(SITE_CONFIG.startDate).getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  $('#uptime').textContent = `已稳定运行 ${d} 天 ${h} 时 ${m} 分 ${s} 秒`;
}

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

function loadWallpaper() {
  const bg = $('#bannerBg');

  const sources = [SITE_CONFIG.wallpaper, SITE_CONFIG.wallpaperFallback].filter(Boolean);
  const tryNext = (i) => {
    if (i >= sources.length) { bg.classList.add('loaded'); return; }
    const img = new Image();
    img.onload = () => { bg.style.backgroundImage = `url("${sources[i]}")`; bg.classList.add('loaded'); };
    img.onerror = () => tryNext(i + 1);
    img.src = sources[i];
  };
  tryNext(0);
}

/* ---------- 启动 ---------- */
document.title = `${SITE_CONFIG.title} - 个人收藏的常用网站导航`;
{
  const year = String(new Date().getFullYear());
  $('#versionText').textContent = `v${SITE_CONFIG.version} · © ${year}`;
  $('#year').textContent = year;
}
$('#mailLink').href = `mailto:${SITE_CONFIG.email}`;
$('#searchKbd').textContent = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') ? '⌘ K' : 'Ctrl K';
renderAll(true);
tickUptime();
setInterval(tickUptime, 1000);
loadQuote();
loadWallpaper();
