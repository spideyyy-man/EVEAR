import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { PRODUCTS } from './src/lib/products'

/** Product JSON-LD, robots.txt and sitemap.xml. Availability is left out: there is no stock source. */
function seo(site: string): Plugin {
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'EVER Collection 01',
    itemListElement: PRODUCTS.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Product',
        name: p.name,
        sku: p.slug,
        description: p.story,
        brand: { '@type': 'Brand', name: 'EVER' },
        material: p.fabric,
        color: p.colours.map((c) => c.name),
        size: p.sizes,
        offers: {
          '@type': 'Offer',
          price: p.price,
          priceCurrency: 'USD',
          url: `${site}/#shop`,
        },
      },
    })),
  }).replaceAll('<', '\\u003c')

  return {
    name: 'ever-seo',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { type: 'application/ld+json' }, children: jsonLd, injectTo: 'head' },
    ],
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/']
      // A sitemap needs absolute URLs, so there is none until the site URL is known.
      if (site) {
        robots.push('', `Sitemap: ${site}/sitemap.xml`)
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url></urlset>\n`,
        })
      }
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') + '\n' })
    },
  }
}

export default defineConfig(({ mode }) => {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const site = (
    loadEnv(mode, process.cwd()).VITE_SITE_URL || (vercelHost ? `https://${vercelHost}` : '')
  ).replace(/\/+$/, '')
  // Read back by Vite for the %VITE_SITE_URL% placeholders. Empty leaves relative URLs.
  process.env.VITE_SITE_URL = site

  return {
    plugins: [react(), tailwindcss(), seo(site)],
    server: { port: 5199, host: '127.0.0.1' },
    build: { target: 'es2022' },
  }
})
