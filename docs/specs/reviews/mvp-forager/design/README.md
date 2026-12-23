# Design: mvp-forager

- `look-*.jpg`: unretouched frames from the look-dev scene (`npm run dev`). `/?view=hero|side|face|game|low`, plus set
  pieces with `&set=berry|bite|empty|seeds|beetle|nest|carry|piece`, `&scent=1`, and `&day=0..1` (0 = start, 1 = dusk).
- `screens.html#<id>` and `screen-<id>.jpg`: every screen and play state. `-zoom200` is a 1600×900 window at 200% zoom.

## World targets

| Element | How the player recognises it |
|---|---|
| Nest | Low mound of dry needles around a dark shaft, with ants coming and going |
| F1 berry | Glossy red lingonberry; bites open pale flesh as units are taken; an empty source is a collapsed skin |
| F2 seeds | Pile of ribbed seeds; one disappears per unit |
| F3 beetle | Blue-black beetle on top of the pale fallen branch |
| Time | Sun lowers and reddens with `day`; `look-dusk.jpg` is one minute before the end |
| Scent vision | World goes grey and dim; scent glows amber, brighter where it is stronger, hidden behind objects in front |

## Play states

| State | World | HUD |
|---|---|---|
| Out of range (`playing`), empty source (`source-empty`) | empty mandibles | no prompt |
| In range (`hint2-berry`) | antennae reach for the food | "E Take food" |
| Biting (`biting`) | head lowers to the food | prompt becomes "Keep holding" with a 1 s bar. Cancelling returns to "E Take food" at once |
| Carrying (`hint3-scent`, `hint4-deliver`) | piece held in the mandibles | never a take prompt |
| Dropped piece (`piece`) | piece on the ground | "E Pick up" |
| Delivered (`delivered`) | piece leaves the mandibles at the entrance | "+1" beside the store for 1.5 s; label "Energy refilling" while in the zone below 100 |

**Hints** show one at a time, top left, in the order `hint1` to `hint4`. A finished hint fades out over 0.3 s, the next one
appears, and after the last the corner stays empty (`playing`). Finished hints are stored and never return.

## Motion

| Effect | Normal | Reduced motion |
|---|---|---|
| Energy at 20 or below | bar fades to 55% and back once a second (`low`) | steady bar with outline (`low-reduced-motion`) |
| Hint and "+1" | 0.3 s fade | appear and disappear at once |
| Camera | slight sway with the gait; focus eases to the subject over 0.25 s | no sway; focus fixed on the ant |

The setting starts from the system's "reduce motion" preference until the player changes it.

## Accessibility

Native buttons, radio groups and sliders with labels; Tab, arrow keys and Enter work; the ring follows real focus. Menus
scroll when the window is short. Worst-case contrast over pure white scenery: text ≥ 8.8:1, bars ≥ 6.3:1 (3.16:1 at the
faintest point of the pulse), control borders 4.67:1.

## Performance (provisional)

Partial scene only: median 14.2 ms in the play view and 16.7 ms at the nest (five full-detail ants) at 2560×1440, so the
lighter ant models of §7 are required; the §8 benchmark decides later. A rare hitch of several hundred ms is still unexplained and is
tracked for the first rendering slice.
