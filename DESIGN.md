# Subsume design system: "Packing table"

The page is a packing table. Two cardboard boxes carry the two terms, and the answer is shown physically: the narrower box drops into the broader one, identical boxes are taped together, and unrelated boxes slide to separate ends of the table. A rubber stamp then lands with the verdict.

## Colour

| Token | Hex | Role |
| --- | --- | --- |
| `--kraft` | `#d1a46c` | page ground: corrugated board under warehouse light |
| `--kraft-deep` | `#b9864c` | folds, rules on board |
| `--paper` | `#f7f4ec` | thermal shipping labels: inputs, tables, code, docs |
| `--ink` | `#24170c` | text, borders, primary button |
| `--ink-soft` | `#4a2f15` | secondary text (5.4:1 on kraft, 11:1 on paper) |
| `--stamp-a` | `#9a2414` | postal red, always box A / term A |
| `--stamp-b` | `#1f3d9e` | postal blue, always box B / term B |
| `--tape` | `rgba(222,170,72,.55)` | packing tape on the button; the 3D tape strip |

Strategy: drenched. The surface is the cardboard; content sits on label paper. A is always red and B always blue, in the 3D labels, inputs, verdict text, manifest and slips.

## Type

- Display: Big Shoulders Stencil Display 800, uppercase. Crate stencilling, for headings, stamps, the button and plan names.
- Text: Archivo Variable. Body 17px/1.6; form labels 13px, bold, uppercase.
- Code and figures: JetBrains Mono, only for code and tabular numbers.

## Components

- **Shipping label input:** paper, 2px ink border, a coloured letter tag on the left (A red, B blue), soft drop shadow.
- **Pack it:** ink block, stencil label, a strip of tape across the corner. It lifts on hover and presses on click.
- **Stamp:** double ink border, rotated -7°, multiply blend. It lands with a 260ms "thunk" (scale 1.9 to 1 with blur), once per answer.
- **Packing slips:** demo pairs on small paper slips, alternately tilted ±1°, which straighten on hover.
- **Sheets:** paper panels with a 2px ink border, holding tables (manifest, rates), code (waybill) and the docs.

## Motion

There is one authored moment per answer:

1. The boxes move into their new arrangement (exponential ease-out). A box that goes inside another is lifted and dropped with a bounce.
2. The camera cranes up to look into the open box.
3. The stamp lands.

The idle boxes bob gently, and the table yaws with the pointer. `prefers-reduced-motion` snaps every state and removes the bob, the yaw and the stamp animation. Rendering pauses when the stage is off screen or the tab is hidden.

## 3D

three.js, in `web/components/PackingScene.tsx`. Open-top cartons are built from boxes, with four hinged flaps. Kraft and label textures are drawn on canvas: label text uses the page fonts, and each barcode is derived from its term. Lighting is a hemisphere light plus one shadow-casting sun, on a shadow-only floor, so the boxes sit on the page itself. If WebGL is unavailable, a fallback line appears and the verdict text still works.
