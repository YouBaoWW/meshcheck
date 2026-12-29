# How MeshCheck inspects a model

## Reader contract

Use the file extension `.stl` or `.obj`, case insensitive. The CLI accepts a single regular file and bounds its read even if the size changes. The browser checks file size before reading into memory. The shared parser enforces the same byte limit.

| Resource | Limit |
| --- | ---: |
| File size | 8,388,608 bytes |
| Triangles, including duplicates and degenerates | 60,000 |
| OBJ records of each position, normal or texture coordinate type | 180,000 each |
| Corners per OBJ polygon | 32 |
| Text lines | 600,000 |
| UTF-16 code units per line, including line ending | 4,096 |
| Characters in a decimal token | 64 |
| Nonzero numeric input magnitudes | 10⁻³⁰ through 10¹² |

Zero is valid. Signed decimals and scientific notation are accepted. NaN, infinity and underflow to zero are rejected. The magnitude limits apply to normals and texture coordinates too. Text must decode as UTF-8. A leading BOM, blank lines, spaces, tabs, LF, CR and CRLF are supported.

### STL

A byte length of exactly `84 + 50 × count`, where count is a little-endian unsigned integer at offset 80, selects binary decoding even if the header begins with `solid`. Each record has a float32 normal, three float32 positions and two ignored attribute bytes. Additional variable-length data and trailing padding are unsupported. Inputs that do not match the size rule must pass the text grammar.

ASCII STL accepts case-insensitive keywords and one record per line. A solid contains facets written as `facet normal nx ny nz`, `outer loop`, three `vertex x y z` records, `endloop` and `endfacet`. Each solid needs an `endsolid` record. Multiple solids are combined and labels are ignored. For both encodings the stored normals are validated as numbers. Triangle vertex order alone determines winding.

### OBJ

- Use three coordinates for `v` and `vn` and one to three for `vt`. Colors and homogeneous position weights are unsupported.
- Faces accept `v`, `v/vt`, `v//vn` or `v/vt/vn` with one syntax per face. All indices must refer to previous records. Positive indices count from 1 and negative indices count backward from the current end. Each stream is validated independently.
- Polygons with four or more corners must be strictly convex, planar and consistently ordered. A triangle fan starts at the first corner. Concave, collinear-sided, self-crossing and warped polygons should be triangulated in the source application.
- The plane comes from the first three corners. For maximum distance L from the first corner, the plane deviation limit is 10⁻⁹ L. Each other point must lie on the interior side of every nonincident directed edge by a projected cross product greater than 10⁻¹² L².
- Comments begin with `#`. The reader ignores `o`, `g`, `s`, `usemtl` and `mtllib`. Material files are never opened. Other records, continuations, standalone points and lines are unsupported. At least one triangle is required.

## Measurements and precision

There is no automatic unit inference. A 25.4-unit edge has the same numeric length whichever unit label you choose. Select the label that matches your design export. Area uses the square of that unit.

The engine uses JavaScript numbers (binary64) after decoding, including the exact widening of binary STL float32 values. Coordinate triples compare exactly after parsing, with signed zeros treated alike. Distinct OBJ vertex indices at identical positions merge, even across groups. Very small gaps can remain open. Conversely, differences below the numeric precision of the input can disappear. There is no distance-based welding or exact-arithmetic predicate.

For each triangle the cross-product magnitude gives twice its area. If that magnitude is at most 10⁻¹² times the square of its longest edge, the triangle is degenerate. This relative threshold also catches extremely thin triangles. Remaining faces are keyed by their three sorted position IDs. The first is retained, irrespective of winding. Later copies are duplicates. Degeneracy takes precedence over duplication.

## Reading schema version 1

The Node entry point accepts a Uint8Array or Buffer, a format extension without a dot, and an optional unit label. It returns the report and indexed preview geometry. Run this from the project root.

```js
const { readFileSync } = require('node:fs');
const { inspect } = require('./src/meshcheck.js');
const { report } = inspect(readFileSync('examples/cube.obj'), 'obj', 'mm');
console.log(report.bounds.size, report.surfaceArea, report.watertight);
```

| Field | Interpretation |
| --- | --- |
| `format`, `unit` | Detected obj, binary-stl or ascii-stl and the chosen unit label |
| `bounds.min`, `bounds.max`, `bounds.size` | Axis-aligned XYZ vectors over all referenced positions, including those on discarded triangles |
| `vertices` | Distinct referenced positions after exact merging, excluding unreferenced OBJ records |
| `triangles`, `analyzedTriangles` | Count after triangulation and count retained after filtering |
| `edges`, `surfaceArea` | Unique undirected edges, including triangulation diagonals, and sum of retained triangle areas |
| `components` | Groups of retained triangles joined by full shared edges, including edges with more than two incident triangles |
| `issues`, `samples` | Full diagnostic counts and up to eight examples per category |
| `watertight` | True when at least one triangle remains and every issue count is zero |

### Investigating a failed check

| Issue key | What to look for in CAD |
| --- | --- |
| `boundaryEdges` | Only one face uses an edge. Trace the hole or unjoined seam. |
| `nonManifoldEdges` | More than two faces use an edge. Check overlapping surfaces and internal walls. |
| `windingConflicts` | Two incident triangles traverse an edge in the same direction. Inspect local face orientation. |
| `splitFanVertices` | Incident faces at one vertex cannot all be reached through edges containing that vertex. Check for shells meeting at a point. |
| `degenerateTriangles` | Inspect coincident corners, collinearity or very thin slivers. |
| `duplicateTriangles` | Two nondegenerate triangles use the same three positions. Inspect copied or reversed faces. |

Samples use XYZ endpoint pairs for edges and XYZ points for split fans. Degenerate samples are triangle numbers. Duplicate samples identify both the later triangle and its original. Numbers start at 1 in file order **after triangulation** and do not refer to source lines. The viewer overlays up to 3,000 examples of each edge or vertex category. For exceptionally expensive views a partial preview warning appears. Counts come from the full analysis.

Reports contain no timestamps, random identifiers or machine paths. The same input and settings produce stable output on the same runtime. JSON preserves the JavaScript number representation. Measurements in HTML and on screen use up to seven significant digits. Last digits of floating-point calculations may vary across runtimes.

## Resource tradeoffs

The parser and two union-find structures keep data in memory. One connects faces by edges. The other connects corners through edges incident to the same position to detect disconnected vertex fans. Maps group positions, faces and edges. Memory grows with mesh size and can reach hundreds of MiB near the cap. The browser runs analysis on the main thread, so large inputs may briefly pause interaction. The viewer uses an orthographic software depth buffer with a pixel budget. Use the CLI on larger classroom models within the input limits.
