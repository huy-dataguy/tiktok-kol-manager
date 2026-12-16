import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoutePath,
  isNavItemActive,
  parseUrlToRoute,
  PRIMARY_NAV_ITEMS,
} from './navigation';

test('parseUrlToRoute resolves all primary and secondary paths accurately', () => {
  assert.deepEqual(parseUrlToRoute('/'), {
    key: 'overview',
    creatorId: null,
    openNewCampaign: false,
  });
  assert.deepEqual(parseUrlToRoute('/discover/'), {
    key: 'discover',
    creatorId: null,
    openNewCampaign: false,
  });
  assert.deepEqual(parseUrlToRoute('/products'), {
    key: 'products',
    creatorId: null,
    openNewCampaign: false,
  });
  assert.deepEqual(parseUrlToRoute('/brands'), {
    key: 'brands',
    creatorId: null,
    openNewCampaign: false,
  });
  assert.deepEqual(parseUrlToRoute('/campaigns', '?new=1'), {
    key: 'campaigns',
    creatorId: null,
    openNewCampaign: true,
  });
  assert.deepEqual(parseUrlToRoute('/settings'), {
    key: 'settings',
    creatorId: null,
    openNewCampaign: false,
  });
  assert.deepEqual(parseUrlToRoute('/unknown-route'), {
    key: 'overview',
    creatorId: null,
    openNewCampaign: false,
  });
});

test('parseUrlToRoute decodes creator detail routes and highlights discover', () => {
  const parsed = parseUrlToRoute('/creators/cr-1');
  assert.equal(parsed.key, 'discover');
  assert.equal(parsed.creatorId, 'cr-1');

  const discoverItem = PRIMARY_NAV_ITEMS.find((i) => i.key === 'discover')!;
  const overviewItem = PRIMARY_NAV_ITEMS.find((i) => i.key === 'overview')!;
  assert.equal(isNavItemActive(discoverItem, '/creators/cr-1'), true);
  assert.equal(isNavItemActive(overviewItem, '/creators/cr-1'), false);
});

test('buildRoutePath constructs canonical paths and campaign creation query', () => {
  assert.equal(buildRoutePath('overview'), '/');
  assert.equal(buildRoutePath('discover'), '/discover');
  assert.equal(buildRoutePath('discover', { creatorId: 'cr-4' }), '/creators/cr-4');
  assert.equal(buildRoutePath('campaigns'), '/campaigns');
  assert.equal(buildRoutePath('campaigns', { openNewCampaign: true }), '/campaigns?new=1');
  assert.equal(buildRoutePath('data'), '/data');
});

test('isNavItemActive matches exact active route from URL', () => {
  for (const item of PRIMARY_NAV_ITEMS) {
    assert.equal(isNavItemActive(item, item.path), true, `Expected ${item.key} active on ${item.path}`);
    const others = PRIMARY_NAV_ITEMS.filter((o) => o.key !== item.key);
    for (const other of others) {
      assert.equal(isNavItemActive(other, item.path), false);
    }
  }
});
