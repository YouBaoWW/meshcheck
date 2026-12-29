# Testing and contributions

Use Node.js 20 or newer. All runtime and test modules are included in the repository or Node standard library.

```sh
npm run check
node --test test/analysis.test.js
node --test test/cli.test.js
node --test test/viewer.test.js
```

The first command checks generated data and runs the full suite. The remaining commands isolate each layer. The GitHub Actions workflow runs the full check on Linux with Node 20, 22 and 24, followed by a strict inspection of the sphere.

## Project map

- `src/parse.js` reads bounded UTF-8 text and little-endian binary STL.
- `src/meshcheck.js` indexes exact positions, filters faces and computes topology.
- `src/report.js` formats stable JSON and static HTML. `src/cli.js` handles arguments and files.
- `web/index.html` loads classic scripts from disk. `web/render.js` handles projection and rasterization. `web/viewer.js` connects the controls to the shared engine.
- `tools/examples.js` creates the cube, sphere and two pulley variants, the embedded viewer samples and the cube reports. Run `npm run examples` only when intentionally updating these tracked files. Inspect the changes before committing.

The fixture directory contains small meshes that isolate individual defects. Binary STL cases are generated in memory so record layout, attribute bytes and truncation are easy to audit. CLI tests use temporary paths and verify that existing outputs survive a second invocation.

## Browser release checklist

The automated viewer harness runs the actual scripts with minimal DOM and canvas substitutes. It checks pixels, controls, imports and report data. It does not exercise browser layout, local origin policy, file pickers or download dialogs.

1. Extract the repository into a fresh folder and disconnect from the network. Open `web/index.html` directly. Verify that the pulley appears and shows one component and a watertight result.
2. Rotate with the mouse and keyboard. Toggle wireframe, zoom and reset. At a narrow phone width, verify that results stack below the canvas and controls remain accessible.
3. Select the open pulley and confirm 22 orange boundary edges. Select the sphere and verify 128 triangles. Drop `test/fixtures/pinch.obj` and look for one split vertex fan.
4. Open `examples/cube.obj`, select mm, and save both reports. Compare the JSON data with `examples/cube.json`. Open the saved HTML offline and check its measurements.
5. Drop `test/fixtures/truncated.stl`. Verify that a useful error appears and the last successful inspection remains visible.

## Proposing changes

Include a minimal redistributable reproduction, the expected measurements, and a regression test. Use synthetic data when reporting private model defects. Explain any change to tolerance, topology, report schema or limits. Keep the browser and CLI behavior aligned, retain offline operation and run `npm run check` before submitting.
