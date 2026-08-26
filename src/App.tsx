import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { GraphCanvas } from './components/NodeGraph/GraphCanvas';
import { compileGraphToGLSL } from './utils/shaderCompiler';
import type { CompiledShaders } from './utils/shaderCompiler';
import { createInitialGraph } from './utils/initialGraph';

// The Three.js/post-processing bundle is heavy and purely visual — load it
// asynchronously so the node editor paints immediately on first visit.
const SceneCanvas = lazy(() =>
  import('./components/Viewport3D/SceneConfig').then((m) => ({ default: m.SceneCanvas })),
);

export default function App() {
  // Seed graph is created once and shared by the editor state AND the
  // initial compiled shaders — zero flash-of-default-shader on boot.
  const seed = useMemo(createInitialGraph, []);
  const [shaders, setShaders] = useState<CompiledShaders>(() =>
    compileGraphToGLSL(seed.nodes, seed.edges),
  );

  const handleCompile = useCallback((next: CompiledShaders) => setShaders(next), []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <i />
          SHADER<b>FLOW</b>
        </div>
        <span className="tagline">node → glsl → gpu</span>
        <div className="chip">
          <span className="chip-dot" />
          LIVE
        </div>
        <a
          className="chip chip--link"
          href="https://github.com/bruce12-glitch/shaderflow"
          target="_blank"
          rel="noreferrer"
        >
          REPO ↗
        </a>
      </header>

      <main className="workspace">
        <section className="panel panel--graph">
          <GraphCanvas
            initialNodes={seed.nodes}
            initialEdges={seed.edges}
            onCompile={handleCompile}
          />
        </section>

        <section className="panel panel--viewport">
          <Suspense fallback={<div className="viewport-loading">INITIALISING GPU ···</div>}>
            <SceneCanvas shaders={shaders} />
          </Suspense>
          <div className="hud hud--tl">VIEWPORT · WEBGL2</div>
          <div className="hud hud--tr">ICOSAHEDRON ×64 · BLOOM + CA</div>
          <div className="hud hud--bl">DRAG ORBIT · SCROLL ZOOM</div>
        </section>
      </main>
    </div>
  );
}
