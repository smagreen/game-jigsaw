import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../images/manifest.json';
import { CATEGORIES, LIBRARY } from '../src/images/library';

const ALLOWED = /^(public domain|cc0|cc by [1-4]\.[05]|nasa \(public domain\))$/i;

describe('picture library', () => {
  it('has every manifest entry, with the same id, title, category and licence', () => {
    expect(LIBRARY.map((p) => p.id)).toEqual(manifest.map((e) => e.id));
    for (const [i, p] of LIBRARY.entries()) {
      const e = manifest[i]!;
      expect([p.title, p.category, p.licence, p.creator]).toEqual([e.title, e.category, e.licence, e.creator]);
    }
  });

  it('has at least ten pictures in each category, and no unknown categories', () => {
    for (const c of CATEGORIES) expect(LIBRARY.filter((p) => p.category === c.id).length).toBeGreaterThanOrEqual(10);
    const known = new Set(CATEGORIES.map((c) => c.id));
    expect(LIBRARY.every((p) => known.has(p.category))).toBe(true);
  });

  it('only uses allowed licences, and every picture has a creator and a source', () => {
    for (const p of LIBRARY) {
      expect(p.licence, p.id).toMatch(ALLOWED);
      expect(p.creator.length, p.id).toBeGreaterThan(1);
      expect(p.sourcePage, p.id).toMatch(/^https:\/\//);
    }
  });

  it('has 3:2 pictures whose files exist', () => {
    for (const p of LIBRARY) {
      expect(p.width / p.height).toBeCloseTo(1.5);
      expect(existsSync('public' + p.src), p.src).toBe(true);
      expect(existsSync('public' + p.thumb), p.thumb).toBe(true);
    }
  });
});
