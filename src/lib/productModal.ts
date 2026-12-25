import { createStore, useStore } from './store'

type Open = { slug: string | null; colour: number; size: string }

export const productModal = createStore<Open>({ slug: null, colour: 0, size: 'M' })

/** Opens the product, keeping the colour and size the visitor already chose. */
export const openProduct = (slug: string, colour = 0, size = 'M') =>
  productModal.set({ slug, colour, size })
export const closeProduct = () => productModal.set({ slug: null })

export const useOpenProduct = () => useStore(productModal, (s) => s.slug)
