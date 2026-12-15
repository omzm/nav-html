#!/usr/bin/env node
// nav-html 数据校验：无依赖，Node >= 18 直接跑
// 用法：node scripts/validate-data.mjs
// 检查 data.js 里的 NAV_DATA（公开链接）、SECRET_DATA（隐私链接，XOR 123 + Base64）、RAW_FILE_CATS（文件视图）
// 隐私条目的报错只报位置，不打印标题和 URL，避免日志泄露
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const err = (msg) => errors.push(msg);

// 在沙箱里执行 data.js，取出四个顶层常量（data.js 是浏览器脚本，没有 export）
function loadData() {
  const src = readFileSync(join(root, 'data.js'), 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(
    src + '\n;globalThis.__data = { NAV_DATA, SECRET_DATA, SITE_CONFIG, RAW_FILE_CATS };',
    ctx,
    { filename: 'data.js' },
  );
  return ctx.__data;
}

// 与 app.js decodeSecret() 相同的解码：Base64 -> 逐字节 XOR 123 -> UTF-8 JSON
function decodeSecret(secret) {
  const bin = Buffer.from(secret, 'base64');
  const bytes = Buffer.from(bin.map((b) => b ^ 123));
  return JSON.parse(bytes.toString('utf8'));
}

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

// URL 校验：必填、能解析、协议只允许 http/https。返回规范化后的 URL（查重复用），失败返回 null
function checkUrl(raw, where) {
  if (!isNonEmptyString(raw)) {
    err(`${where}：URL 必填且不能为空`);
    return null;
  }
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    err(`${where}：URL 无法解析`);
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    err(`${where}：URL 协议不允许（${u.protocol}），只允许 http/https`);
    return null;
  }
  if (!u.hostname) {
    err(`${where}：URL 缺少主机名`);
    return null;
  }
  // 规范化：协议/主机小写（URL 已处理），路径去掉末尾斜杠（根路径除外），保留 query 和 hash
  const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : u.pathname;
  return `${u.protocol}//${u.host}${path}${u.search}${u.hash}`;
}

// 校验一组分类（NAV_DATA / 隐私 / RAW_FILE_CATS 共用，itemsKey 是 links 或 files）
// label 用于报错定位；hideDetails=true 时不打印条目标题（隐私数据）
function checkCats(cats, { label, itemsKey, hideDetails = false, seenUrls, seenCatNames }) {
  if (!Array.isArray(cats)) {
    err(`${label}：必须是数组`);
    return 0;
  }
  let count = 0;
  cats.forEach((cat, ci) => {
    const catWhere = hideDetails ? `${label} 第 ${ci + 1} 个分类` : `${label} 分类「${cat?.name ?? '?'}」`;
    if (!cat || typeof cat !== 'object') {
      err(`${catWhere}：分类必须是对象`);
      return;
    }
    if (!isNonEmptyString(cat.name)) {
      err(`${catWhere}：分类名必填且不能为空`);
    } else if (seenCatNames) {
      const name = cat.name.trim();
      if (seenCatNames.has(name)) err(`${catWhere}：分类名重复「${name}」`);
      seenCatNames.add(name);
    }
    const items = cat[itemsKey];
    if (!Array.isArray(items)) {
      err(`${catWhere}：${itemsKey} 必须是数组`);
      return;
    }
    if (items.length === 0) err(`${catWhere}：${itemsKey} 为空，空分类不应保留`);
    items.forEach((item, ii) => {
      count++;
      const where = hideDetails
        ? `${catWhere} 第 ${ii + 1} 条`
        : `${catWhere} 条目「${item?.title ?? '?'}」`;
      if (!item || typeof item !== 'object') {
        err(`${where}：条目必须是对象`);
        return;
      }
      if (!isNonEmptyString(item.title)) err(`${where}：标题必填且不能为空`);
      // 条目若自带分类字段，必须指向已存在的分类（当前数据是嵌套结构，一般没有这个字段）
      if (item.category !== undefined && seenCatNames && !seenCatNames.has(String(item.category).trim())) {
        err(`${where}：引用的分类「${item.category}」不存在`);
      }
      const normalized = checkUrl(item.url, where);
      if (normalized) {
        if (seenUrls.has(normalized)) {
          const first = seenUrls.get(normalized);
          err(hideDetails || first.hide
            ? `${where}：URL 与 ${first.where} 重复`
            : `${where}：URL 重复（${normalized}），首次出现在 ${first.where}`);
        } else {
          seenUrls.set(normalized, { where, hide: hideDetails });
        }
      }
      // icon 若是 URL 字符串，同样只允许 http/https
      if (isNonEmptyString(item.icon) && /^[a-z][a-z0-9+.-]*:/i.test(item.icon.trim()) && !item.icon.trim().startsWith('<')) {
        checkUrl(item.icon, `${where} 的 icon`);
      }
    });
  });
  return count;
}

let data;
try {
  data = loadData();
} catch (e) {
  console.error(`✗ data.js 加载失败：${e.message}`);
  process.exit(1);
}

let privateCats = [];
try {
  privateCats = decodeSecret(data.SECRET_DATA);
} catch (e) {
  err(`SECRET_DATA 解码失败（Base64/XOR/JSON）：${e.message}`);
}

// 公开 + 隐私共用一个重复 URL 池和分类名池
const navUrls = new Map();
const navCatNames = new Set();
const publicCount = checkCats(data.NAV_DATA, {
  label: 'NAV_DATA', itemsKey: 'links', seenUrls: navUrls, seenCatNames: navCatNames,
});
const privateCount = checkCats(privateCats, {
  label: '隐私列表', itemsKey: 'links', hideDetails: true, seenUrls: navUrls, seenCatNames: navCatNames,
});
// 文件视图单独一个池（文件 URL 与导航链接重合不算重复）
const rawCount = checkCats(data.RAW_FILE_CATS, {
  label: 'RAW_FILE_CATS', itemsKey: 'files', seenUrls: new Map(), seenCatNames: new Set(),
});

if (errors.length > 0) {
  console.error(`✗ 数据校验失败，共 ${errors.length} 个问题：`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `✓ 数据校验通过：公开链接 ${publicCount} 条、隐私链接 ${privateCount} 条、文件条目 ${rawCount} 条，` +
  '标题/分类/URL 必填、协议白名单、重复 URL、分类引用均正常。',
);
