# Data from the web version

Everything here is written by `npm run unreal:export` (`tools/unreal-export/`). Never change it by hand.
Run it again after a change of ground, nest, thatch, the model `ant.glb` or the walking rules of the web version, then `npm run unreal:test`.
It needs Chrome and the files of `public/assets/`, which are not in the repository, and takes about 10 seconds. The same web version gives the same files.

**Units:** those of the game: 1 = 1 cm, y up, x right, right-handed. Changing to Unreal's units happens in C++ only.
**Binary files** are little endian: `u32`, `u8` whole numbers, `f32`, `f64` floating point. Each begins with four letters and the version, `u32` 1.

## soft.bin, exact.bin: heights

The soft ground the body walks on (184 × 184, spacing 0.22, about ±20), and the exact one the feet stand on (801 × 801, spacing 0.04, ±16). Both with thatch, without stones and wood.

| | |
|---|---|
| `ANTH`, version | 4 letters, u32 |
| columns, rows | u32 × 2 |
| x0, z0, spacing | f64 × 3: place of the first knot |
| entrance | f64: height of the soil at the entrance, where the nest hangs |
| heights | f32 × columns × rows, x inside, z outside |

Between knots the height is bilinear; beyond the border the border goes on.

## ground.bin: the ground to look at

Without thatch. Six square rings around the entrance, each coarser than the last: 0.04 within ±14.72, then 0.08, 0.16, 0.32, 0.64 and 1.28 out to ±143.36. A patch of triangles closes the seams between rings and the rim of the hole.

| | |
|---|---|
| `ANTG`, version, rings | 4 letters, u32 × 2 |
| the hole | f64 × 7: the slanted tube from a (x, y, z) to b (x, y, z), and its radius |
| **per ring** | |
| cells per side, cells per side of the square left to the finer rings, knots, cells left out | u32 × 4 |
| first, spacing | f64 × 2: x and z of the first knot |
| heights | f32 × knots, row by row; knots strictly inside the finer square are skipped |
| leafiness | u8 × knots, 0 to 255, filled up to a multiple of 4 bytes |
| cells left out | u32 each: row × cells per side + column, in rising order |
| **patch** | |
| corners, triangles | u32 × 2 |
| places | f32 × 3 × corners |
| leafiness | u8 × corners, filled up to a multiple of 4 bytes |
| triangles | u32 × 3 × triangles |

A cell with corners a, b (+z), c (+x), d (both) is drawn as the triangles (a, b, c) and (b, d, c), counter-clockwise from above. Cells of the finer square and cells left out are not drawn. Corners of the patch lie exactly on knots: join them by place, within 0.0001.
A lighter ground for the phone: every second knot of the first ring.

## thatch.bin: plant pieces on the mound

One strand, and where each piece of it lies.

| | |
|---|---|
| `ANTT`, version, pieces, corners, indices | 4 letters, u32 × 4 |
| pieces | f32 × 10 each: place, turn (quaternion x, y, z, w), size (x, y, z). Their order is the number the web version takes for the colour |
| strand | f32: places (3 per corner), normals (3 per corner), uv (2 per corner) |
| triangles | u32 × indices |

## walls.bin: the nest from inside

One piece per room and per half of a tunnel, so that each can be hidden alone. Corners and normals at a cut are equal on both sides.

| | |
|---|---|
| `ANTW`, version, pieces, corners, indices | 4 letters, u32 × 4 |
| entrance | f64, as above |
| pieces | 32 bytes each: name (16 letters, filled with 0), first corner, corners, first index, indices (u32 × 4) |
| places, normals | f32 × 3 × corners, each |
| triangles | u32 × indices, counted from the first corner of the piece, counter-clockwise from inside |

Names: `J1` for a room, `E-J1:E` for the half of the tunnel E–J1 on the side of E.

## rig.json: the ant

`legs`: per leg the hip, the direction of the coxa, the lengths of coxa, femur, tibia, tarsus, and the resting place of the foot. `head` and `gaster`: their joints. `parts`: every node of `ant.glb` with name, parent, place, turn and size.

## walks.json: what the tests compare with

- `points`: x, y, z, distance to the nest, soft height, exact height.
- `walks`: `tour`, `free`, `deep`, 30 steps a second. Per step: right, ahead, run, turn, tilt, change of view; then the body after it: place, up, heading, going (3 each), speed, falling, inside.
- `gait`: the first 20 s of `tour` at 30, 60 and 144 pictures a second. Per kept picture: its number, lifted legs (bit 0 to 5 = FL, FR, ML, MR, HL, HR), then feet, knees and ankles (6 × 3 each).
- `poses`: time, speed, place, up, heading, feet, whether there are eyes, eyes (place, target, up, forward, kept), then the pose: root (place, y, z), head (place, y, z), antennae (left, right: base, elbow, tip), knees.
- `plants`: place and up of the body, where a foot wants to stand, where it stands.

The walks keep to within 13.5 of the entrance, because the web version knows no edge. The body's centre keeps at least 0.07 from the ground after each step and 0.05 on the way there: nearer than that AntCore takes smaller steps than the web version, which sinks into the soil at sharp bends; the recorder refuses such walks. Feet follow the web version but for one thing: over an edge, where its feet hang in the air, they feel back for the face under the body.
