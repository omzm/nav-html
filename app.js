'use strict';

const $ = (sel) => document.querySelector(sel);

let unlocked = false;
let privateCats = [];
let activeCat = null;
let viewMode = 'default';
let scrollLockUntil = 0;

const ALL_ICON = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 10.75L12 3l9 7.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 9.75V20h13V9.75" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 20v-6h5v6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GLOBE_ICON = '<svg class="globe" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"/></svg>';
const EXT_ICON = '<svg class="card-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>';
const COPY_ICON = '<svg class="card-ext" viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="9" y="9" width="11" height="11" rx="2" stroke-width="2"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>';
const FILE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 3v5h5"/></svg>';
const LIST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.5 6H21M8.5 12H21M8.5 18H21M3.6 6h.01M3.6 12h.01M3.6 18h.01"/></svg>';
const FOLDER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function isSvg(s) { return typeof s === 'string' && s.trim().startsWith('<svg'); }
function isEmojiIcon(s) {
  return typeof s === 'string' && s.trim() && !/^https?:\/\//i.test(s) && !isSvg(s) && [...s.trim()].length <= 4;
}
function domainOf(url) { try { return new URL(url).hostname; } catch { return ''; } }
function onMedia(mq, fn) {
  mq.addEventListener('change', fn);
}
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
function scrollBehavior() { return reducedMotion.matches ? 'auto' : 'smooth'; }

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

