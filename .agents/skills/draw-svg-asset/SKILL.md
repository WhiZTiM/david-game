---

name: draw-svg-asset
description: Draw or revise a simple SVG asset (animal, prop, vehicle, scenery) in this repo's house style. Use whenever a game needs art that is not in src/assets/svg.
---

# Draw an SVG asset

A 2 year old must name it at a glance. Copy the style of `src/assets/svg/animals/cow.svg`
and `src/assets/svg/props/boots.svg`.

## Style

- `viewBox="0 0 200 200"`, transparent background, filling roughly 170 of the 200 units.
  A vehicle much longer or taller than a car (a bus) keeps the car's scale on a bigger
  canvas, up to 600 × 300, with its wheels on a road 34 units above the bottom edge.
- Flat fills, outline `#3b3346` at width 5, rounded joins and caps. No gradients or filters.
- About 5 to 20 basic shapes. Remove anything that does not help recognition.
- Exaggerate the one telling feature: long ears, trunk, stripes.
- Animals: front-facing head by default, dot eyes with a small white shine (upper right),
  small smile. Draw a full body only if the game needs one.
- Faces should feel alive: a muzzle or cheeks, and features big enough to read across a
  room. Keep the face large inside manes, ears and other surroundings.
- Animals that make a sound get a `mouth-open` group with `opacity="0"`: a dark open mouth,
  tongue and any teeth, drawn to cover the closed mouth. Games show it while the sound
  plays. A frog uses a `throat` pouch instead.
- Give each ear its own `ear-left` / `ear-right` group, so each can turn where it meets
  the head.
- Palette: cream `#f6e3b4`, pink `#f4b6b6`, yellow `#f2c33d`, orange `#d9822b`,
  red `#e0605a`, green `#7dbb6b`, blue `#6fb1dc`, purple `#6b5b7a`, brown `#a9744f`,
  grey `#9aa7b4`, white `#fff`. Use natural colours where colour helps naming.

## Format

- Save as `src/assets/svg/<category>/<name>.svg`, lowercase with hyphens.
- First child is `<title>`: the file name with spaces for hyphens.
- Group movable pieces as `<g data-part="eyes">`, so games can animate them. Repeat a name
  for pieces that move alike (each `wheel`); use `-left`/`-right` for mirrored pairs.
  A piece that only appears in an animation (smoke, a spout) gets `opacity="0"`. Never use `id`, `<style>`, scripts,
  raster images or links, because assets are inlined many times on a page.
- Under 8 KB.

## Check

1. `npx vitest run tests/unit/assets.test.ts`
2. Look at it in `#/gallery` in a browser. Never judge it from the code alone.
3. Ask what else it could be. If a cow could be a dog, strengthen the telling feature.
4. Check it beside its neighbours for matching size and line weight, and at small size.
