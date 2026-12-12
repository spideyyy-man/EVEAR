# EVER — asset request sheet

The 3D story uses the real garment mesh (`src/assets/tee.glb`, CC0 long-sleeve
shirt) and the six catalogue products in `src/lib/products.ts`. No catalogue
data was invented.

Two moments in the story cannot be shown honestly with the current geometry:
the weave standing up as cloth, and cloth folding into a finished garment. They
are currently made with built geometry and a shader grid. If they should read as
real textile, request the assets below from Google Flow.

Do not use a generated video where a garment must be interactive. The showroom
and the product viewer stay 3D meshes.

---

## Asset A — Textile macro (still)

1. Name: `textile-macro-cotton`
2. Scene: 05 — Fabric comes alive (base `#F2EFE8`)
3. Screen position: full frame, centred; text lower-left
4. Aspect ratio: 16:9
5. Resolution: 2560 × 1440
6. Camera angle: perpendicular to the weave, 8–12 cm from the surface
7. Lighting: soft directional key from upper left, one weak fill from the right
8. Background: none; the cloth fills the frame
9. Material: long-staple cotton poplin, warm ivory `#E8E3D9` to `#D5CABB`
10. Motion: none. Use as a texture or a still behind the 3D cloth.
11. Type: transparent not needed; full-frame image
12. Flow prompt: `Extreme macro photograph of undyed long-staple cotton poplin, visible warp and weft, warm ivory tone, soft directional studio light from upper left, gentle fold across the lower third, no text, no logo, no people, photorealistic, 16:9`

## Asset B — Weaving sequence (video)

1. Name: `weave-to-cloth`
2. Scene: 04 — The thread (base `#D5CABB`)
3. Screen position: full frame; weave fills the central 70%
4. Aspect ratio: 16:9
5. Resolution: 2560 × 1440, 24 fps
6. Camera angle: locked, slight 5% push-in only
7. Lighting: warm neutral, soft key upper left, no rim flare
8. Background: warm chalk `#F2EFE8`
9. Material: cotton threads, bronze `#9B8061` single thread, oat `#D5CABB` warp
10. Motion: one thread crosses; parallel threads enter; weft crosses and locks into cloth. No cuts, no particles.
11. Type: video (H.264, no audio); 6–8 s, loopable
12. Flow prompt: `Macro shot of a single bronze thread drawing across a warm chalk surface, then parallel oat threads descending and crossing into a woven cotton sheet, locked camera, soft studio light, no particles, no text, no hands, continuous motion, photorealistic, 8 seconds, 16:9`

## Asset C — Shirt construction (video, optional)

1. Name: `cloth-to-shirt`
2. Scene: 06 — The shirt takes shape (base `#E8E3D9`)
3. Screen position: full frame; garment occupies 48–55% of viewport height
4. Aspect ratio: 16:9
5. Resolution: 2560 × 1440, 24 fps
6. Camera angle: front, locked; no orbit
7. Lighting: soft key from above-left, fill right, natural shadow below
8. Background: plain porcelain `#E8E3D9`, no props
9. Material: same cotton poplin, undyed
10. Motion: cloth rises, sleeves extend, collar and cuffs resolve, hem settles. Continuous, no cuts.
11. Type: video, used only as a pre-render behind the live shirt (never as a replacement for an interactive garment)
12. Flow prompt: `A sheet of undyed cotton cloth rises and folds into a finished long-sleeve shirt on an invisible form, sleeves extend, ribbed collar and cuffs resolve, plain warm porcelain background, soft studio light from upper left, locked camera, no people, no text, no glow, photorealistic, 8 seconds, 16:9`

## Asset D — Editorial product motion (video)

1. Name: `shirt-editorial-loop`
2. Scene: 15 — The memory (base `#D5CABB`), as an optional plate behind the 3D ending
3. Screen position: full frame, garments in the lower two thirds
4. Aspect ratio: 16:9
5. Resolution: 2560 × 1440, 24 fps
6. Camera angle: eye level, slight lateral drift (2%)
7. Lighting: single soft key, natural shadow, no glow
8. Background: sand `#D5CABB` wall, oat floor
9. Material: the six catalogue colourways, accurate hexes from `products.ts`
10. Motion: cloth settles, no spin, no float
11. Type: video, optional; the ending stays 3D
12. Flow prompt: `Six long-sleeve shirts presented in a warm gallery, sand wall and oat floor, soft single key light, cloth settling gently, restrained camera drift, accurate garment colours, no text, no people, no glow, photorealistic, 6 seconds, 16:9`

---

## Rule

A generated clip must match the real garment: long sleeve, ribbed crew neck,
relaxed body, small E mark at the left chest. If the clip does not match, do not
use it. The interactive showroom keeps the `tee.glb` mesh.
