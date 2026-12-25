import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { z } from 'astro/zod';
import { certSchema, reportSchema, writeupSchema } from '../src/schemas.ts';
import { findInExif, findInPdf, findInText } from '../scripts/check-content.mjs';

const icon = z.string();
const writeup = { title: 'T', summary: 'S', published: '2026-01-01', draft: false, sanitized: true, category: 'Forensics', source: { platform: 'Own lab', status: 'own-lab' }, credit: { kind: 'solo' } };
const report = { ...writeup, category: undefined, id: 'R-001', type: 'incident', severity: 'low', severityBasis: 'x', tlp: 'CLEAR' };
delete report.category;
const cert = { credential: 'C', short: 'C', issuer: 'I', kind: 'exam', issued: '2026-01-01', nameOnDocument: 'B', scope: 's', verify: { method: 'none' } };
const ok = (schema, data) => schema(icon).safeParse(data).success;

test('good entries pass', () => {
  assert.ok(ok(writeupSchema, writeup));
  assert.ok(ok(reportSchema, report));
  assert.ok(ok(certSchema, cert));
});
test('entries default to draft', () => {
  const { draft, ...rest } = writeup;
  assert.equal(writeupSchema(icon).parse(rest).draft, true);
});
test('unchecked, active or badly labelled entries fail', () => {
  assert.ok(!ok(writeupSchema, { ...writeup, sanitized: false }));
  assert.ok(!ok(writeupSchema, { ...writeup, source: { platform: 'HTB', status: 'active' } }));
  assert.ok(!ok(writeupSchema, { ...writeup, credit: { kind: 'team' } }));
  assert.ok(!ok(writeupSchema, { ...writeup, sumary: 'typo' }));
  assert.ok(!ok(reportSchema, { ...report, tlp: 'GREEN' }));
  assert.ok(!ok(reportSchema, { ...report, attack: [{ id: 'T99', name: 'x' }] }));
});
test('only Credly badge pages are accepted', () => {
  assert.ok(ok(certSchema, { ...cert, credly: 'https://www.credly.com/badges/dc6ac7f3-6b0b-4a36-8909-f982cbb36c29/public_url' }));
  assert.ok(!ok(certSchema, { ...cert, credly: 'https://credly.example.com/badges/1' }));
});
test('private data is caught', () => {
  for (const bad of ['-----BEGIN RSA ' + 'PRIVATE KEY-----', 'student 2310' + '12345', 'S-1-5-21-' + '1-2-3-1001', 'C:\\Users\\' + 'Someone\\x', 'someone' + '@gmail.com', 'AKIA' + 'ABCDEFGHIJKLMNOP'])
    assert.equal(findInText(bad).length, 1, bad);
  for (const fine of ['belalyousef65@gmail.com', '1154728854955491378', '4552933688BY', 'C:\\Users\\victim\\x', 'user@example.com'])
    assert.deepEqual(findInText(fine), [], fine);
});
test('hidden picture and PDF details are caught', async () => {
  const base = sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).jpeg();
  const exif = async (img) => (await sharp(await img.toBuffer()).metadata()).exif;
  assert.deepEqual(findInExif(await exif(base.clone())), []);
  assert.equal(findInExif(await exif(base.clone().withExif({ IFD0: { Artist: 'Someone' } }))).length, 1);
  assert.equal((await findInPdf(Buffer.from('1 0 obj <</Author (Someone)>> endobj'))).length, 1);
  assert.equal((await findInPdf(Buffer.from('1 0 obj <</Title (Report)>> endobj'))).length, 0);
});
