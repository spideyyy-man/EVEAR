export type WeaveKind = 'poplin' | 'slub' | 'compact' | 'jersey' | 'twill' | 'satin'

/**
 * How one product's cloth looks, moves and sounds.
 * The motion numbers are art-directed from weight and construction, not lab data.
 */
export type Fabric = {
  weave: WeaveKind
  /** weave tiles per metre-ish unit of cloth; higher is finer */
  density: number
  roughness: number
  sheen: number
  sheenColor: string
  /** 0..1 how hard the cloth resists folding */
  bend: number
  /** 0..1 how far it gives when pulled (knits stretch, twill does not) */
  stretch: number
  /** velocity kept per step; heavy cloth settles sooner */
  drag: number
  /** relative pull of gravity, from the cloth weight */
  weight: number
  /** friction sound: band centre in Hz, sharpness, loudness, slub irregularity 0..1 */
  sound: { hz: number; q: number; gain: number; grain: number }
  /** vibration pulse in ms, and the stroke distance in px between pulses */
  haptic: { pulse: number; every: number }
  hand: string
  words: [string, string, string]
}

export const FABRICS: Record<string, Fabric> = {
  'the-quiet-one': {
    weave: 'poplin', density: 5, roughness: 0.86, sheen: 0.35, sheenColor: '#fff6e6',
    bend: 0.42, stretch: 0.12, drag: 0.978, weight: 1,
    sound: { hz: 2300, q: 0.7, gain: 0.5, grain: 0.18 }, haptic: { pulse: 6, every: 26 },
    hand: 'Dry and even under the finger. It holds a soft crease, then lets it go.',
    words: ['Dry', 'Even', 'Calm'],
  },
  'paper-thread': {
    weave: 'slub', density: 4, roughness: 0.94, sheen: 0.12, sheenColor: '#f7f1e2',
    bend: 0.62, stretch: 0.05, drag: 0.972, weight: 0.8,
    sound: { hz: 3400, q: 0.9, gain: 0.72, grain: 0.7 }, haptic: { pulse: 11, every: 17 },
    hand: 'Crisp, with thick and thin threads you can count as you cross them.',
    words: ['Crisp', 'Uneven', 'Cool'],
  },
  'the-negative-space': {
    weave: 'compact', density: 7, roughness: 0.74, sheen: 0.4, sheenColor: '#fff2dc',
    bend: 0.7, stretch: 0.04, drag: 0.97, weight: 1.08,
    sound: { hz: 2900, q: 0.8, gain: 0.46, grain: 0.1 }, haptic: { pulse: 5, every: 30 },
    hand: 'Tight and smooth. It folds in clean lines and stands away from the body.',
    words: ['Smooth', 'Sharp', 'Firm'],
  },
  'second-skin': {
    weave: 'jersey', density: 4.5, roughness: 0.9, sheen: 0.5, sheenColor: '#f2f5f7',
    bend: 0.1, stretch: 0.6, drag: 0.982, weight: 0.88,
    sound: { hz: 1300, q: 0.6, gain: 0.3, grain: 0.08 }, haptic: { pulse: 4, every: 38 },
    hand: 'Soft loops that give when you pull and come straight back.',
    words: ['Soft', 'Elastic', 'Close'],
  },
  'field-study': {
    weave: 'twill', density: 3.6, roughness: 0.92, sheen: 0.18, sheenColor: '#f0e6cf',
    bend: 0.86, stretch: 0.03, drag: 0.955, weight: 1.35,
    sound: { hz: 1700, q: 1.1, gain: 0.8, grain: 0.45 }, haptic: { pulse: 14, every: 20 },
    hand: 'A heavy diagonal rib. It moves slowly and lands with some weight.',
    words: ['Dense', 'Ribbed', 'Heavy'],
  },
  'the-symbol': {
    weave: 'satin', density: 6, roughness: 0.42, sheen: 1, sheenColor: '#ffe3b0',
    bend: 0.05, stretch: 0.14, drag: 0.988, weight: 0.92,
    sound: { hz: 4600, q: 0.5, gain: 0.26, grain: 0.03 }, haptic: { pulse: 3, every: 46 },
    hand: 'Cool, then warm. It runs off the hand and keeps moving after you stop.',
    words: ['Fluid', 'Cool', 'Bright'],
  },
}

/** Later pieces share a cloth with the first six and differ in how they feel. */
const shared = (slug: string, hand: string, words: Fabric['words']) => ({ ...FABRICS[slug], hand, words })
Object.assign(FABRICS, {
  'first-light': shared('second-skin', 'Light, soft loops with a clean face. It moves when you do.', ['Light', 'Soft', 'Plain']),
  'plain-word': shared('second-skin', 'Thick jersey with a dry face. It falls straight and stays there.', ['Thick', 'Dry', 'Steady']),
  'undertone': shared('second-skin', 'Smooth outside, small loops inside. It warms up in a minute.', ['Looped', 'Warm', 'Smooth']),
  'low-voice': shared('second-skin', 'Brushed inside until it feels like a blanket. It is heavy in the hood.', ['Brushed', 'Deep', 'Warm']),
  'open-letter': shared('field-study', 'Canvas washed until it bends. You can still feel the grain.', ['Grainy', 'Washed', 'Firm']),
  'margin': shared('paper-thread', 'A basket weave you can feel with a fingernail. Crisp, then easy.', ['Crisp', 'Textured', 'Light']),
  'long-line': shared('field-study', 'Fine twill with some weight below the knee. It hangs straight.', ['Fine', 'Straight', 'Firm']),
  'second-draft': shared('second-skin', 'Loops inside, a flat face outside. It gives at the knee.', ['Looped', 'Easy', 'Warm']),
  'half-measure': shared('field-study', 'Mid-weight twill, washed once. Cool on the leg.', ['Cool', 'Washed', 'Dry']),
  'carry': shared('paper-thread', 'Stiff canvas that softens at the corners first.', ['Stiff', 'Raw', 'Strong']),
  'loose-end': shared('second-skin', 'Brushed wool with a short nap. Stroke it one way and it lies down.', ['Brushed', 'Warm', 'Napped']),
  'quiet-crown': shared('second-skin', 'Deep ribs that close up again when you let go.', ['Ribbed', 'Elastic', 'Warm']),
})

export const fabricOf = (slug: string): Fabric => FABRICS[slug] ?? FABRICS['the-quiet-one']