const LETTER_COLORS = ['#2563eb', '#0891b2', '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#475569'];
function letterColor(str) {
  let h = 0;
  for (const ch of String(str || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return LETTER_COLORS[h % LETTER_COLORS.length];
}
function letterIcon(title) {
  const ch = [...String(title || '').trim()][0] || '?';
  return `<span class="letter" style="--lc:${letterColor(title)}">${esc(ch.toUpperCase())}</span>`;
}

function cardIconHtml(link) {
  const icon = (link.icon || '').trim();
  if (/^https?:\/\//i.test(icon)) {
    return `<img src="${esc(icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  if (isEmojiIcon(icon)) return `<span class="emoji">${esc(icon)}</span>`;
  const domain = domainOf(link.url);
  if (!domain) return letterIcon(link.title);
  const primary = `https://www.faviconextractor.com/favicon/${encodeURIComponent(domain)}?larger=true`;
  // 全部链接统一：先走自己的 Worker；没有部署 Worker 时，退回 faviconextractor，最后字母块。
  // Google 的 s2 不进这条链：它查不到时会 301 到默认地球图并以 200 返回，浏览器收不到
  // error 事件，链会卡在地球图上、永远到不了字母块。
  return `<img src="/favicon?domain=${encodeURIComponent(domain)}" alt="" loading="lazy" decoding="async" data-fallbacks="${esc(JSON.stringify([primary]))}">`;
}

// 有没有部署自己的 Worker：只在某个图标第一次加载失败时探一次，结果缓存。
// /favicon?domain= 不带域名时 Worker 返回 400，纯静态托管返回 404，以此区分。
let workerIconsPromise = null;
function hasWorkerIcons() {
  if (!workerIconsPromise) {
    workerIconsPromise = fetch('/favicon?domain=', { cache: 'no-store' })
      .then((r) => r.status === 400)
      .catch(() => false);
  }
  return workerIconsPromise;
}

$('#sections').addEventListener('error', async (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  // 有 Worker 时它已经在服务端逐家查过（DDG → faviconextractor），404 就是真没有，
  // 不再去浏览器里逐家试（占位图可能以 200 加载、收不到 error，链会卡住），直接字母块
  if (await hasWorkerIcons()) {
    if (img.parentNode) img.parentNode.innerHTML = letterIcon(img.closest('.card')?.dataset.tipTitle);
    return;
  }
  let next = '';
  if (img.dataset.fallbacks) {
    let list = [];
    try { list = JSON.parse(img.dataset.fallbacks); } catch { /* 忽略损坏的列表，直接走字母块 */ }
    next = list.shift() || '';
    if (list.length) img.dataset.fallbacks = JSON.stringify(list);
    else delete img.dataset.fallbacks;
  }
  if (next) img.src = next;
  else if (img.parentNode) img.parentNode.innerHTML = letterIcon(img.closest('.card')?.dataset.tipTitle);
}, true);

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

function updateActive() {
  if (viewMode !== 'default' || Date.now() < scrollLockUntil) return;
  let idx = null;
  for (const s of document.querySelectorAll('#sections .cat-section')) {
    if (s.getBoundingClientRect().top <= 120) idx = Number(s.id.slice(4)); else break;
  }
  // 页面到底时最后几个分类滚不到顶部，直接高亮最后一个
  if (window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) {
    const last = [...document.querySelectorAll('#sections .cat-section')].pop();
    if (last) idx = Number(last.id.slice(4));
  }
  setActive(idx);
}

function announceResults(visible, q, unit) {
  $('#searchStatus').textContent = q ? `找到 ${visible} 个${unit}` : '';
}

function setEmpty(visible, query) {
  $('#emptyState').hidden = visible > 0;
  const q = (query || '').trim();
  $('.empty-title').textContent = q ? `没有找到「${q}」相关的结果` : '没有找到匹配的结果';
}

// 卡片只生成一次，搜索和切换视图时复用（图标不用重新创建）
const cardCache = new WeakMap();

// 搜索用的网址：去掉协议和 www，避免搜 http、www 时全部命中
const bareUrl = (url) => String(url).replace(/^https?:\/\/(www\.)?/i, '');

// 两种视图共用的分类渲染：只有数据来源、匹配字段和卡片内容不同
function renderList(query, { cats, itemsKey, text, card, fallbackIcon, unit, withId }) {
  const wrap = $('#sections');
  wrap.innerHTML = '';
  const q = (query || '').trim().toLowerCase();
  let visible = 0;
  cats.forEach((cat, i) => {
    const items = q ? cat[itemsKey].filter((item) => `${text(item)}\n${cat.name}\n${bareUrl(item.url)}`.toLowerCase().includes(q)) : cat[itemsKey];
    if (!items.length) return;
    visible += items.length;
    const sec = document.createElement('section');
    sec.className = 'cat-section';
    if (withId) sec.id = `cat-${i}`;
    sec.innerHTML = `
      <div class="cat-head">
        <div class="cat-head-icon">${iconHtml(cat.icon) || fallbackIcon}</div>
        <div><h2>${esc(cat.name)}</h2></div>
      </div>
      <div class="grid"></div>`;
    sec.querySelector('.grid').append(...items.map((item) => {
      if (!cardCache.has(item)) cardCache.set(item, card(item));
      return cardCache.get(item);
    }));
    wrap.appendChild(sec);
  });
  setEmpty(visible, query);
  announceResults(visible, q, unit);
}

function makeCard(item, iconBox, actionIcon, extra = '') {
  const a = document.createElement('a');
  a.className = 'card';
  a.href = item.url;
  a.draggable = false;
  a.dataset.tipTitle = item.title;
  a.dataset.tipDesc = item.desc || '';
  a.innerHTML = `
    <div class="card-row">
      ${iconBox}
      <div class="card-body">
        <div class="card-title-row"><span class="card-title">${esc(item.title)}</span>${actionIcon}</div>
        <p class="card-desc">${esc(item.desc || '')}</p>
        ${extra}
      </div>
    </div>`;
  return a;
}

function linkCard(link) {
  const a = makeCard(link, `<div class="card-icon">${cardIconHtml(link)}</div>`, EXT_ICON);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function fileCard(f) {
  const author = f.author ? `<p class="card-author">${esc(f.author)}</p>` : '';
  const a = makeCard(f, `<div class="card-icon file-icon">${FILE_ICON}</div>`, COPY_ICON, author);
  a.addEventListener('click', (e) => { e.preventDefault(); copyLink(f.url, f.title); });
  return a;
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

function renderContent(query, animate = false) {
  hideTip();
  $('#sections').classList.toggle('no-anim', !animate);
  if (viewMode === 'files') {
    renderList(query, { cats: RAW_FILE_CATS, itemsKey: 'files', text: (f) => `${f.title} ${f.desc || ''} ${f.author || ''}`, card: fileCard, fallbackIcon: FILE_ICON, unit: '文件' });
  } else {
    renderList(query, { cats: currentCats(), itemsKey: 'links', text: (l) => `${l.title} ${l.desc || ''}`, card: linkCard, fallbackIcon: GLOBE_ICON, unit: '链接', withId: true });
  }
  mountToggle();
  requestAnimationFrame(refreshScrollUI);
}

function renderAll(animate = false) {
  renderNav();
  renderContent($('#searchInput').value, animate);
}

const toggleEl = document.createElement('div');
toggleEl.className = 'view-toggle';
toggleEl.setAttribute('role', 'group');
toggleEl.setAttribute('aria-label', '视图切换');
toggleEl.innerHTML = `
  <button class="view-btn active" data-view="default" aria-pressed="true">${LIST_ICON}默认</button>
  <button class="view-btn" data-view="files" aria-pressed="false">${FOLDER_ICON}文件</button>`;
toggleEl.querySelectorAll('.view-btn').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.view === viewMode) return;
  setView(b.dataset.view);
  b.focus({ preventScroll: true }); // 切换视图会重新挂载按钮，焦点要还回来
}));

const viewBar = document.createElement('div');
viewBar.className = 'view-bar';
$('#sections').before(viewBar);
function mountToggle() {
  const head = document.querySelector('#sections .cat-section .cat-head');
  (head || viewBar).appendChild(toggleEl);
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
      $('#pageHeader').scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    } else {
      document.getElementById(`cat-${idx}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    }
  });
}

function unlock() {
  if (unlocked) { toast('隐私模式已处于开启状态', 'warn'); renderContent(''); return; }
  try { privateCats = decodeSecret(); } catch { toast('隐私数据解码失败', 'warn'); renderContent(''); return; }
  unlocked = true;
  setView('default', false);
  $('#privateBanner').hidden = false;
  renderAll(true);
  toast('隐私模式已开启');
  const firstPriv = NAV_DATA.length;
  setTimeout(() => document.getElementById(`cat-${firstPriv}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' }), 350);
}
function lock() {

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
  const gate = new Map([['开门', unlock], ['关门', lock]]).get(phrase);
  if (gate) {
    cancelRender();
    resetSearchUI();
    searchInput.blur();
    window.closeBannerSearch?.();
    gate();
    return;
  }
  scheduleRender();
});
$('#searchClear').addEventListener('click', () => {
  clearSearch();
  searchInput.focus();
});
searchInput.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter' && searchInput.value.trim()) {
    if (renderTimer) flushRender();
    document.querySelector('#sections .card')?.click();
  }
});
$('#exitPrivate').addEventListener('click', lock);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#sidebar').classList.contains('open')) { closeSidebar(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!$('#logModal').hidden || $('#sidebar').classList.contains('open')) return;
    if (window.scrollY > $('#pageHeader').offsetHeight / 2) window.scrollTo({ top: 0, behavior: scrollBehavior() });
    if (window.openBannerSearch) window.openBannerSearch(false); // 先展开（同步解除 inert）
    searchInput.focus({ preventScroll: true });
    searchInput.select();
  }
});

