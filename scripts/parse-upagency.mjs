import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('C:/Users/quochuy/AppData/Local/Temp/opencode/upagency.html', 'utf8');
const cards = html.split('<article').slice(1);
const rows = [];

for (const card of cards) {
  const nameMatch = card.match(/<a class="hover:underline" title="([^"]+)" href="\/koc\/%40([^"]+)"/);
  if (!nameMatch) continue;
  const categoryMatch = card.match(/<span class="font-semibold bg-cream text-burgundy px-2\.5 py-0\.5 rounded-md">([^<]+)<\/span>/);
  const followerMatch = card.match(/Follower<!-- -->: <strong class="text-ink font-bold">([^<]+)<\/strong>/);
  const bioMatch = card.match(/<p class="text-xs text-ink\/80[^"]*">([^<]*)<\/p>/);
  rows.push({
    name: nameMatch[1].trim(),
    handle: '@' + decodeURIComponent(nameMatch[2]),
    category: categoryMatch ? categoryMatch[1].trim() : '',
    followers: followerMatch ? followerMatch[1].trim() : '',
    bio: bioMatch ? bioMatch[1].trim() : '',
    source: 'upagency-koc',
  });
}

const unique = [...new Map(rows.map((r) => [r.handle, r])).values()];
writeFileSync('data/upagency-koc.json', JSON.stringify(unique, null, 2));
const categories = {};
for (const r of unique) categories[r.category] = (categories[r.category] || 0) + 1;
console.log(JSON.stringify({ cards: cards.length, rows: rows.length, unique: unique.length, categories }, null, 2));
console.log(JSON.stringify(unique.slice(0, 3), null, 2));
