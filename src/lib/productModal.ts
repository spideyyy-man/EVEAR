import { createStore, useStore } from './store'

export const productModal = createStore<{ slug: string | null }>({ slug: null })

export const openProduct = (slug: string) => productModal.set({ slug })
export const closeProduct = () => productModal.set({ slug: null })

export const useOpenProduct = () => useStore(productModal, (s) => s.slug)
