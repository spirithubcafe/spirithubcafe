import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCapsulePackCopy } from './capsulePack.ts';

const collection = { variantSku: 'SH-CAP-COLLECTION-12BX-STD' };

test('12-box collection shows the sellable pack in English without a capsule total', () => {
  assert.deepEqual(getCapsulePackCopy(collection, false), {
    label: '12 boxes',
    subtitle: '(Capsule collection)',
    packFact: '12 boxes',
  });
});

test('12-box collection shows the sellable pack in Arabic', () => {
  assert.deepEqual(getCapsulePackCopy(collection, true), {
    label: '١٢ علبة',
    subtitle: '(تشكيلة كبسولات)',
    packFact: '١٢ علبة',
  });
});

test('single sleeves keep the existing capsule label', () => {
  assert.equal(getCapsulePackCopy({ variantSku: 'SH-CAP-INTENSO' }, false).label, '10 PCS');
  assert.equal(getCapsulePackCopy({ variantSku: 'SH-CAP-INTENSO' }, true).label, '10 كبسولات');
});