let sidebarOpener = null;
const sidebarBackground = () => [$('.main'), $('#themeToggle'), $('#backTop'), $('#changelogBtn')].filter(Boolean);
function setSidebarBackgroundInert(on) {
  for (const el of sidebarBackground()) {
    el.inert = on;
  }
  document.querySelectorAll('[data-open-sidebar]').forEach((b) => {
    b.setAttribute('aria-expanded', on ? 'true' : 'false');
  });
}
function openSidebar(e) {
  sidebarOpener = (e && e.currentTarget) || document.activeElement;
  $('#sidebar').classList.add('open');
  $('#overlay').hidden = false;
  document.body.style.overflow = 'hidden';
  setSidebarBackgroundInert(true);
  // visibility 过渡开始前 focus 会失效，延两帧等抽屉可见再聚焦
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if ($('#sidebar').classList.contains('open')) $('#sidebarClose').focus({ preventScroll: true });
  }));
}
function closeSidebar() {
  const wasOpen = $('#sidebar').classList.contains('open');
  $('#sidebar').classList.remove('open');
  $('#overlay').hidden = true;
  document.body.style.overflow = '';
  setSidebarBackgroundInert(false);

  if (wasOpen && sidebarOpener && sidebarOpener.isConnected && sidebarOpener.getClientRects().length) {
    sidebarOpener.focus({ preventScroll: true });
  }
  sidebarOpener = null;
}
document.querySelectorAll('[data-open-sidebar]').forEach((b) => b.addEventListener('click', openSidebar));
$('#sidebarClose').addEventListener('click', closeSidebar);
// 抽屉左滑关闭
{
  const sb = $('#sidebar');
  let sx = 0, sy = 0, dx = 0, tracking = false;
  sb.addEventListener('touchstart', (e) => {
    if (!sb.classList.contains('open') || e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; tracking = true;
  }, { passive: true });
  sb.addEventListener('touchmove', (e) => {
    if (!tracking) return;
    dx = e.touches[0].clientX - sx;
    const dy = e.touches[0].clientY - sy;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) { tracking = false; sb.style.translate = ''; return; }
    if (dx < 0) { sb.style.transition = 'none'; sb.style.translate = dx + 'px 0'; }
  }, { passive: true });
  const endSwipe = () => {
    if (!tracking) return;
    tracking = false;
    sb.style.transition = ''; sb.style.translate = '';
    if (dx < -60) closeSidebar();
    dx = 0;
  };
  sb.addEventListener('touchend', endSwipe);
  sb.addEventListener('touchcancel', endSwipe);
}

