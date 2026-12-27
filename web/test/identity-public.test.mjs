import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const canonical = 'https://jurecerkez-code.github.io/zagreb-map/';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const robots = readFileSync(new URL('../robots.txt', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');

test('public metadata points at the Zagreb mirror and explicit language locales', () => {
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`));
  assert.ok(html.includes(`<link rel="icon" href="favicon.svg" type="image/svg+xml">`));
  assert.ok(html.includes('name="theme-color" content="#d9dfe3"'));
  assert.ok(html.includes(`property="og:image" content="${canonical}og.jpg"`));
  assert.ok(html.includes('property="og:locale" content="hr_HR"'));
  assert.ok(html.includes('property="og:locale:alternate" content="en_GB"'));
  assert.ok(html.includes('https://github.com/jurecerkez-code/zagreb-map'));
  assert.ok(robots.includes(`Sitemap: ${canonical}sitemap.xml`));
  assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
  assert.ok(!robots.includes('husforhus.se') && !sitemap.includes('husforhus.se'));
});

test('public wording does not imply that every building has a verified year', () => {
  assert.match(html, /known and unknown years/i);
  assert.doesNotMatch(html, /coloured by the year it was built/i);
  const structured = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(structured.url, canonical);
  assert.equal(structured.image, `${canonical}og.jpg`);
  assert.match(structured.description, /known and unknown years/i);
  assert.deepEqual(structured.inLanguage, ['en', 'hr']);
});

test('the share image is a real bounded JPEG, not a stale named artifact', () => {
  const image = readFileSync(new URL('../og.jpg', import.meta.url));
  let at = 2;                                                    // from marker to marker, to the frame's own size
  assert.equal(image.readUInt16BE(0), 0xffd8);
  while (![0xffc0, 0xffc2].includes(image.readUInt16BE(at))) at += 2 + image.readUInt16BE(at + 2);
  assert.deepEqual([image.readUInt16BE(at + 7), image.readUInt16BE(at + 5)], [1200, 630]);
  assert.ok(statSync(new URL('../og.jpg', import.meta.url)).size <= 300 * 1024);
});
