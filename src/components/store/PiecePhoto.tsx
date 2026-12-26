import { useState } from 'react'
import { fabricOf } from '../../lib/fabrics'
import { foldedPhoto, hungPhoto } from '../../lib/photos'
import type { Product } from '../../lib/products'
import { weaveSwatch } from '../../lib/weave'

export type View = 'hung' | 'folded'
type Layer = { id: number; colour: number; view: View; ready: boolean }

/** A cut of the cloth, pinned to the wall, for a piece that has no photograph yet. */
function Swatch({ product, colour }: { product: Product; colour: number }) {
  return (
    <span className="absolute inset-0 grid place-items-center bg-[#E3DCCE]">
      <span className="h-[58%] w-[62%] [filter:drop-shadow(0_10px_14px_rgba(40,30,18,0.3))]">
        <span
          className="pinked block h-full w-full bg-blend-multiply"
          style={{
            backgroundColor: product.colours[colour].hex,
            backgroundImage: `url(${weaveSwatch(fabricOf(product.slug).weave)})`,
            backgroundSize: '120px',
          }}
        />
      </span>
    </span>
  )
}

/**
 * The photograph of a piece, filling its parent. A new colour runs down over the old one
 * once it has loaded, so the garment seems to take the dye and never flashes empty.
 */
export function PiecePhoto({
  product,
  colour,
  view = 'hung',
  eager = false,
}: {
  product: Product
  colour: number
  view?: View
  eager?: boolean
}) {
  const [layers, setLayers] = useState<Layer[]>([{ id: 0, colour, view, ready: true }])
  const top = layers[layers.length - 1]
  if (top.colour !== colour || top.view !== view) {
    const src = view === 'folded' ? foldedPhoto(product.slug, colour) : hungPhoto(product.slug, colour)
    setLayers([...layers, { id: top.id + 1, colour, view, ready: !src }])
  }

  return (
    <span className="absolute inset-0 block overflow-hidden bg-[#E3DCCE]">
      {layers.map((l) => {
        const src =
          l.view === 'folded' ? foldedPhoto(product.slug, l.colour) : hungPhoto(product.slug, l.colour)
        const sameView = l.view === layers[layers.length - 2]?.view
        return (
          <span
            key={l.id}
            className={`absolute inset-0 block bg-[#E3DCCE] ${l.id === 0 ? '' : sameView ? 'dye-in' : 'lay-in'}`}
            style={{ animationPlayState: l.ready ? 'running' : 'paused' }}
            onAnimationEnd={() => setLayers((all) => all.filter((o) => o.id >= l.id))}
          >
            {src ? (
              <img
                src={src}
                alt={l === top ? `${product.name} in ${product.colours[l.colour].name}, ${l.view === 'folded' ? 'folded' : 'hung on a wall'}` : ''}
                loading={eager || l.id > 0 ? 'eager' : 'lazy'}
                decoding="async"
                draggable={false}
                className={`h-full w-full ${l.view === 'folded' ? 'object-contain p-[4%]' : 'object-cover'}`}
                onLoad={(e) => {
                  if (l.ready) return
                  const ready = () =>
                    setLayers((all) => all.map((o) => (o.id === l.id ? { ...o, ready: true } : o)))
                  // loaded is not yet decoded, and a wipe over an undecoded picture shows bare wall
                  e.currentTarget.decode().then(ready, ready)
                }}
              />
            ) : (
              <Swatch product={product} colour={l.colour} />
            )}
          </span>
        )
      })}
    </span>
  )
}
