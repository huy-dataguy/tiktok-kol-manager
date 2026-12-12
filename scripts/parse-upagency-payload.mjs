import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('C:/Users/quochuy/AppData/Local/Temp/opencode/upagency.html', 'utf8');

const chunks = [];
for (const match of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
  try {
    chunks.push(JSON.parse(match[1]));
  } catch {
    // ignore malformed chunk
  }
}
const flight = chunks.join('');

function extractJsonArray(source, marker) {
  const start = source.indexOf(marker);
  if (start < 0) return null;
  const open = source.indexOf('[', start);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return JSON.parse(source.slice(open, i + 1));
    }
  }
  return null;
}

const initial = extractJsonArray(flight, '"initialCreators":') ?? [];

const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
const itemList = [];
for (const block of ldBlocks) {
  try {
    const data = JSON.parse(block[1]);
    const items = data?.mainEntity?.itemListElement;
    if (Array.isArray(items)) itemList.push(...items);
  } catch {
    // ignore malformed block
  }
}

const fromLd = itemList.map((item) => {
  const match = String(item.name || '').match(/^(.*) \(@([^)]+)\)$/);
  return {
    name: match ? match[1].trim() : String(item.name || '').trim(),
    handle: match ? '@' + match[2] : '',
    url: item.url || '',
    source: 'upagency-directory',
  };
}).filter((row) => row.handle);

const detailed = initial.map((row) => ({
  name: row.ten,
  handle: row.handle,
  category: row.nganh,
  followers: row.follower,
  bio: row.noi_dung,
  tiktok_url: row.link,
  source: 'upagency-koc',
}));

writeFileSync('data/upagency-initial.json', JSON.stringify(detailed, null, 2));
writeFileSync('data/upagency-all.json', JSON.stringify(fromLd, null, 2));
console.log(JSON.stringify({
  chunks: chunks.length,
  flightLength: flight.length,
  initial: detailed.length,
  directory: fromLd.length,
  initialCategories: detailed.reduce((acc, row) => {
    acc[row.category] = (acc[row.category] || 0) + 1;
    return acc;
  }, {}),
  first: detailed.slice(0, 2),
  last: fromLd.slice(-2),
}, null, 2));