$('#overlay').addEventListener('click', closeSidebar);
onMedia(window.matchMedia('(min-width: 1024px)'), (e) => { if (e.matches) closeSidebar(); });

// 浏览器地址栏颜色跟随页面主题（而不只是系统设置）
function syncThemeColor() {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = color; });
}
syncThemeColor();

$('#themeToggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  syncThemeColor();
  loadWallpaper();
  try { localStorage.setItem('theme', next); } catch {  }
});

onMedia(window.matchMedia('(prefers-color-scheme: dark)'), (e) => {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch {  }
  if (!saved) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
  syncThemeColor();
  loadWallpaper();
});

const ring = $('#ringFg');
const footerEl = $('.footer');
const fabTheme = $('#themeToggle');
const fabTop = $('#backTop');
const fabLog = $('#changelogBtn');
const mobileBar = $('#mobileBar');
const pageHeader = $('#pageHeader');
const CIRC = 2 * Math.PI * 22;
ring.style.strokeDasharray = String(CIRC);
ring.style.strokeDashoffset = String(CIRC);

function refreshScrollUI() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - innerHeight;
  ring.style.strokeDashoffset = String(CIRC * (1 - (max > 0 ? Math.min(y / max, 1) : 0)));
  // 悬浮球最低停在页脚上边线：页脚进入视口后把两球整体上推，不压页脚文字
  const footerTop = footerEl.getBoundingClientRect().top;
  const lift = Math.max(0, innerHeight - footerTop);
  fabTheme.style.translate = lift ? `0 ${-lift}px` : '';
  fabTop.style.translate = lift ? `0 ${-lift}px` : '';
  fabLog.style.translate = lift ? `0 ${-lift}px` : '';
  mobileBar.classList.toggle('show', y > pageHeader.offsetHeight);
  updateActive();
}

// 滚动时每帧最多刷新一次
let scrollQueued = false;
window.addEventListener('scroll', () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; refreshScrollUI(); });
}, { passive: true });
window.addEventListener('resize', refreshScrollUI);
$('#backTop').addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollBehavior() }));

// 悬浮球默认缩小，点哪个放大哪个，0.5 秒后自动缩回
const fabs = [fabLog, fabTheme, fabTop];
const fabTimers = new Map();
function fabWake(btn) {
  btn.classList.add('fab-open');
  clearTimeout(fabTimers.get(btn));
  fabTimers.set(btn, setTimeout(() => btn.classList.remove('fab-open'), 500));
}
const canHover = window.matchMedia('(hover: hover)');
fabs.forEach((b) => {
  b.addEventListener('pointerdown', () => fabWake(b));
  b.addEventListener('mouseenter', () => {           // 仅真鼠标：悬停期间保持放大
    if (!canHover.matches) return;                   // 触屏模拟的 mouseenter 不处理，避免一直不缩回
    clearTimeout(fabTimers.get(b));
    b.classList.add('fab-open');
  });
  b.addEventListener('mouseleave', () => { if (canHover.matches) fabWake(b); }); // 离开后 0.5s 缩回
});

