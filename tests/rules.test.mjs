import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { z } from 'astro/zod';
import { story } from '../src/lib/markdown.mjs';
import { certSchema, sealedSchema, writeupSchema } from '../src/schemas.ts';
import { findInExif, findInPdf, findInText } from '../scripts/check-content.mjs';

const picture = z.string();
const writeup = { title: 'T', summary: 'S', platform: 'Own lab', status: 'own-lab', published: '2026-01-01', draft: false, sanitized: true };
const cert = { credential: 'C', short: 'C', issuer: 'I', kind: 'exam', issued: '2026-01-01', nameOnDocument: 'B', scope: 's', verify: { method: 'none' } };
const ok = (schema, data) => schema(picture).safeParse(data).success;

test('good entries pass', () => {
  assert.ok(ok(writeupSchema, writeup));
  assert.ok(ok(certSchema, cert));
});
test('entries default to draft', () => {
  const { draft, ...rest } = writeup;
  assert.equal(writeupSchema(picture).parse(rest).draft, true);
});
test('unchecked, active or badly labelled entries fail', () => {
  assert.ok(!ok(writeupSchema, { ...writeup, sanitized: false }));
  assert.ok(!ok(writeupSchema, { ...writeup, status: 'active' }));
  assert.ok(!ok(writeupSchema, { ...writeup, sumary: 'typo' }));
  assert.ok(!ok(writeupSchema, { ...writeup, attack: [{ id: 'T99', name: 'x' }] }));
});
test('a sealed case can only hold a platform', () => {
  assert.ok(sealedSchema.safeParse({ id: '0a1b2c3d', platform: 'Hack The Box' }).success);
  assert.ok(!sealedSchema.safeParse({ id: '0a1b2c3d', platform: 'Hack The Box', name: 'A lab' }).success);
  assert.ok(!sealedSchema.safeParse({ id: 'lab-name', platform: 'Hack The Box' }).success);
});
test('headings with a time become events, also past midnight and over days', () => {
  const at = (list) => story(list.map((t, i) => `<h2 id="h${i}">${t}</h2><p>x</p>`).join('')).events.map((e) => [e.clock, e.label, e.gap]);
  assert.deepEqual(at(['10:24:07 One', '10:25:41 Two', 'No time']), [['10:24:07', 'One', '1 min 34 s later'], ['10:25:41', 'Two', undefined]]);
  assert.deepEqual(at(['23:50 One', '0:10 Two', '0:10 Three']), [['23:50', 'One', '20 min later'], ['00:10', 'Two', ''], ['00:10', 'Three', undefined]]);
  assert.deepEqual(at(['2026-03-01 10:00 One', '2026-03-03 11:00 Two']), [['10:00', 'One', '2 d 1 h later'], ['11:00', 'Two', undefined]]);
  assert.deepEqual(at(['10:24 Alone', 'Detection']), []);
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
  assert.equal((await findInPdf(Buffer.from('1 0 obj <</Author (Bilal Yousef)>> endobj'))).length, 0);
});
