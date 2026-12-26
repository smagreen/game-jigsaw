import catalogue from './catalogue.json';
import { drawTestPattern, TEST_IMAGE } from './testPattern';

/**
 * The picture library (spec §8): the catalogue is written by
 * scripts/images/build_images.py from images/manifest.json.
 */
export interface Picture {
  id: string;
  title: string;
  category: string;
  width: number;
  height: number;
  src: string; // the 2400 x 1600 puzzle image
  thumb: string; // 480 x 320
  creator: string;
  licence: string;
  licenceUrl: string;
  sourcePage: string;
}

export const CATEGORIES: Array<{ id: string; name: string }> = [
  { id: 'landscapes', name: 'Landscapes' },
  { id: 'nature', name: 'Nature' },
  { id: 'animals', name: 'Animals' },
  { id: 'cityscapes', name: 'Cityscapes' },
  { id: 'art', name: 'Art' },
  { id: 'space', name: 'Space' },
];

export const LIBRARY: Picture[] = catalogue as Picture[];

/** Built-in test picture (drawn in code): only outside production, for tests. */
const TEST: Picture = {
  id: TEST_IMAGE.id, title: TEST_IMAGE.title, category: 'test', width: TEST_IMAGE.width, height: TEST_IMAGE.height,
  src: '', thumb: '', creator: 'drawn in code', licence: 'none needed', licenceUrl: '', sourcePage: '',
};
const withTest = import.meta.env.MODE !== 'production';

export function findPicture(id: string): Picture | undefined {
  if (withTest && id === TEST.id) return TEST;
  return LIBRARY.find((p) => p.id === id);
}

export function testPicture(): Picture {
  return TEST;
}

export function inCategory(category: string): Picture[] {
  return LIBRARY.filter((p) => p.category === category);
}

/** "Creator · Licence": the short credit shown with a picture. */
export function creditLine(p: Picture): string {
  return [p.creator, p.licence].filter(Boolean).join(' · ');
}

/** Load (and decode) a picture's full-size image, ready to cut into pieces. */
export async function loadPicture(p: Picture): Promise<CanvasImageSource> {
  if (p.id === TEST.id) return drawTestPattern();
  const img = new Image();
  img.decoding = 'async';
  img.src = p.src;
  await img.decode();
  return img;
}