// 更新日志弹层
const logModal = $('#logModal');
const logBackground = () => [$('.main'), $('#sidebar'), fabTheme, fabTop, fabLog];
let logOpener = null;
function openLog() {
  $('#logBody').innerHTML = CHANGELOG.map((c) =>
    `<div class="log-item"><span class="log-ver">v${esc(c.version)}</span><span class="log-date">${esc(c.date)}</span><ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`
  ).join('');
  logOpener = document.activeElement;
  logModal.hidden = false;
  document.body.style.overflow = 'hidden';
  logBackground().forEach((el) => { el.inert = true; });
  $('#logClose').focus({ preventScroll: true });
}
function closeLog() {
  if (logModal.hidden) return;
  logModal.hidden = true;
  document.body.style.overflow = '';
  logBackground().forEach((el) => { el.inert = false; });   // 先解除 inert 再还焦点
  if (logOpener && logOpener.isConnected) logOpener.focus({ preventScroll: true });
  logOpener = null;
}
fabLog.addEventListener('click', openLog);
$('#logClose').addEventListener('click', closeLog);
logModal.querySelector('.log-backdrop').addEventListener('click', closeLog);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLog(); });

// 卡片完整描述浮层：桌面悬停、手机长按
const descTip = $('#descTip');
let tipTimer = null;
let tipHideTimer = null;
let longPressFired = false;
let tipCard = null;
function showTip(card) {
  if (card === tipCard && !descTip.hidden) return;   // 同一张卡片内移动不重建
  const desc = card.dataset.tipDesc;
  if (!desc) { hideTip(); return; }                  // 无描述：隐藏旧浮层
  clearTimeout(tipHideTimer);
  tipCard = card;
  descTip.innerHTML = `<div class="tip-title"></div><div class="tip-desc"></div>`;
  descTip.querySelector('.tip-title').textContent = card.dataset.tipTitle;
  descTip.querySelector('.tip-desc').textContent = desc;
  descTip.hidden = false;
  const r = card.getBoundingClientRect();
  const tw = descTip.offsetWidth;
  const th = descTip.offsetHeight;
  let left = Math.min(Math.max(12, r.left), innerWidth - tw - 12);
  let top = r.bottom + 8;
  if (top + th > innerHeight - 12) top = Math.max(12, r.top - th - 8);
  descTip.style.left = `${left}px`;
  descTip.style.top = `${top}px`;
}
function hideTip() { descTip.hidden = true; tipCard = null; }
document.addEventListener('mouseover', (e) => {
  if (!window.matchMedia('(hover: hover)').matches) return;
  const card = e.target.closest('.card');
  if (card) showTip(card); else hideTip();
});
document.addEventListener('touchstart', (e) => {
  const card = e.target.closest('.card');
  if (!card) { hideTip(); return; }
  longPressFired = false;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => { longPressFired = true; showTip(card); }, 450);
}, { passive: true });
function endPress() {
  clearTimeout(tipTimer);
  clearTimeout(tipHideTimer);
  if (longPressFired) tipHideTimer = setTimeout(hideTip, 1600);
}
// 长按被系统打断时只会触发 touchcancel，同样要收起浮层
document.addEventListener('touchend', endPress, { passive: true });
document.addEventListener('touchcancel', endPress, { passive: true });
document.addEventListener('contextmenu', (e) => {
  if (longPressFired && e.target.closest('.card')) e.preventDefault();
});
document.addEventListener('touchmove', () => { clearTimeout(tipTimer); hideTip(); }, { passive: true });
document.addEventListener('click', (e) => {
  if (longPressFired && e.target.closest('.card')) { e.preventDefault(); e.stopPropagation(); longPressFired = false; }
}, true);
document.addEventListener('focusin', (e) => {
  const card = e.target.closest && e.target.closest('.card');
  if (card && e.target.matches(':focus-visible')) showTip(card);
});
document.addEventListener('focusout', (e) => {
  if (e.target.closest && e.target.closest('.card')) hideTip();
});
window.addEventListener('scroll', hideTip, { passive: true });

function tickUptime() {
  const diff = Math.max(0, Date.now() - new Date(SITE_CONFIG.startDate).getTime());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  $('#uptime').textContent = `已稳定运行 ${d} 天 ${h} 时 ${m} 分 ${s} 秒`;
}


