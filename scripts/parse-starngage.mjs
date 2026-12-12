import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const dir = 'C:/Users/quochuy/AppData/Local/Temp/opencode/star-pages';
const rows = [];

for (const file of readdirSync(dir)) {
  const html = readFileSync(`${dir}/${file}`, 'utf8');
  const blocks = html.split('<tr class="border py-2 my-2">').slice(1);
  for (const block of blocks) {
    const nameMatch = block.match(/class="product-name">([^<]+)<\/a>/);
    if (!nameMatch) continue;
    const serials = [...block.matchAll(/<div class="serial">([\s\S]*?)<\/div>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    const followerMatch = block.match(/<h5 class="card-title">Followers<\/h5>\s*<p class="card-text">([^<]+)<\/p>/);
    const topicMatch = block.match(/<h5 class="card-title">Topics<\/h5>([\s\S]*?)<\/div>\s*<\/div>/);
    const topics = topicMatch
      ? topicMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : '';
    rows.push({
      name: nameMatch[1].trim(),
      handle: serials[0] || '',
      bio: serials[1] || '',
      followers: followerMatch ? followerMatch[1].replace(/,/g, '').trim() : '',
      topics,
      rank: rows.length + 1,
    });
  }
}

const unique = [...new Map(rows.map((r) => [r.handle, r])).values()];
writeFileSync('data/starngage-top500.json', JSON.stringify(unique, null, 2));
const beauty = unique.filter((r) => /beauty|makeup|skincare|cosmetic|fashion/i.test(`${r.topics} ${r.bio}`));
console.log(JSON.stringify({ rows: rows.length, unique: unique.length, withTopics: unique.filter((r) => r.topics).length, beauty: beauty.length, sample: beauty.slice(0, 20) }, null, 2));
