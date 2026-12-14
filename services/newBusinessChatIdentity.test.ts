import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBusinessInitials,
  isLegacyPlaceholderName,
  isUuid,
  mergeConversationWithResolvedManufacturer,
  resolveManufacturerDisplayName,
} from './newBusinessChatIdentity';

test('getBusinessInitials derives initials dynamically from registered business names', () => {
  assert.equal(getBusinessInitials('HEMAVATHI STORES'), 'HS');
  assert.equal(getBusinessInitials('Lakshmi Pickles'), 'LP');
  assert.equal(getBusinessInitials('Sri Lakshmi Foods'), 'SL');
  assert.equal(getBusinessInitials('  hemavathi   stores  '), 'HS');
  assert.equal(getBusinessInitials('GreenHarvest FPO'), 'GF');
  assert.equal(getBusinessInitials('Hemavathi'), 'HE');
  assert.equal(getBusinessInitials(''), 'MF');
  assert.equal(getBusinessInitials(null, 'SP'), 'SP');
});

test('resolveManufacturerDisplayName prioritizes live Supabase manufacturer_profiles.company_name over stale cached names', () => {
  const mfgUuid = '2e87d1a4-7b1b-4b64-a90b-91e7aa891234';
  const resolved = resolveManufacturerDisplayName({
    manufacturerUserId: mfgUuid,
    profileCompanyName: 'HEMAVATHI STORES',
    profileFullName: 'HEMAVATHI',
    existingConversationName: 'Lakshmi Pickles',
    requestManufacturerName: 'Lakshmi Pickles',
  });
  assert.equal(resolved, 'HEMAVATHI STORES');
});

test('resolveManufacturerDisplayName uses active authenticated manufacturer profile when matching account ID', () => {
  const mfgUuid = '2e87d1a4-7b1b-4b64-a90b-91e7aa891234';
  const resolved = resolveManufacturerDisplayName({
    manufacturerUserId: mfgUuid,
    activeProfileUserId: mfgUuid,
    activeProfileCompanyName: 'HEMAVATHI STORES',
    existingConversationName: 'Lakshmi Pickles',
  });
  assert.equal(resolved, 'HEMAVATHI STORES');
});

test('resolveManufacturerDisplayName never defaults real manufacturer UUIDs to hardcoded Lakshmi Pickles', () => {
  const mfgUuid = '5b41e9f0-12ab-4c3d-9876-1029384756ab';
  const resolved = resolveManufacturerDisplayName({
    manufacturerUserId: mfgUuid,
    existingConversationName: 'Lakshmi Pickles',
  });
  assert.notEqual(resolved, 'Lakshmi Pickles');
  assert.equal(resolved, 'Manufacturer Partner');
  assert.equal(isLegacyPlaceholderName('Lakshmi Pickles'), true);
});

test('resolveManufacturerDisplayName falls back to customer full_name when company_name is empty', () => {
  const mfgUuid = '5b41e9f0-12ab-4c3d-9876-1029384756ab';
  const resolved = resolveManufacturerDisplayName({
    manufacturerUserId: mfgUuid,
    profileCompanyName: '   ',
    profileFullName: 'HEMAVATHI',
  });
  assert.equal(resolved, 'HEMAVATHI');
});

test('resolveManufacturerDisplayName preserves demo-manufacturer distinctness', () => {
  const resolved = resolveManufacturerDisplayName({
    manufacturerUserId: 'demo-manufacturer',
  });
  assert.equal(resolved, 'Sri Lakshmi Foods');
});

test('mergeConversationWithResolvedManufacturer updates manufacturerName without altering messages or other metadata', () => {
  const original = {
    id: 'conv-req-1-sup-1',
    manufacturerUserId: '2e87d1a4-7b1b-4b64-a90b-91e7aa891234',
    manufacturerName: 'Lakshmi Pickles',
    supplierUserId: 'sup-1',
    supplierName: 'GreenHarvest FPO',
    requestId: 'req-1',
    ingredientName: 'Raw Green Mango',
    requiredQuantity: 1500,
    unit: 'kg',
    deliveryLocation: 'Hyderabad',
    lastMessage: 'We can deliver tomorrow',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  const { conversation, changed } = mergeConversationWithResolvedManufacturer(
    original,
    'HEMAVATHI STORES'
  );

  assert.equal(changed, true);
  assert.equal(conversation.manufacturerName, 'HEMAVATHI STORES');
  assert.equal(conversation.supplierName, 'GreenHarvest FPO');
  assert.equal(conversation.lastMessage, 'We can deliver tomorrow');
  assert.equal(conversation.updatedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(conversation.id, original.id);
});

test('isUuid validates UUID strings accurately', () => {
  assert.equal(isUuid('2e87d1a4-7b1b-4b64-a90b-91e7aa891234'), true);
  assert.equal(isUuid('demo-manufacturer'), false);
  assert.equal(isUuid(null), false);
});