let wallpaperStarted = false;
function loadWallpaper() {
  if (wallpaperStarted) return;
  if (document.documentElement.dataset.theme === 'dark') return;     // 暗黑下壁纸被隐藏，不下载
  if (navigator.connection && navigator.connection.saveData) return; // 省流量模式：保留渐变底色，不加载壁纸
  wallpaperStarted = true;
  const bg = $('#bannerBg');

  const sources = [SITE_CONFIG.wallpaper, SITE_CONFIG.wallpaperFallback].filter(Boolean);
  const tryNext = (i) => {
    if (i >= sources.length) return; // 全部失败时保留 .banner 上的渐变兜底
    const img = new Image();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = img.onerror = null;
      if (ok) { bg.style.backgroundImage = `url("${sources[i]}")`; bg.classList.add('loaded'); }
      else tryNext(i + 1);
    };
    const timer = setTimeout(() => finish(false), 10000);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = sources[i];
  };
  tryNext(0);
}

document.title = `${SITE_CONFIG.title} - 个人收藏的常用网站导航`;
document.querySelectorAll('.site-title').forEach((el) => { el.textContent = SITE_CONFIG.title; });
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
loadWallpaper();

// 标题粒子碎裂重组：window.bannerTitleMorph('open' | 'closed')
(function () {
  var banner = document.querySelector('.banner');
  var h1 = document.querySelector('.banner h1.site-title');
  if (!banner || !h1 || !SITE_CONFIG.titleAlt) { window.bannerTitleMorph = function () {}; return; }

  var cv = document.createElement('canvas');
  cv.className = 'title-fx';
  cv.setAttribute('aria-hidden', 'true');
  banner.appendChild(cv);
  var ctx = cv.getContext('2d');

  var TEXT = { closed: SITE_CONFIG.title, open: SITE_CONFIG.titleAlt };
  var LANG = { closed: 'zh-CN', open: 'en' };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DUR = 1500;
  var shown = 'closed', want = 'closed', busy = false;

  function samplePoints(text, left, baseY, font, spacing) {
    var w = 560, h = 140, c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.font = font; g.textAlign = 'left'; g.textBaseline = 'alphabetic';   // 按基线对齐，和页面上的真实文字一致
    if ('letterSpacing' in g) {
      g.letterSpacing = spacing;
      g.fillText(text, 0, 100);
    } else {   // 部分浏览器（如 Safari）的 canvas 不支持字距：逐字绘制补上，否则结尾会横向错开
      var gap = parseFloat(spacing) || 0, px = 0;
      Array.from(text).forEach(function (ch) { g.fillText(ch, px, 100); px += g.measureText(ch).width + gap; });
    }
    var d = g.getImageData(0, 0, w, h).data, out = [];
    for (var y = 0; y < h; y += 2) for (var x = 0; x < w; x += 2)
      if (d[(y * w + x) * 4 + 3] > 110) out.push([x + left + 1, y + 1 - 100 + baseY]);   // +1：取 2×2 采样格的中心，否则整体偏左上 1px
    return out;
  }
  function eo(t) { return 1 - Math.pow(1 - t, 3); }
  function eio(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(v) { return Math.min(1, Math.max(0, v)); }

  function setText(state) { h1.textContent = TEXT[state]; h1.lang = LANG[state]; }

  // 量出页面排版里这段文字的基线位置（零尺寸行内块的底边就落在基线上）
  function baselineOf(state) {
    setText(state);
    var mark = document.createElement('span');
    mark.style.cssText = 'display:inline-block;width:0;height:0';
    h1.appendChild(mark);
    var y = mark.getBoundingClientRect().bottom;
    mark.remove();
    return y;
  }

  function morph(from, to, done) {
    var r = banner.getBoundingClientRect(), hr = h1.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cs = getComputedStyle(h1), font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var cx = hr.left - r.left + hr.width / 2, cy = hr.top - r.top + hr.height / 2;
    var left = hr.left - r.left;   // 标题左边缘，两段文字都从这里起笔
    var baseB = baselineOf(to) - r.top, baseA = baselineOf(from) - r.top;   // 最后量 from，标题文字保持原样
    var key = function (p) { return p[0] + (Math.random() - 0.5) * 28; };
    var A = samplePoints(TEXT[from], left, baseA, font, cs.letterSpacing).sort(function (a, b) { return key(a) - key(b); });
    var B = samplePoints(TEXT[to], left, baseB, font, cs.letterSpacing).sort(function (a, b) { return key(a) - key(b); });
    var n = Math.max(A.length, B.length), ps = [];
    if (!n) { setText(to); done(); return; }
    for (var i = 0; i < n; i++) {
      var a = A[Math.floor(i * A.length / n)], b = B[Math.floor(i * B.length / n)];
      var ang = Math.atan2(a[1] - cy, a[0] - cx) + (Math.random() - 0.5) * 1.6;
      var dist = 30 + Math.random() * 95;
      ps.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1],
        sx: a[0] + Math.cos(ang) * dist, sy: a[1] + Math.sin(ang) * dist - 10,
        d: Math.random() * 0.22, s: 1.5 + Math.random() * 1.8, o: 0.75 + Math.random() * 0.25 });
    }
    h1.style.transition = 'none'; h1.style.opacity = '0';
    cv.style.transition = 'none'; cv.style.opacity = '1';
    var t0 = performance.now();
    (function frame(now) {
      var t = clamp((now - t0) / DUR);
      ctx.clearRect(0, 0, r.width, r.height);
      ctx.fillStyle = '#fff';
      for (var j = 0; j < ps.length; j++) {
        var p = ps[j], u = clamp((t - p.d) / (1 - p.d)), x, y, k;
        if (u < 0.32) { k = eo(u / 0.32); x = p.ax + (p.sx - p.ax) * k; y = p.ay + (p.sy - p.ay) * k; }
        else { k = eio((u - 0.32) / 0.68); x = p.sx + (p.bx - p.sx) * k; y = p.sy + (p.by - p.sy) * k; }
        var end = clamp((u - 0.7) / 0.3), size = p.s + (2 - p.s) * end;   // 收尾时收成 2px 实心格，轮廓与文字一致
        ctx.globalAlpha = p.o + (1 - p.o) * end;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
      if (t < 1) { requestAnimationFrame(frame); return; }
      setText(to);
      void h1.offsetWidth;
      h1.style.opacity = '1';   // 文字立即完整显示，只让上层粒子淡出，避免交叉淡化时变暗一下
      cv.style.transition = 'opacity 0.2s'; cv.style.opacity = '0';
      setTimeout(function () { ctx.clearRect(0, 0, r.width, r.height); }, 220);
      done();
    })(t0);
  }

  function run() {
    if (shown === want) return;
    busy = true;
    var from = shown, to = want;
    if (reduce.matches || !banner.offsetParent) { setText(to); shown = to; busy = false; run(); return; }
    morph(from, to, function () { shown = to; busy = false; run(); });
  }
  window.bannerTitleMorph = function (state) { want = state; if (!busy) run(); };
})();

