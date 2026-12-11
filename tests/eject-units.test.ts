import { describe, expect, it } from 'vitest';

import { classifyEjected, itemDir, noticeText, planUpdateFile } from '../src/eject.ts';
import { licenseOf, snapshotPath } from '../src/origin.ts';
import type { RegistryIndex } from '../src/types.ts';
import { item } from './helpers.ts';

describe('classifyEjected', () => {
  it('compares the local copy with the origin only', () => {
    expect(classifyEjected('a', 'a')).toBe('up-to-date');
    expect(classifyEjected('b', 'a')).toBe('modified');
    expect(classifyEjected(null, 'a')).toBe('missing');
  });
});

describe('planUpdateFile', () => {
  // Arguments: local, origin, upstream (hashes; null = no local file, undefined = absent on that side).
  it('leaves files upstream did not change', () => {
    expect(planUpdateFile('x', 'o', 'o')).toBe('same');
    expect(planUpdateFile(null, 'o', 'o')).toBe('same');
  });
  it('applies upstream changes to unedited files only', () => {
    expect(planUpdateFile('o', 'o', 'u')).toBe('apply');
    expect(planUpdateFile('x', 'o', 'u')).toBe('conflict');
    expect(planUpdateFile(null, 'o', 'u')).toBe('conflict');
    expect(planUpdateFile('u', 'o', 'u')).toBe('same');
  });
  it('creates files new upstream unless a different local file is in the way', () => {
    expect(planUpdateFile(null, undefined, 'u')).toBe('create');
    expect(planUpdateFile('u', undefined, 'u')).toBe('same');
    expect(planUpdateFile('x', undefined, 'u')).toBe('conflict');
  });
  it('removes files dropped upstream only when unedited', () => {
    expect(planUpdateFile('o', 'o', undefined)).toBe('remove');
    expect(planUpdateFile(null, 'o', undefined)).toBe('same');
    expect(planUpdateFile('x', 'o', undefined)).toBe('conflict');
  });
});

describe('itemDir', () => {
  it('is the folder shared by the files of an item', () => {
    expect(itemDir(['components/button/button.tsx', 'components/button/button.css'])).toBe('components/button');
    expect(itemDir(['primitives/popper/popper.tsx', 'primitives/popper/arrow/arrow.tsx'])).toBe('primitives/popper');
    expect(itemDir(['utils/cx.ts'])).toBe('utils');
  });
});

describe('snapshotPath', () => {
  it('names one file per item and version', () => {
    expect(snapshotPath('button', '0.11.1')).toBe('.nothing/origin/button@0.11.1.json');
    expect(snapshotPath('primitive:slot', '1.0.0')).toBe('.nothing/origin/primitive-slot@1.0.0.json');
  });
});

const index = (extra: Partial<RegistryIndex> = {}): RegistryIndex => ({
  name: '@getnothing/ui',
  version: '1.0.0',
  homepage: 'https://getnothing.github.io/ui/',
  components: [],
  themes: [],
  primitives: [],
  ...extra,
});

describe('licenseOf', () => {
  it('prefers the item, then the index', () => {
    const button = item('button', []);
    button.license = { spdx: 'ISC', text: 'ISC text' };
    expect(licenseOf(index({ license: { spdx: 'MIT', text: 'MIT text' } }), button)).toEqual({
      spdx: 'ISC',
      text: 'ISC text',
    });
    expect(licenseOf(index({ license: { spdx: 'MIT', text: 'MIT text' } }), item('x', []))?.spdx).toBe('MIT');
  });
  it('knows the licence of nothing ui when its registry does not publish one', () => {
    const known = licenseOf(index(), item('button', []));
    expect(known?.spdx).toBe('MIT');
    expect(known?.text).toContain('Permission is hereby granted, free of charge');
  });
  it('returns null for another registry without a licence', () => {
    expect(licenseOf(index({ name: 'acme-ui' }), item('button', []))).toBeNull();
  });
});

describe('noticeText', () => {
  it('records the origin, what stays linked and the licence', () => {
    const text = noticeText({
      id: 'button',
      name: 'Button',
      origin: { package: '@getnothing/ui', version: '1.0.0', homepage: 'https://x' },
      linked: ['primitive:slot'],
      license: { spdx: 'MIT', text: 'MIT License\n\nCopyright (c) A\n' },
    });
    expect(text).toContain('# Button, ejected from @getnothing/ui 1.0.0');
    expect(text).toContain('`nothing diff button`');
    expect(text).toContain('- `primitive:slot`');
    expect(text).toContain('Copyright (c) A');
  });
  it('says when the licence is unknown', () => {
    const text = noticeText({
      id: 'card',
      name: 'Card',
      origin: { package: 'acme-ui', version: '2.0.0', homepage: 'https://acme' },
      linked: [],
      license: null,
    });
    expect(text).toContain('did not publish a licence');
    expect(text).toContain('https://acme');
    expect(text).toContain('None: it has no registry dependency.');
  });
});
