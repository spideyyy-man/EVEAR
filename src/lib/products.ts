export type Colourway = {
  name: string
  hex: string
  ink: string // swatch text colour
}

/**
 * How the shared cotton mesh is shaped into one particular garment.
 * The numbers are multipliers around the scanned tee, so every product keeps
 * the same folds and seams but gets its own proportion.
 */
export type Silhouette = {
  /** torso width */
  bodyWidth: number
  /** hem to shoulder height */
  bodyLength: number
  /** sleeve length past the shoulder */
  sleeve: number
  /** how far a sleeve falls below the shoulder line */
  drop: number
  /** front to back fullness */
  depth?: number
}

export type Product = {
  slug: string
  name: string
  symbol: string
  price: number
  fabric: string
  weight: string
  fit: string
  silhouette: Silhouette
  story: string
  colours: Colourway[]
  sizes: string[]
  details: string[]
}

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

export const PRODUCTS: Product[] = [
  {
    slug: 'the-quiet-one',
    name: 'The Quiet One',
    symbol: 'E',
    price: 148,
    fabric: 'Long-staple cotton, 240 gsm',
    weight: '240 gsm',
    fit: 'Relaxed, straight body',
    silhouette: { bodyWidth: 1.02, bodyLength: 1.0, sleeve: 1.0, drop: 0 },
    story:
      'The first shirt. Undyed cotton, a single graphite E stitched at the chest. Nothing raises its voice.',
    colours: [
      { name: 'Raw Ivory', hex: '#e9e3d6', ink: '#101010' },
      { name: 'Washed Ink', hex: '#232527', ink: '#f3f0e9' },
      { name: 'Dry Clay', hex: '#b08872', ink: '#101010' },
    ],
    sizes: SIZES,
    details: ['Ribbed crew neck', 'French seams', 'Woven at 240 gsm', 'Graphite chest mark'],
  },
  {
    slug: 'paper-thread',
    name: 'Paper Thread',
    symbol: 'V',
    price: 165,
    fabric: 'Cotton–linen, 195 gsm',
    weight: '195 gsm',
    fit: 'Boxy, dropped shoulder',
    silhouette: { bodyWidth: 1.1, bodyLength: 0.94, sleeve: 1.03, drop: 0.09 },
    story:
      'Cotton and linen woven unevenly on purpose. The thread shows in the surface, like a line of handwriting.',
    colours: [
      { name: 'Chalk', hex: '#eae7df', ink: '#101010' },
      { name: 'Sandstone', hex: '#c9bda6', ink: '#101010' },
      { name: 'Basalt', hex: '#3b3d3e', ink: '#f3f0e9' },
    ],
    sizes: SIZES,
    details: ['Dropped shoulder', 'Slub weave', 'Single-needle hem', 'Soft washed finish'],
  },
  {
    slug: 'the-negative-space',
    name: 'The Negative Space',
    symbol: 'A',
    price: 158,
    fabric: 'Egyptian cotton poplin, 260 gsm',
    weight: '260 gsm',
    fit: 'Sharp, tailored shoulder',
    silhouette: { bodyWidth: 0.95, bodyLength: 1.03, sleeve: 1.0, drop: 0 },
    story:
      'A shirt built around what it leaves out. The collar is offset by eight millimetres. Only the wearer knows.',
    colours: [
      { name: 'Bone', hex: '#e6dfd1', ink: '#101010' },
      { name: 'Graphite', hex: '#2a2b2c', ink: '#f3f0e9' },
      { name: 'Oxide', hex: '#7d5a44', ink: '#f3f0e9' },
    ],
    sizes: SIZES,
    details: ['Offset neckline', 'Poplin finish', 'Bias-cut back yoke', 'Tailored armhole'],
  },
  {
    slug: 'second-skin',
    name: 'Second Skin',
    symbol: 'R',
    price: 132,
    fabric: 'Compact cotton jersey, 210 gsm',
    weight: '210 gsm',
    fit: 'Close, soft shoulder',
    silhouette: { bodyWidth: 0.87, bodyLength: 0.97, sleeve: 0.94, drop: -0.04 },
    story:
      'The lightest shirt in the collection. It moves before you do, then follows the line of the body.',
    colours: [
      { name: 'Mist', hex: '#d8d6cf', ink: '#101010' },
      { name: 'Deep Sea', hex: '#2f3d44', ink: '#f3f0e9' },
      { name: 'Rust Thread', hex: '#9c5138', ink: '#f3f0e9' },
    ],
    sizes: SIZES,
    details: ['Compact jersey', 'Soft shoulder', 'Raw-edge cuff', 'Tonal monogram'],
  },
  {
    slug: 'field-study',
    name: 'Field Study',
    symbol: 'E',
    price: 178,
    fabric: 'Garment-dyed heavy twill, 300 gsm',
    weight: '300 gsm',
    fit: 'Oversized, long hem',
    silhouette: { bodyWidth: 1.16, bodyLength: 1.1, sleeve: 1.09, drop: 0.05 },
    story:
      'Dyed after it was sewn, so every seam takes the colour slightly differently. No two are the same.',
    colours: [
      { name: 'Wet Stone', hex: '#8b8d84', ink: '#101010' },
      { name: 'Charcoal', hex: '#33342f', ink: '#f3f0e9' },
      { name: 'Ochre Dust', hex: '#b08a4c', ink: '#101010' },
    ],
    sizes: SIZES,
    details: ['Garment dyed', 'Long hem', 'Twin-needle hem', 'Reinforced side seam'],
  },
  {
    slug: 'the-symbol',
    name: 'The Symbol',
    symbol: 'V',
    price: 196,
    fabric: 'Mulberry silk blend, 220 gsm',
    weight: '220 gsm',
    fit: 'Fluid, relaxed drape',
    silhouette: { bodyWidth: 1.07, bodyLength: 1.05, sleeve: 1.04, drop: 0.02, depth: 1.06 },
    story:
      'The final shirt. Champagne fibres run through the weave, so the E only shows when the light finds it.',
    colours: [
      { name: 'Night', hex: '#191a1c', ink: '#f3f0e9' },
      { name: 'Champagne', hex: '#c7ad82', ink: '#101010' },
      { name: 'Smoke', hex: '#6f6d68', ink: '#f3f0e9' },
    ],
    sizes: SIZES,
    details: ['Silk blend', 'Luminous weave', 'Hand-finished neckline', 'Numbered edition'],
  },
]

export const productBySlug = (slug: string) => PRODUCTS.find((p) => p.slug === slug) ?? PRODUCTS[0]

export const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