// 顶部副标题点击展开搜索（笔画边框动画在 style.css）
(function () {
  var banner = document.querySelector('.banner');
  var sub = document.querySelector('.banner-sub');
  var wrap = document.querySelector('.banner .search-wrap');
  var input = document.getElementById('searchInput');
  if (!banner || !sub || !wrap || !input) return;

  wrap.inert = true; // 收起时不可聚焦、不可 Tab

  var closeTimer = null;
  function openSearch(focusLater) {
    clearTimeout(closeTimer);
    banner.classList.remove('search-closing');
    banner.classList.add('search-open');
    wrap.inert = false;
    if (window.bannerTitleMorph) window.bannerTitleMorph('open');
    if (focusLater) input.focus({ preventScroll: true }); // 必须在点击事件里同步聚焦，iOS 才弹键盘
  }
  function closeSearch() {
    if (!banner.classList.contains('search-open')) return;
    banner.classList.remove('search-open');
    banner.classList.add('search-closing'); // 笔画反向收回：底色先淡出，边框线往回收
    wrap.inert = true;
    if (window.bannerTitleMorph) window.bannerTitleMorph('closed');
    clearTimeout(closeTimer);
    var ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 800;
    closeTimer = setTimeout(function () { banner.classList.remove('search-closing'); }, ms);
  }
  window.openBannerSearch = openSearch;
  window.closeBannerSearch = closeSearch;

  sub.setAttribute('role', 'button');
  sub.tabIndex = 0;
  sub.setAttribute('aria-label', '打开搜索');
  sub.addEventListener('click', function () { openSearch(true); });
  sub.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSearch(true); }
  });

  input.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      if (input.value) clearSearch();
      closeSearch();
      input.blur();
    }
  });
  document.addEventListener('click', function (e) {
    if (banner.classList.contains('search-open') && !e.target.closest('.search-wrap') && !e.target.closest('.banner-sub') && !input.value) {
      closeSearch();
    }
  });
})();
