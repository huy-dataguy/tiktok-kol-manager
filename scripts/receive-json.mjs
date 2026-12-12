import http from 'node:http';
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const target = process.argv[2] ?? 'data/raw-beauty.json';
const port = Number(process.argv[3] ?? 3999);
mkdirSync(dirname(target), { recursive: true });

const server = http.createServer((req, res) => {
  if (req.method !== 'POST' || !req.url.startsWith('/save')) {
    res.statusCode = 404;
    res.end('not found');
    return;
  }
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const payload = JSON.parse(body);
    let rows = [];
    if (existsSync(target)) {
      try {
        const current = JSON.parse(readFileSync(target, 'utf8'));
        if (Array.isArray(current)) rows = current;
      } catch {
        rows = [];
      }
    }
    rows.push(payload);
    writeFileSync(target, JSON.stringify(rows, null, 2), 'utf8');
    res.end(`saved ${rows.length} records`);
  });
});

server.listen(port, '127.0.0.1', () => console.log(`receiver ready on ${port}`));
