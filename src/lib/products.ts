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

export const KINDS = {
  longsleeve: 'Long sleeves',
  tee: 'T-shirts',
  sweat: 'Sweats',
  overshirt: 'Shirts',
  trousers: 'Trousers',
  shorts: 'Shorts',
  accessory: 'Accessories',
} as const
export type Kind = keyof typeof KINDS

export type Product = {
  slug: string
  name: string
  kind: Kind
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
const ONE_SIZE = ['One size']
const REGULAR: Silhouette = { bodyWidth: 1, bodyLength: 1, sleeve: 1, drop: 0 }
/** swatch text on a dark or a light cloth */
const dark = '#f3f0e9'
const light = '#101010'

export const PRODUCTS: Product[] = [
  {
    slug: 'the-quiet-one',
    name: 'The Quiet One',
    kind: 'longsleeve',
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
    kind: 'longsleeve',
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
    kind: 'longsleeve',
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
    kind: 'longsleeve',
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
    kind: 'longsleeve',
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
    kind: 'longsleeve',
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
  {
    slug: 'first-light',
    name: 'First Light',
    kind: 'tee',
    symbol: 'E',
    price: 68,
    fabric: 'Combed cotton jersey, 180 gsm',
    weight: '180 gsm',
    fit: 'Easy, straight body',
    silhouette: REGULAR,
    story:
      'The shirt you reach for before you have decided anything. It is softer by the third wash.',
    colours: [
      { name: 'Milk', hex: '#ece7dc', ink: light },
      { name: 'Sage', hex: '#8d9a82', ink: light },
      { name: 'Ink', hex: '#24262b', ink: dark },
    ],
    sizes: SIZES,
    details: ['Short sleeve', 'Ribbed crew neck', 'Taped shoulders', 'Combed cotton'],
  },
  {
    slug: 'plain-word',
    name: 'Plain Word',
    kind: 'tee',
    symbol: 'V',
    price: 84,
    fabric: 'Heavy cotton jersey, 260 gsm',
    weight: '260 gsm',
    fit: 'Boxy, dropped shoulder',
    silhouette: REGULAR,
    story:
      'Heavy enough to hold its own shape. It says one thing and stops.',
    colours: [
      { name: 'Tobacco', hex: '#7a5638', ink: dark },
      { name: 'Chalk', hex: '#e6e2d8', ink: light },
      { name: 'Slate', hex: '#565d64', ink: dark },
    ],
    sizes: SIZES,
    details: ['Short sleeve', 'Heavy jersey', 'Wide neck rib', 'Boxed hem'],
  },
  {
    slug: 'undertone',
    name: 'Undertone',
    kind: 'sweat',
    symbol: 'R',
    price: 138,
    fabric: 'Loopback cotton, 400 gsm',
    weight: '400 gsm',
    fit: 'Relaxed, ribbed hem',
    silhouette: REGULAR,
    story:
      'Loops on the inside, quiet on the outside. The warmth stays between you and the cloth.',
    colours: [
      { name: 'Oat', hex: '#cdbfa6', ink: light },
      { name: 'Forest', hex: '#38473a', ink: dark },
      { name: 'Plum', hex: '#54323f', ink: dark },
    ],
    sizes: SIZES,
    details: ['Loopback inside', 'Ribbed cuffs and hem', 'Raglan ease', 'Garment washed'],
  },
  {
    slug: 'low-voice',
    name: 'Low Voice',
    kind: 'sweat',
    symbol: 'E',
    price: 168,
    fabric: 'Brushed cotton fleece, 440 gsm',
    weight: '440 gsm',
    fit: 'Roomy, double hood',
    silhouette: REGULAR,
    story:
      'A hood with some weight to it. Pull it up and the room gets quieter.',
    colours: [
      { name: 'Ash', hex: '#a8a69f', ink: light },
      { name: 'Night', hex: '#1f2126', ink: dark },
      { name: 'Clay', hex: '#a4674a', ink: dark },
    ],
    sizes: SIZES,
    details: ['Double-layer hood', 'Kangaroo pocket', 'Brushed inside', 'Ribbed cuffs and hem'],
  },
  {
    slug: 'open-letter',
    name: 'Open Letter',
    kind: 'overshirt',
    symbol: 'A',
    price: 198,
    fabric: 'Washed cotton canvas, 320 gsm',
    weight: '320 gsm',
    fit: 'Straight, worn open or closed',
    silhouette: REGULAR,
    story:
      'Something to wear over everything else. The pocket is sized for a folded letter.',
    colours: [
      { name: 'Olive', hex: '#5d5f44', ink: dark },
      { name: 'Ecru', hex: '#ddd2bb', ink: light },
      { name: 'Navy', hex: '#2a3346', ink: dark },
    ],
    sizes: SIZES,
    details: ['Horn-effect buttons', 'Chest pocket', 'Shirt collar', 'Canvas, washed soft'],
  },
  {
    slug: 'margin',
    name: 'Margin',
    kind: 'overshirt',
    symbol: 'R',
    price: 156,
    fabric: 'Oxford cotton, 170 gsm',
    weight: '170 gsm',
    fit: 'Regular, curved hem',
    silhouette: REGULAR,
    story:
      'An oxford with a wide placket, like the margin of a page. The rest is left blank.',
    colours: [
      { name: 'Paper', hex: '#ebe8e0', ink: light },
      { name: 'Sky', hex: '#a9bccb', ink: light },
      { name: 'Rose', hex: '#cfa8a0', ink: light },
    ],
    sizes: SIZES,
    details: ['Button front', 'Curved hem', 'Shirt collar', 'Two-ply oxford'],
  },
  {
    slug: 'long-line',
    name: 'Long Line',
    kind: 'trousers',
    symbol: 'V',
    price: 176,
    fabric: 'Cotton twill, 290 gsm',
    weight: '290 gsm',
    fit: 'Straight leg, high waist',
    silhouette: REGULAR,
    story:
      'One line from the waist to the floor. Nothing interrupts it.',
    colours: [
      { name: 'Stone', hex: '#b7ab95', ink: light },
      { name: 'Bark', hex: '#4a3a2e', ink: dark },
      { name: 'Black', hex: '#212123', ink: dark },
    ],
    sizes: SIZES,
    details: ['High waist', 'Straight leg', 'Pressed crease', 'Side pockets'],
  },
  {
    slug: 'second-draft',
    name: 'Second Draft',
    kind: 'trousers',
    symbol: 'E',
    price: 142,
    fabric: 'Loopback cotton, 380 gsm',
    weight: '380 gsm',
    fit: 'Easy, tapered leg',
    silhouette: REGULAR,
    story:
      'Better than the first version, and not trying to be the last. For the hours at home.',
    colours: [
      { name: 'Ash', hex: '#a8a69f', ink: light },
      { name: 'Forest', hex: '#38473a', ink: dark },
      { name: 'Night', hex: '#1f2126', ink: dark },
    ],
    sizes: SIZES,
    details: ['Drawstring waist', 'Ribbed ankle', 'Side pockets', 'Loopback inside'],
  },
  {
    slug: 'half-measure',
    name: 'Half Measure',
    kind: 'shorts',
    symbol: 'A',
    price: 98,
    fabric: 'Cotton twill, 240 gsm',
    weight: '240 gsm',
    fit: 'Wide leg, above the knee',
    silhouette: REGULAR,
    story:
      'The same cloth as the trousers, stopped earlier. Wide enough for the air to get in.',
    colours: [
      { name: 'Sand', hex: '#cbb893', ink: light },
      { name: 'Olive', hex: '#5d5f44', ink: dark },
      { name: 'Navy', hex: '#2a3346', ink: dark },
    ],
    sizes: SIZES,
    details: ['Drawstring waist', 'Wide leg', 'Side pockets', 'Twin-needle hem'],
  },
  {
    slug: 'carry',
    name: 'Carry',
    kind: 'accessory',
    symbol: 'E',
    price: 58,
    fabric: 'Cotton canvas, 450 gsm',
    weight: '450 gsm',
    fit: '40 by 42 cm, long handles',
    silhouette: REGULAR,
    story:
      'Made from the same canvas we cut patterns on. It stands up by itself when it is new.',
    colours: [
      { name: 'Natural', hex: '#ddd3bf', ink: light },
      { name: 'Black', hex: '#212123', ink: dark },
      { name: 'Rust', hex: '#96492f', ink: dark },
    ],
    sizes: ONE_SIZE,
    details: ['Heavy canvas', 'Long handles', 'Bar-tacked seams', 'Inside pocket'],
  },
  {
    slug: 'loose-end',
    name: 'Loose End',
    kind: 'accessory',
    symbol: 'R',
    price: 86,
    fabric: 'Brushed wool blend, 300 gsm',
    weight: '300 gsm',
    fit: '190 by 35 cm',
    silhouette: REGULAR,
    story:
      'Everything left over at the end of a day, wrapped around once. The fringe is knotted by hand.',
    colours: [
      { name: 'Camel', hex: '#b98d5c', ink: light },
      { name: 'Fog', hex: '#b9bbbb', ink: light },
      { name: 'Bordeaux', hex: '#5a2430', ink: dark },
    ],
    sizes: ONE_SIZE,
    details: ['Brushed finish', 'Knotted fringe', '190 by 35 cm', 'Wool blend'],
  },
  {
    slug: 'quiet-crown',
    name: 'Quiet Crown',
    kind: 'accessory',
    symbol: 'V',
    price: 48,
    fabric: 'Ribbed merino knit',
    weight: 'Fine knit',
    fit: 'Close, one fold',
    silhouette: REGULAR,
    story:
      'A plain knitted cap with one fold. Turn it down on the days you would rather not talk.',
    colours: [
      { name: 'Rust', hex: '#96492f', ink: dark },
      { name: 'Oat', hex: '#cdbfa6', ink: light },
      { name: 'Ink', hex: '#24262b', ink: dark },
    ],
    sizes: ONE_SIZE,
    details: ['Merino rib', 'One deep fold', 'Seamless crown', 'Stretches to fit'],
  },
]

export const productBySlug = (slug: string) => PRODUCTS.find((p) => p.slug === slug) ?? PRODUCTS[0]

export const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
