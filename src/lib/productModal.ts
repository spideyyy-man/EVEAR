import { createStore, useStore } from './store'

type Open = {
  slug: string | null
  colour: number
  size: string
  /** the photograph that was clicked; the product page grows from it and returns to it */
  from: HTMLElement | null
}

export const productModal = createStore<Open>({ slug: null, colour: 0, size: 'M', from: null })

/** Opens the product, keeping the colour and size the visitor already chose. */
export const openProduct = (slug: string, colour = 0, size = 'M', from: HTMLElement | null = null) =>
  productModal.set({ slug, colour, size, from })
export const closeProduct = () => productModal.set({ slug: null })

export const useOpenProduct = () => useStore(productModal, (s) => s.slug)
