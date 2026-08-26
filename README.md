<div align="center">

# SHADERFLOW

**A visual node-to-GLSL shader editor with a live WebGL viewport.**

Design a material by wiring nodes on a graph — ShaderFlow compiles the graph
into raw GLSL in real time and streams it straight to the GPU.

[![CI](https://github.com/bruce12-glitch/shaderflow/actions/workflows/ci.yml/badge.svg)](https://github.com/bruce12-glitch/shaderflow/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r185-white?logo=threedotjs&logoColor=white)
![GLSL](https://img.shields.io/badge/GLSL-ES%203.0-9B1FBF)
![License](https://img.shields.io/badge/License-MIT-green)

**[Launch Live Demo →](https://bruce12-glitch.github.io/shaderflow/)**

</div>

---

## How It Works

```
[ ReactFlow UI Grid ] ──(node array)──> [ shaderCompiler.ts ]
                                              │
                                       (raw GLSL string)
                                              ▼
[ R3F Viewport Canvas ] <──(recompile)── [ ShaderMaterial ]
```

Every node edit triggers a memoised depth-first walk of the graph, backwards
from the Output node. Each visited node emits **one** GLSL variable into the
stage prelude; expressions are cached per node so fan-out wires reuse results
instead of recomputing noise per consumer. The generated strings remount a
`<shaderMaterial>` via its React `key` — recompiles cost well under a
millisecond and hit the GPU on the very next frame.

## Features

| | |
|---|---|
| **Visual pipeline** | Time · Math (`sin` `cos` `add` `multiply`) · 3D Simplex Noise · Color picker · Output terminal with `displacement` + `color` ports |
| **Live compiler** | Typed code generation with automatic `float ↔ vec3` coercion at consumption sites and cycle guards that degrade to constants |
| **Liquid preview** | Heavily subdivided icosahedron (`detail = 64`) morphed by vertex displacement, fresnel rim light, emissive ridge glow |
| **Cinematic post-FX** | Mipmap Bloom, chromatic aberration, vignette — bright ridges glow like neon plasma |
| **Fast first paint** | The Three.js bundle is lazy-loaded behind a Suspense boundary; the editor is interactive instantly |
| **GSAP motion** | Elastic mesh pop on every recompile, glow pulse on every new connection |

## Quick Start

```bash
git clone https://github.com/bruce12-glitch/shaderflow.git
cd shaderflow
npm install
npm run dev          # http://localhost:5173/shaderflow/
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server with HMR |
| `npm run build` | Typecheck + production bundle |
| `npm test` | Compiler unit suite (`node --test`, zero extra deps) |
| `npm run typecheck` | `tsc --noEmit` |

> Requires a WebGL2-capable browser: Chrome, Edge, Firefox or Safari.

## Usage Guide

1. The seed scene ships wired as **Noise → Output.Displacement** and
   **Color → Output.Color** — drag the viewport to orbit it.
2. Add nodes from the toolbar in the graph's top-left corner.
3. Drag from any node's right-side port onto another node's left-side port.
4. Tweak sliders and dropdowns on any card — the shader recompiles instantly.
5. Select a node or edge and press <kbd>Delete</kbd> to remove it.

**Try this:** wire **Time → Math(sin) → Output.Color**. A `float` feeding a
`vec3` slot is auto-cast through `vec3(x)`, so the blob pulses through the
spectrum driven purely by `u_time`.

## Project Structure

```
src/
├── components/
│   ├── NodeGraph/
│   │   ├── CustomNodes.tsx     # five shader node cards + typed ports
│   │   └── GraphCanvas.tsx     # React Flow canvas, add/connect/delete
│   └── Viewport3D/
│       ├── ModelViewer.tsx     # displaced icosahedron + u_time loop
│       └── SceneConfig.tsx     # camera, fog, EffectComposer stack
├── types/
│   └── graph.ts                # NodeType / ShaderNodeData / ShaderFlowNode
├── utils/
│   ├── initialGraph.ts         # seed scene
│   └── shaderCompiler.ts       # THE ENGINE: node graph -> GLSL strings
├── App.tsx                     # split-screen shell, lazy viewport
└── main.tsx
tests/
└── compiler.test.ts            # compiler contract suite (node:test)
```

## Compiler Design Notes

- **Two independent stages** — vertex and fragment are compiled separately;
  noise sampling uses object-space `position.xyz` in the vertex stage and UV
  space in the fragment stage (where no position attribute exists).
- **Type coercion at the edge** — producers stay natural (`float` math,
  `vec3` colors); consumers cast what they need: `vec3(x)` or `(v).x`.
- **Graceful degradation** — missing links fall back to aesthetic defaults;
  cycles break to each node's constant fallback rather than hanging.
- **Deterministic emission** — declarations land in dependency order, before
  `main()`, deduplicated across branches.

## Roadmap

- [ ] Mix / Fresnel / UV gradient nodes
- [ ] Save & load graph presets (localStorage + shareable URLs)
- [ ] "Export .glsl" button for the generated shaders
- [ ] Screenshot capture of the viewport

## License

[MIT](LICENSE) © Bruce
