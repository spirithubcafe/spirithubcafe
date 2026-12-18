import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement, Suspense } from 'react';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { lazyWithPreload } from './lazyWithPreload.ts';

const Section = ({ label }: { label: string }) => createElement('section', null, label);

const inSuspense = (child: ReactElement) =>
  renderToString(createElement(Suspense, { fallback: createElement('i', null, 'fallback') }, child));

test('suspends to the fallback until the module is loaded', () => {
  const Lazy = lazyWithPreload(() => new Promise<typeof Section>(() => {}));

  const html = inSuspense(createElement(Lazy, { label: 'bundles' }));

  assert.match(html, /fallback/);
  assert.doesNotMatch(html, /bundles/);
});

test('renders synchronously once preloaded, so hydration never sees the fallback', async () => {
  const Lazy = lazyWithPreload(async () => Section);

  await Lazy.preload();
  const html = inSuspense(createElement(Lazy, { label: 'bundles' }));

  assert.match(html, /<section>bundles<\/section>/);
  assert.doesNotMatch(html, /fallback/);
});

test('loads the module once however often it is preloaded', async () => {
  let calls = 0;
  const Lazy = lazyWithPreload(async () => {
    calls += 1;
    return Section;
  });

  const [first, second] = await Promise.all([Lazy.preload(), Lazy.preload()]);
  await Lazy.preload();

  assert.equal(calls, 1);
  assert.equal(first, Section);
  assert.equal(second, Section);
});

test('a failed preload can be retried', async () => {
  let calls = 0;
  const Lazy = lazyWithPreload(async () => {
    calls += 1;
    if (calls === 1) throw new Error('chunk failed');
    return Section;
  });

  await assert.rejects(Lazy.preload(), /chunk failed/);
  assert.equal(await Lazy.preload(), Section);
  assert.equal(calls, 2);
});
