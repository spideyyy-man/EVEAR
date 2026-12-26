# EVER

A storefront for an eighteen piece clothing collection. The page opens as a film that scrolling plays, from a single thread to a shirt on its hanger, and ends in a shop you can walk around and buy from. The cloth library (`#cloth`) and the full store (`#shop`) open as pages of their own from the menu.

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
src/components/   film, walk-in shop, cloth library, store, bag, checkout
src/lib/          products, cart, order rules, cloth simulation, scroll state
src/three/        3D stage and its ten scenes; `shop/` is the walk-in shop
tests/            node:test files
vite.config.ts    build, plus product JSON-LD, robots.txt and sitemap.xml
```

Products and prices live in `src/lib/products.ts`.

## The walk-in shop

`src/lib/shop-plan.json` holds the floor plan: walls, displays, standing spots and the fitting step. The camera, the click targets and the route around the furniture all read it.

The room is a set of path-traced photographs, one all round and one straight ahead from each of 14 standing spots (`src/assets/shop/stops`). `photographs.ts` throws them onto a simplified model of the room, so the view keeps true parallax as you walk. The 18 pieces on show and the figures are live meshes, so they can change colour and sway; the light on them was traced too (`src/assets/shop/fronts`, `people.bin`).

## The film

`src/assets/film` holds the frames for wide and tall screens. `tools/film/join.py` joins the rendered parts and `tools/film/pack.py` packs them; `src/lib/film.ts` reads them coarse to fine, so the first part of the download already plays end to end. The last frame matches the shop's first view.

`tools/render` holds the Blender scripts behind the film, the shop and the photographs, and explains how to run them again.

Product photographs are in `src/assets/photos`: hung (1280 x 1600) and folded (640 x 640, transparent), one per product and colour.

The four mannequins come from Blender Studio's Human Base Meshes. The street, armchair, plants, vase, floor, plaster, oak and jersey come from Poly Haven.

## Known limits

- There is no stock, order database or Stripe webhook. Orders are visible only in Stripe.
- The page is rendered in the browser. Crawlers without JavaScript see the metadata, product JSON-LD and the noscript text.
- three.js is the largest download. It loads after the first paint, but the 3D needs WebGL.
- `src/assets/models` and `src/assets/textures` are not used by the app.
