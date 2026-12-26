/** Studio photographs of the pieces, by product and colour. A missing one falls back to a colour swatch. */
const hung = import.meta.glob<string>('../assets/photos/hung/*.webp', { eager: true, import: 'default', query: '?url' })
const folded = import.meta.glob<string>('../assets/photos/folded/*.webp', { eager: true, import: 'default', query: '?url' })

/** 4:5, 1280 x 1600, on a plaster wall */
export const hungPhoto = (slug: string, colour: number): string | undefined =>
  hung[`../assets/photos/hung/${slug}-${colour}.webp`]

/** 640 x 640 from straight above, transparent around the piece, with its soft shadow */
export const foldedPhoto = (slug: string, colour: number): string | undefined =>
  folded[`../assets/photos/folded/${slug}-${colour}.webp`]
