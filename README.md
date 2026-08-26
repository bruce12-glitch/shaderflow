# SHADERFLOW

**A visual node-to-GLSL shader editor with a live WebGL viewport.**
Design a material by dragging nodes on a graph — ShaderFlow compiles the
graph into raw GLSL in real time and streams it straight to the GPU.

```
[ ReactFlow UI Grid ] ──(node array)──> [ shaderCompiler.ts ]
                                              │
                                       (raw GLSL string)
                                              ▼
[ R3F Viewport Canvas ] <──(recompile)── [ ShaderMaterial ]
```

## Features

- **Visual node pipeline** — Time, Math (`sin`/`cos`/`add`/`multiply`),
  3D Simplex Noise, Color picker, and an Output terminal
  (`displacement` + `color` ports), wired React Flow style.
- **Live GLSL compiler** — every edit walks the graph backwards from the
  Output node, emits typed variable declarations in dependency order,
  coerces `float ↔ vec3` at consumption sites, and survives cycles.
- **Liquid 3D preview** — heavily subdivided icosahedron morphed by vertex
  displacement, lit by a fresnel rim + emissive ridge glow.
- **Cinematic post-processing** — mipmap Bloom, chromatic aberration,
  vignette. Bright ridges glow like neon plasma.
- **GSAP micro-interactions** — elastic mesh pop on recompile, glow pulse
  on every new connection.

## Tech Stack

| Layer        | Tool                                          |
| ------------ | --------------------------------------------- |
| Framework    | Vite · React 19 · TypeScript                  |
| Node graph   | [@xyflow/react](https://reactflow.dev)        |
| 3D engine    | Three.js · @react-three/fiber · drei          |
| Post-FX      | @react-three/postprocessing                   |
| Motion       | GSAP                                          |

## Getting Started

```bash
npm install
npm run dev        # start the editor at http://localhost:5173
npm run build      # typecheck + production bundle
npm run typecheck  # tsc --noEmit
```

> A WebGL2-capable browser is required (Chrome / Edge / Firefox / Safari).

## How To Use

1. The seed scene ships with **Noise → Output.Displacement** and
   **Color → Output.Color** — drag the viewport to orbit it.
2. Add nodes from the toolbar (top-left of the graph).
3. Drag from a node's right-side port to another node's left-side port.
4. Tweak sliders/dropdowns on any card — the shader recompiles instantly.
5. Select a node or edge and press <kbd>Del</kbd> to remove it.

Try this: wire **Time → Math(sin) → Output.Color**. Because a `float`
feeding a `vec3` slot is auto-cast via `vec3(x)`, the blob pulses through
the spectrum driven purely by `u_time`.

## Project Structure

```
src/
├── components/
│   ├── NodeGraph/
│   │   ├── CustomNodes.tsx     # the five shader node cards + ports
│   │   └── GraphCanvas.tsx     # React Flow canvas, add/connect/delete
│   └── Viewport3D/
│       ├── ModelViewer.tsx     # displaced icosahedron + u_time loop
│       └── SceneConfig.tsx     # camera, fog, EffectComposer stack
├── types/
│   └── graph.ts                # NodeType / ShaderNodeData / ShaderFlowNode
├── utils/
│   ├── initialGraph.ts         # seed scene
│   └── shaderCompiler.ts       # THE ENGINE: node graph → GLSL strings
├── App.tsx                     # split-screen shell (60% graph / 40% viewport)
└── main.tsx
```

### Compiler design notes

For each stage (`vertex`, `fragment`) the compiler runs an independent
memoised depth-first traversal from the matching Output port:

- every visited node emits **one** GLSL variable into that stage's prelude;
- results are cached per node, so fan-out wires reuse variables instead of
  recomputing noise per consumer;
- cycles break to each node's constant fallback instead of hanging;
- type mismatches are fixed at the point of use (`vec3(x)` / `(v).x`).

Recompiles cost well under a millisecond — the material remounts on the GPU
instantly via its React `key`.

---

Built as a portfolio piece: creative coding × compiler design × real-time graphics.
