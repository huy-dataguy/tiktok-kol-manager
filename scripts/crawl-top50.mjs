#!/usr/bin/env node
/**
 * Import the 50 KOL in data/top50-kol-koc-vn-2026.csv in small, spaced batches.
 *
 *   node scripts/crawl-top50.mjs                 # 5 KOL / 90 minutes
 *   node scripts/crawl-top50.mjs --once          # one batch, then exit
 *   node scripts/crawl-top50.mjs --reset         # ignore saved state
 *
 * This is deliberately polite, not an anti-bot bypass: small batches, long
 * gaps, no retry storm, and it stops when the API reports too many failures.
 * Without residential proxies TikTok can still risk-control a batch; the
 * script records it and leaves the rest for a later run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CSV_PATH = path.join(ROOT, 'data/top50-kol-koc-vn-2026.csv');
const STATE_PATH = path.join(ROOT, 'data/top50-crawl-state.json');
const LOG_PATH = path.join(ROOT, 'logs/crawl-top50.log');
const BASE = process.env.APP_BASE_URL ?? 'http://127.0.0.1:3000/api';
const BATCH_SIZE = Math.max(1, Number(process.env.BATCH_SIZE ?? 5));
const INTERVAL_MINUTES = Math.max(1, Number(process.env.INTERVAL_MINUTES ?? 90));
const MAX_RETRIES = Math.max(0, Number(process.env.MAX_RETRIES ?? 2));
const once = process.argv.includes('--once');
const reset = process.argv.includes('--reset');

function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const index = line.indexOf('=');
    out[line.slice(0, index)] = line.slice(index + 1);
  }
  return out;
}

const fileEnv = readEnv(path.join(ROOT, '.env'));
const EMAIL = process.env.SEED_ADMIN_EMAIL ?? fileEnv.SEED_ADMIN_EMAIL ?? 'admin@local.test';
const PASSWORD =
  process.env.SEED_ADMIN_PASSWORD ?? fileEnv.SEED_ADMIN_PASSWORD ?? 'admin12345';

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, `${line}\n`);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

const NICHE_ALIASES = {
  beauty: 'beauty',
  makeup: 'beauty',
  skincare: 'beauty',
  'beauty & personal care': 'beauty',
  fashion: 'fashion',
  'fashion/lifestyle': 'fashion',
  food: 'food',
  family: 'family',
  'family/comedy': 'family',
  lifestyle: 'lifestyle',
  'couple/lifestyle': 'lifestyle',
  entertainment: 'entertainment',
  'celebrity/entertainment': 'entertainment',
  education: 'education',
  sports: 'sports',
  fitness: 'fitness',
  'health/fitness': 'fitness',
  travel: 'travel',
  'travel/food': 'travel',
  tech: 'tech',
  'tech review': 'tech',
  gaming: 'gaming',
  comedy: 'comedy',
  'comedy/entertainment': 'comedy',
  dance: 'dance',
  'dance/beauty': 'dance',
  'household/comedy': 'other',
  'tiktok live': 'live',
};

function normalizeNiche(raw) {
  const value = String(raw ?? '').trim().toLowerCase();
  if (NICHE_ALIASES[value]) return NICHE_ALIASES[value];
  const first = value.split('/')[0].trim();
  return NICHE_ALIASES[first] ?? 'other';
}

const raw = parseCsv(fs.readFileSync(CSV_PATH, 'utf8'));
const header = raw[0].map((cell) => cell.replace(/^\uFEFF/, '').trim().toLowerCase());
const index = (names) => {
  for (const name of names) {
    const found = header.indexOf(name);
    if (found !== -1) return found;
  }
  return -1;
};
const handleIdx = index(['handle', 'username', 'unique_id']);
const nicheIdx = index(['niche', 'category']);
const tierIdx = index(['tier']);
const nameIdx = index(['name', 'nickname']);
const notesIdx = index(['why_notable', 'notes']);

const rows = raw
  .slice(1)
  .map((cells) => {
    const cell = (idx) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');
    const handle = cell(handleIdx);
    const tier = cell(tierIdx).toLowerCase();
    return {
      handle: handle.startsWith('@') ? handle : `@${handle}`,
      niche: normalizeNiche(cell(nicheIdx)),
      tier: ['nano', 'micro', 'mid', 'macro', 'mega'].includes(tier) ? tier : '',
      notes: cell(notesIdx) || cell(nameIdx) || 'top50 crawl',
    };
  })
  .filter((row) => row.handle.length > 1);

function loadState() {
  if (reset || !fs.existsSync(STATE_PATH)) {
    return {
      startedAt: new Date().toISOString(),
      nextOffset: 0,
      retries: 0,
      batches: [],
      done: false,
      nextRunAt: null,
    };
  }
  return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
}

function saveState(state) {
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, STATE_PATH);
}

async function login() {
  const response = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const body = await response.json();
  if (!response.ok || !body?.data?.accessToken) {
    throw new Error(`login failed: HTTP ${response.status} ${body?.error?.message ?? ''}`);
  }
  return body.data.accessToken;
}

async function getSyncStatus(token) {
  const response = await fetch(`${BASE}/sync/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`sync/status HTTP ${response.status}`);
  const body = await response.json();
  return body.data;
}

async function importBatch(batch, token) {
  const csv = [
    'handle,niche,tier,notes',
    ...batch.map((row) => `${row.handle},${row.niche},${row.tier},"${row.notes.replace(/"/g, '""')}"`),
  ].join('\n');

  const response = await fetch(`${BASE}/kols/import`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      csv,
      offset: 0,
      batchSize: batch.length,
      autoWatch: true,
      backfillPages: 0,
      tags: ['top50', 'crawl-day1'],
    }),
  });
  const body = await response.json();
  if (!response.ok || body?.error) {
    throw new Error(`import failed: HTTP ${response.status} ${body?.error?.message ?? ''}`);
  }
  return body.data;
}

async function main() {
  if (rows.length !== 50) log(`WARN expected 50 rows, got ${rows.length}`);
  const state = loadState();
  log(
    `START ${rows.length} handles · batch=${BATCH_SIZE} · interval=${INTERVAL_MINUTES}m · ` +
      `nextOffset=${state.nextOffset} · done=${state.done}`,
  );

  while (!state.done && state.nextOffset < rows.length) {
    if (!once && state.nextRunAt) {
      const waitMs = new Date(state.nextRunAt).getTime() - Date.now();
      if (waitMs > 0) {
        log(`WAIT ${Math.round(waitMs / 60000)}m until ${state.nextRunAt}`);
        saveState(state);
        await sleep(waitMs);
      }
    }

    const batch = rows.slice(state.nextOffset, state.nextOffset + BATCH_SIZE);
    const batchNo = Math.floor(state.nextOffset / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(rows.length / BATCH_SIZE);

    try {
      const token = await login();
      const before = await getSyncStatus(token);
      const result = await importBatch(batch, token);
      const entry = {
        batch: batchNo,
        offset: state.nextOffset,
        at: new Date().toISOString(),
        handles: batch.map((row) => row.handle),
        imported: result.imported,
        skipped: result.skipped,
        failed: result.failed,
        results: result.results,
      };
      state.batches.push(entry);
      state.retries = 0;
      log(
        `BATCH ${batchNo}/${totalBatches} offset=${state.nextOffset} ` +
          `imported=${result.imported} skipped=${result.skipped} failed=${result.failed}`,
      );
      for (const row of result.results ?? []) {
        if (row.status !== 'imported') {
          log(`  ${row.status} ${row.input}${row.error ? ` · ${row.error}` : ''}`);
        }
      }

      // Give the worker a moment to claim the new watchlist rows, then read
      // the failing count. A jump means TikTok answered with risk control;
      // do not keep feeding it more KOLs.
      await sleep(120_000);
      try {
        const after = await getSyncStatus(token);
        const beforeFailing = before?.watchlist?.failing ?? 0;
        const afterFailing = after?.watchlist?.failing ?? 0;
        const delta = afterFailing - beforeFailing;
        entry.watchlistFailingDelta = delta;
        log(`WATCHLIST failing ${beforeFailing} -> ${afterFailing} (delta ${delta})`);
        if (delta >= 2) {
          state.nextOffset += batch.length;
          state.retries = 0;
          state.nextRunAt = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
          state.riskPauses = [
            ...(state.riskPauses ?? []),
            { at: new Date().toISOString(), batch: batchNo, delta },
          ];
          log(`RISK CONTROL: pause 6h after batch ${batchNo}`);
          saveState(state);
          if (once) return;
          continue;
        }
      } catch (error) {
        log(`WARN status check failed: ${error instanceof Error ? error.message : String(error)}`);
      }

      if (result.failed >= 3) {
        state.retries += 1;
        if (state.retries > MAX_RETRIES) {
          log(`GIVE UP batch ${batchNo} after ${state.retries - 1} retries; moving on`);
          state.nextOffset += batch.length;
          state.retries = 0;
        } else {
          log(`PAUSE 3h: batch ${batchNo} had ${result.failed} failures; retry ${state.retries}/${MAX_RETRIES}`);
          saveState(state);
          await sleep(3 * 60 * 60 * 1000);
          continue;
        }
      } else {
        state.nextOffset += batch.length;
        state.retries = 0;
      }
    } catch (error) {
      state.retries += 1;
      log(`ERROR batch ${batchNo}: ${error instanceof Error ? error.message : String(error)}`);
      if (state.retries > MAX_RETRIES) {
        log(`GIVE UP batch ${batchNo}; moving on`);
        state.nextOffset += batch.length;
        state.retries = 0;
      } else {
        log(`RETRY batch ${batchNo} in 15m (${state.retries}/${MAX_RETRIES})`);
        saveState(state);
        await sleep(15 * 60 * 1000);
        continue;
      }
    }

    state.done = state.nextOffset >= rows.length;
    if (state.done) {
      state.finishedAt = new Date().toISOString();
      state.nextRunAt = null;
    } else {
      state.nextRunAt = new Date(Date.now() + INTERVAL_MINUTES * 60_000).toISOString();
    }
    saveState(state);

    if (once) {
      log('ONCE done');
      return;
    }
    if (!state.done) {
      log(`SLEEP ${INTERVAL_MINUTES}m until next batch`);
      await sleep(INTERVAL_MINUTES * 60 * 1000);
    }
  }

  const total = state.batches.reduce(
    (acc, batch) => ({
      imported: acc.imported + batch.imported,
      skipped: acc.skipped + batch.skipped,
      failed: acc.failed + batch.failed,
    }),
    { imported: 0, skipped: 0, failed: 0 },
  );
  log(
    `DONE imported=${total.imported} skipped=${total.skipped} failed=${total.failed} ` +
      `batches=${state.batches.length}`,
  );
}

main().catch((error) => {
  log(`FATAL ${error instanceof Error ? error.stack : String(error)}`);
  process.exitCode = 1;
});
