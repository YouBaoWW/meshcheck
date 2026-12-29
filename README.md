# MeshCheck

Measure a triangle mesh and find open seams, overlapping copies of faces and inconsistent winding before you go back to your CAD model. MeshCheck reads STL and a documented subset of OBJ. The viewer and command line run the same JavaScript locally, with no third-party dependencies.

<img src="docs/pulley.png" alt="The example pulley rendered by MeshCheck, showing its bore, groove and triangular surface" width="520">

## Try the offline viewer

Extract the entire repository and open [web/index.html](web/index.html) in a modern browser with JavaScript enabled. Keep the sibling `src` and `web` directories together. No installation or server is required.

1. Start with **pulley.obj**. Its 2,112 triangles form one closed shell.
2. Choose **open-pulley.obj**. A missing section of the hub leaves 22 boundary edges, highlighted in orange. Rotate the model to follow the opening.
3. Use **Open mesh** or drop one file. Change the unit label only if you know the export units. Save a JSON report for analysis or an HTML report to read or print.

Drag or focus the preview and press the arrow keys to rotate. Use the wheel, **+** or **−** to zoom. **Home** resets the view. Wireframe toggles the triangle overlay. Colored problem edges remain visible through the surface.

If your browser blocks scripts from local files, use the CLI below. All analyses run on the device. Reports omit filenames, paths, object names and material metadata, but can contain actual coordinates. Review a report before sharing it.

## Run from the terminal

Use Node.js 20 or newer from the repository root. There is no install step.

```sh
node src/cli.js --help
node src/cli.js --unit mm examples/cube.obj
node src/cli.js examples/open-pulley.obj --format html --output inspection.html
node src/cli.js --strict examples/sphere.stl
```

The cube measures 20 × 20 × 20 in the chosen units. Six quads become 12 triangles with surface area 2,400 square units. Compare the [JSON](examples/cube.json) and [HTML](examples/cube.html) examples.

| Option | Behavior |
| --- | --- |
| `--format json\|html` | JSON by default. HTML includes the results and diagnostic samples in one script-free document. |
| `--unit unitless\|mm\|cm\|m\|in` | Defaults to unitless. Coordinates are never rescaled. |
| `--output PATH` | Creates a **new** file. Otherwise the report goes to standard output. |
| `--strict` | Returns exit code 1 with the report if the watertight check fails. |
| `--` | Ends option parsing for filenames starting with a dash. |

Exit code 0 means inspection completed, subject to strict mode. Code 2 indicates a usage, file or parse error. Errors go to standard error. Without `--strict`, a readable open mesh still exits 0.

## What passes?

**Watertight** means the input contains usable triangles and all six diagnostics are zero. Edges must have two incident triangles traversed in opposite directions, and faces at each vertex must form one connected fan. Degenerate and duplicate triangles fail the check even though they are excluded from the analyzed surface.

This is a topology check. Separate closed shells, an inside-out mesh and self-intersecting surfaces may pass. MeshCheck does not repair files, validate tolerances, check material thickness or certify suitability for manufacturing.

| Example | Input triangles | Edge-connected components | Expected result |
| --- | ---: | ---: | --- |
| [Cube](examples/cube.obj) | 12 | 1 | Watertight |
| [Faceted sphere](examples/sphere.stl) | 128 | 1 | Watertight |
| [Pulley](examples/pulley.obj) | 2,112 | 1 | Watertight |
| [Open pulley](examples/open-pulley.obj) | 2,056 | 1 | 22 boundary edges |
| [Three-face fold](test/fixtures/fold.obj) | 3 | 1 | One non-manifold edge and six boundary edges |
| [Point contact](test/fixtures/pinch.obj) | 8 | 2 | One split vertex fan |

The input limit is 8 MiB and 60,000 triangles after triangulation. Text positions are parsed as double precision. STL binary positions start as single precision. MeshCheck merges only exactly equal parsed positions. See the [format and report guide](docs/inspection.md) for supported records, numeric thresholds and sample conventions.

## Work on the code

```sh
npm run check
```

This verifies the generated examples and runs the tests, including CLI subprocesses and an offline viewer harness. See [testing and contributions](docs/testing.md) for the manual browser checklist and project structure.

## Project status and license

Version 0.1.0 is an initial portfolio project. Jean is the prospective repository owner and maintainer. The implementation, tests, procedural sample meshes and documentation were developed with AI assistance. Independent review and reproducible test cases are welcome.

[MIT License](LICENSE). The package is marked private to prevent accidental npm publication. The source and examples can be used and modified under the license.
