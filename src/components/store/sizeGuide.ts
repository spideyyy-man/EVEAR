import type { Product } from '../../lib/products'

/**
 * PROVISIONAL numbers, not measured garments: the owner must confirm every one with the
 * pattern maker before launch. Finished garment, in centimetres.
 */
const PROVISIONAL_GARMENT_CM = {
  /** neutral body, scaled below by each product's silhouette */
  tops: {
    XS: { chest: 96, length: 67 },
    S: { chest: 102, length: 69 },
    M: { chest: 108, length: 71 },
    L: { chest: 114, length: 73 },
    XL: { chest: 120, length: 75 },
    XXL: { chest: 126, length: 77 },
  } as Record<string, { chest: number; length: number }>,
  /** shoulder seam to cuff in size M, and what each size adds */
  sleeve: { tee: [22, 1], longsleeve: [62, 1], sweat: [63, 1], overshirt: [64, 1] },
  /** waist, hip, inside leg */
  trousers: {
    XS: [70, 94, 76],
    S: [75, 99, 77],
    M: [80, 104, 78],
    L: [86, 110, 79],
    XL: [92, 116, 80],
    XXL: [98, 122, 80],
  } as Record<string, number[]>,
  shorts: {
    XS: [70, 98, 16],
    S: [75, 103, 17],
    M: [80, 108, 18],
    L: [86, 114, 19],
    XL: [92, 120, 20],
    XXL: [98, 126, 20],
  } as Record<string, number[]>,
  accessory: {
    carry: { Width: 40, Height: 42, 'Handle drop': 30 },
    'loose-end': { Length: 190, Width: 35 },
    'quiet-crown': { 'Around, relaxed': 46, 'Around, stretched': 62, 'Height, folded': 21 },
  } as Record<string, Record<string, number>>,
}

export type SizeGuide = { columns: string[]; rows: { size: string; cm: number[] }[] }

export function sizeGuide(product: Product): SizeGuide {
  const { kind, sizes, silhouette: cut, slug } = product
  const table = PROVISIONAL_GARMENT_CM
  if (kind === 'accessory') {
    const cm = table.accessory[slug] ?? {}
    return { columns: Object.keys(cm), rows: sizes.map((size) => ({ size, cm: Object.values(cm) })) }
  }
  if (kind === 'trousers' || kind === 'shorts') {
    return {
      columns: ['Waist, around', 'Hip, around', 'Inside leg'],
      rows: sizes.map((size) => ({ size, cm: table[kind][size] })),
    }
  }
  const [sleeve, step] = table.sleeve[kind]
  return {
    columns: ['Chest, around', 'Length', 'Sleeve'],
    rows: sizes.map((size, i) => ({
      size,
      cm: [
        table.tops[size].chest * cut.bodyWidth,
        table.tops[size].length * cut.bodyLength,
        (sleeve + step * (i - sizes.indexOf('M'))) * cut.sleeve,
      ].map(Math.round),
    })),
  }
}
