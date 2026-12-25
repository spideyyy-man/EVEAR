# EVER

A storefront for a six piece shirt collection. The page opens as a ten scene 3D scroll story (thread, weave, shirt, showroom), opens into a shop you can walk around, continues into a cloth library, and ends in a store with a bag and checkout.

Vite 6, React 19, three.js through React Three Fiber, GSAP, Framer Motion, Lenis, Tailwind 4.

## Run

Needs Node 22.6 or newer.

```
npm install
npm run dev        # http://127.0.0.1:5199
npm run typecheck
npm test
npm run build      # typecheck, then dist/
npm run preview    # serves dist/ without /api or the vercel.json headers
```

`vercel dev` also runs `/api/checkout` locally.

## Environment

Copy `.env.example` to `.env.local`.

| Name | Where | Purpose |
| --- | --- | --- |
| `VITE_SITE_URL` | build | Canonical, sharing tags, sitemap. Falls back to the Vercel production domain. If neither is known, tags use relative URLs and no sitemap is written. |
| `VITE_CHECKOUT_ENABLED` | build | `true` turns on Stripe Checkout in the browser. |
| `STRIPE_SECRET_KEY` | server | Used by `api/checkout.ts`. Keep it secret. |
| `SITE_URL` | server | Return address after payment. |

## Deploy

Import the repository in Vercel and set the variables above. `vercel.json` holds the security headers and cache rules. On another host, copy those headers and provide the `/api/checkout` function yourself.

The content security policy allows only this origin. A new analytics, font or image host must be added to it. Font files are cached for a year, so give a changed font a new file name.

## Structure

```
api/              Stripe Checkout function
public/           fonts, icons, sharing image, manifest
src/App.tsx       page order, lazy loading, when the 3D stage pauses
src/components/   story copy, walk-in shop, cloth library, store, bag, checkout
src/lib/          products, cart, order rules, cloth simulation, scroll state
src/three/        3D stage and its ten scenes; `shop/` is the walk-in shop
tests/            node:test files
vite.config.ts    build, plus product JSON-LD, robots.txt and sitemap.xml
```

Products and prices live in `src/lib/products.ts`.

## The walk-in shop

`src/lib/shop-plan.json` holds the floor plan: walls, displays, standing spots and the fitting step. The camera, the click targets and the route around the furniture all read it. Its light is path traced in Blender: walls and floor carry light maps, and every garment, mannequin and object carries its light per vertex. Moving furniture means tracing it again; see `tools/shop`.

The browser adds reflections (`light.ts`) and the camera: focus, glow, film response and grain (`Lens.tsx`).

The four mannequins come from Blender Studio's Human Base Meshes. The street, armchair, plants, vase, floor, plaster, oak and jersey come from Poly Haven.

## Known limits

- There is no stock, order database or Stripe webhook. Orders are visible only in Stripe.
- The page is rendered in the browser. Crawlers without JavaScript see the metadata, product JSON-LD and the noscript text.
- three.js is the largest download. It loads after the first paint, but the 3D needs WebGL.
- `src/assets/models` and `src/assets/textures` are not used by the app.
