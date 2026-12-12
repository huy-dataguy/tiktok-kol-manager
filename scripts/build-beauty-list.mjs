import { readFileSync, writeFileSync, existsSync } from 'node:fs';

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
}

function normalizeHandle(value) {
  if (!value) return '';
  let handle = String(value).trim();
  handle = handle.replace(/^https?:\/\/[^/]+\//i, '');
  handle = handle.split('?')[0];
  handle = handle.replace(/\\/g, '');
  handle = handle.replace(/^@+/, '');
  handle = decodeURIComponent(handle);
  return handle.toLowerCase();
}

function parseFollowers(value) {
  if (typeof value === 'number') return value;
  if (!value) return 0;
  const text = String(value).replace(/,/g, '').trim().toUpperCase();
  const match = text.match(/([\d.]+)\s*([KMB])?/);
  if (!match) return 0;
  const number = Number(match[1]);
  const unit = match[2] || '';
  if (unit === 'K') return Math.round(number * 1_000);
  if (unit === 'M') return Math.round(number * 1_000_000);
  if (unit === 'B') return Math.round(number * 1_000_000_000);
  return Math.round(number);
}

function tierOf(followers) {
  if (followers >= 10_000_000) return 'Mega';
  if (followers >= 1_000_000) return 'Macro';
  if (followers >= 100_000) return 'Mid';
  if (followers >= 10_000) return 'Micro';
  return 'Nano';
}

function cleanName(value) {
  return String(value || '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const rows = [];

function add(row) {
  const handle = normalizeHandle(row.handle);
  if (!handle) return;
  const followers = parseFollowers(row.followers);
  rows.push({
    name: cleanName(row.name),
    handle,
    followers,
    followersRaw: String(row.followers ?? ''),
    category: row.category || '',
    bio: row.bio || '',
    sources: [row.source],
    tiktokUrl: `https://www.tiktok.com/@${handle}`,
  });
}

for (const row of readJson('data/raw-beauty.json', [])) {
  add({
    name: row.name,
    handle: row.handle,
    followers: row.followers,
    category: row.source.includes('fashion') ? 'fashion' : 'beauty',
    source: row.source,
  });
}

const pages = readJson('data/source-pages2.json', []);
const tkPage = pages.find((page) => page.url.includes('tkmetrics'));
if (tkPage) {
  for (const line of tkPage.text.split('\n')) {
    if (!line.startsWith('| @')) continue;
    const cells = line.split('|').map((cell) => cell.trim());
    const first = cells[1] || '';
    const name = cells[2] || '';
    const followers = cells[3] || '';
    const match = first.match(/^@(\S+)/);
    if (!match) continue;
    add({ name, handle: match[1], followers, category: 'beauty', source: 'tkmetrics' });
  }
}

for (const row of readJson('data/upagency-initial.json', [])) {
  const category = row.category === 'Mỹ phẩm' ? 'beauty' : row.category === 'Thời trang' ? 'fashion' : '';
  if (!category) continue;
  add({
    name: row.name,
    handle: row.handle,
    followers: row.followers,
    category,
    bio: row.bio,
    source: 'upagency-koc',
  });
}

const revuKoc = pages.find((page) => page.url.includes('koc-tiktok-top-6'));
if (revuKoc) {
  const start = revuKoc.text.indexOf('Danh sách KOC TikTok lĩnh vực làm đẹp');
  const end = revuKoc.text.indexOf('Danh sách KOC TikTok lĩnh vực gia đình');
  const beautySection = start >= 0 && end > start ? revuKoc.text.slice(start, end) : '';
  for (const line of beautySection.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').map((cell) => cell.trim());
    const name = cells[1] || '';
    const url = cells[2] || '';
    const followers = cells[3] || '';
    const match = url.match(/tiktok\.com\/@([^?/\s]+)/);
    if (!match) continue;
    add({ name, handle: match[1], followers, category: 'beauty', source: 'revu-koc' });
  }
}

const manual = [
  { name: 'Ty Lê', handle: '@tyle1994', followers: 3900000, category: 'beauty', source: 'manual' },
  { name: 'Luna Đào', handle: '@im.lunadao_official', followers: 344400, category: 'beauty', source: 'manual' },
  { name: 'Diệp Lê', handle: '@diep.lez', followers: 709400, category: 'beauty', source: 'manual' },
  { name: 'An Phương', handle: '@anphuongtruong', followers: 195000, category: 'beauty', source: 'manual' },
  { name: 'Hồ Ánh Trinh', handle: '@kikianhtrinh', followers: 517000, category: 'beauty', source: 'manual' },
  { name: 'Kỳ Kỳ', handle: '@unofficiallykyky', followers: 447400, category: 'beauty', source: 'manual' },
  { name: 'Call Me Duy', handle: '@justvuduy16', followers: 661700, category: 'beauty', source: 'manual' },
  { name: 'Trinh Phạm', handle: '@trinhpham2222', followers: 315200, category: 'beauty', source: 'manual' },
  { name: 'Châu Bùi', handle: '@chaubui', followers: 2000000, category: 'fashion', source: 'manual' },
  { name: 'CiiN', handle: '@ciin', followers: 16000000, category: 'fashion', source: 'manual' },
  { name: 'Lê Bống', handle: '@lebong95', followers: 9900000, category: 'fashion', source: 'manual' },
  { name: 'Hà Thị Beauty', handle: '@hathi966', followers: 752000, category: 'beauty', source: 'manual' },
  { name: 'Phạm Ngọc Linh', handle: '@phamngoclinh.official', followers: 1700000, category: 'beauty', source: 'manual' },
  { name: 'YenJii', handle: '@yenjiivu', followers: 908700, category: 'beauty', source: 'manual' },
  { name: 'Đoàn Thanh Ngân', handle: '@ngan_aleybeauty', followers: 436700, category: 'beauty', source: 'manual' },
  { name: 'Quỳnhh review', handle: '@quyngi6996', followers: 317500, category: 'beauty', source: 'manual' },
  { name: 'Trần Thị Thuý Diễm', handle: '@thdiiem', followers: 31000, category: 'beauty', source: 'manual' },
  { name: 'CL Beauty', handle: '@cl.beautyy', followers: 262400, category: 'beauty', source: 'manual' },
  { name: 'Trần Bích Ngọc', handle: '@imbngoc__', followers: 99100, category: 'beauty', source: 'manual' },
  { name: 'Phương Loan', handle: '@hn.phuongloan', followers: 76800, category: 'beauty', source: 'manual' },
  { name: 'Pháp Lê', handle: '@skincarehome2', followers: 414900, category: 'beauty', source: 'manual' },
  { name: 'Làm đẹp cùng Vi', handle: '@lamdepcungvi', followers: 390400, category: 'beauty', source: 'manual' },
  { name: 'Tinnguyenmakeup', handle: '@93tinnguyen', followers: 281500, category: 'beauty', source: 'manual' },
  { name: 'imcravingsushi', handle: '@imcravingsushi', followers: 304700, category: 'beauty', source: 'manual' },
  { name: 'Arin', handle: '@arinyanty_luchi', followers: 269600, category: 'beauty', source: 'manual' },
  { name: 'Scarlett Perfume', handle: '@scarlett.perfume', followers: 159200, category: 'beauty', source: 'manual' },
  { name: 'Mai Trịnh', handle: '@maitrinh0912', followers: 462600, category: 'beauty', source: 'manual' },
  { name: 'Review Skincare', handle: '@review_skincarebysin', followers: 47100, category: 'beauty', source: 'manual' },
  { name: 'Top Gia Hân', handle: '@topgiahn', followers: 1000000, category: 'beauty', source: 'manual' },
  { name: 'Minh Phương Care', handle: '@minhphuongcare', followers: 14800, category: 'beauty', source: 'manual' },
];
for (const row of manual) add(row);

const revuTop = pages.find((page) => page.url.includes('beauty-tiktoker'));
if (revuTop) {
  for (const match of revuTop.text.matchAll(/##\s+(.+?)\s+–\s+@([^\s(]+)\s+\(([\d.]+[KMB]?)\s+followers\)/g)) {
    add({ name: match[1], handle: match[2], followers: match[3], category: 'beauty', source: 'revu-beauty-top10' });
  }
}

for (const row of readJson('data/starngage-top500.json', [])) {
  const topics = `${row.topics} ${row.bio}`;
  let category = '';
  if (/beauty|makeup|skincare|cosmetic/i.test(topics)) category = 'beauty';
  else if (/fashion/i.test(topics)) category = 'fashion';
  if (!category) continue;
  add({
    name: row.name,
    handle: row.handle,
    followers: row.followers,
    category,
    bio: row.bio,
    source: 'starngage-top500',
  });
}

const merged = new Map();
for (const row of rows) {
  const existing = merged.get(row.handle);
  if (!existing) {
    merged.set(row.handle, row);
    continue;
  }
  if (row.followers > existing.followers) {
    existing.followers = row.followers;
    existing.followersRaw = row.followersRaw;
  }
  if (!existing.name || existing.name.length < row.name.length) existing.name = row.name;
  if (!existing.category && row.category) existing.category = row.category;
  if (!existing.bio && row.bio) existing.bio = row.bio;
  for (const source of row.sources) {
    if (!existing.sources.includes(source)) existing.sources.push(source);
  }
}

const excluded = new Set([
  'alinhairstudio',
  'nuty.vn',
  'dep.com.vn',
  'sarasbeautyvn',
  'knbeautyofficial',
  'bangtrinh.hairdo',
  'dvhieuhien',
  'dundun_2010',
  'tunthichdutrend',
  'vomanhhop',
  'badangbeauty',
  'chefrevieww',
  'lykyo6',
  'gao_say_hi',
  'lananhhandmade',
  'hayanthilanthui',
  'n_tt96',
  'trongnhan.98',
  'thich_an_kim_chi',
  'goodgirl.vn',
  'phuongtrancosmetics115',
  'hiniha0xincha0',
  'danhgiayfree2001dz',
  'jaytruong92',
  'xuanbinh_2002',
  'thuy_1607',
  'lucienguyenlove',
  'bigpilotdaddy',
  'mactrungkien',
]);

function formatFollowers(value) {
  if (value >= 1_000_000) {
    const number = (value / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${number}M`;
  }
  if (value >= 1_000) {
    const number = (value / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${number}K`;
  }
  return String(value);
}

function classifyNiche(row) {
  const text = `${row.name} ${row.bio}`.toLowerCase();
  if (/makeup|make up|trang điểm|mascara|cushion|kem nền|phấn mắt|\bson\b/.test(text)) return 'makeup';
  if (/skincare|chăm sóc da|dưỡng da|serum|mụn|da mặt|clinic|bác sĩ|dr\.|\bdr\b/.test(text)) return 'skincare';
  if (/hair|tóc|salon|barber/.test(text)) return 'hair';
  if (/nail|móng/.test(text)) return 'nail';
  if (/perfume|nước hoa/.test(text)) return 'perfume';
  if (/spa/.test(text)) return 'spa';
  if (/beauty|làm đẹp|review/.test(text)) return 'beauty-review';
  if (row.category === 'fashion') return 'fashion/lifestyle';
  return 'beauty';
}

function gradeLiveFit(row, niche) {
  const medical = /bác sĩ|\bdr\b|dr\.|clinic|thẩm mỹ/i.test(row.name);
  if (row.category === 'beauty') {
    if (row.followers >= 100_000 && row.followers <= 5_000_000 && !medical) return 'A';
    return 'B';
  }
  if (row.followers >= 500_000 && row.followers <= 5_000_000) return 'B';
  return 'C';
}

const output = [...merged.values()]
  .filter((row) => !excluded.has(row.handle) && row.followers > 0)
  .map((row) => {
    const niche = classifyNiche(row);
    const tier = tierOf(row.followers);
    const liveFit = gradeLiveFit(row, niche);
    const segment = row.category === 'beauty' ? 'beauty' : 'fashion_lifestyle';
    return { ...row, tier, niche, liveFit, segment };
  })
  .sort((a, b) => {
    if (a.segment !== b.segment) return a.segment === 'beauty' ? -1 : 1;
    if (a.liveFit !== b.liveFit) return a.liveFit.localeCompare(b.liveFit);
    return b.followers - a.followers;
  })
  .map((row, index) => ({ ...row, no: index + 1 }));

const finalRows = output.slice(0, 200);
writeFileSync('data/beauty-200-kol-koc-vn-2026.json', JSON.stringify(finalRows, null, 2));

function csvCell(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

const header = ['no', 'name', 'handle', 'tiktok_url', 'segment', 'niche', 'followers_approx', 'followers_display', 'tier', 'live_fit', 'source', 'notes'];
const lines = [header.join(',')];
for (const row of finalRows) {
  lines.push([
    row.no,
    row.name,
    `@${row.handle}`,
    `https://www.tiktok.com/@${row.handle}`,
    row.segment,
    row.niche,
    row.followers,
    formatFollowers(row.followers),
    row.tier,
    row.liveFit,
    row.sources.join(';'),
    row.bio || `Follower snapshot 11-12/2026; nguồn: ${row.sources.join(', ')}`,
  ].map(csvCell).join(','));
}
writeFileSync('data/beauty-200-kol-koc-vn-2026.csv', '\uFEFF' + lines.join('\n') + '\n', 'utf8');

const byCategory = {};
const bySource = {};
const byTier = {};
const byNiche = {};
const byGrade = {};
for (const row of finalRows) {
  byCategory[row.category] = (byCategory[row.category] || 0) + 1;
  byTier[row.tier] = (byTier[row.tier] || 0) + 1;
  byNiche[row.niche] = (byNiche[row.niche] || 0) + 1;
  byGrade[row.liveFit] = (byGrade[row.liveFit] || 0) + 1;
  for (const source of row.sources) bySource[source] = (bySource[source] || 0) + 1;
}

console.log(JSON.stringify({
  total: finalRows.length,
  byCategory,
  byTier,
  byNiche,
  byGrade,
  bySource,
  first: finalRows.slice(0, 10).map((row) => ({ no: row.no, name: row.name, handle: row.handle, followers: row.followers, niche: row.niche, grade: row.liveFit })),
  last: finalRows.slice(-5).map((row) => ({ no: row.no, name: row.name, handle: row.handle, followers: row.followers, niche: row.niche, grade: row.liveFit })),
}, null, 2));
