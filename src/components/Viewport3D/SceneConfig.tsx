import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { ModelViewer } from './ModelViewer';
import type { CompiledShaders } from '../../utils/shaderCompiler';

interface SceneCanvasProps {
  shaders: CompiledShaders;
}

/**
 * The cinematic right-hand viewport: orbiting camera, volumetric bloom
 * that makes displaced ridges glow like neon plasma, and a whisper of
 * chromatic aberration + vignette for the creative-agency finish.
 */
export function SceneCanvas({ shaders }: SceneCanvasProps) {
  const caOffset = useMemo(() => new THREE.Vector2(0.0012, 0.0012), []);

  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 5], fov: 45 }} gl={{ antialias: true }}>
      <color attach="background" args={['#0a0a0c']} />
      <fog attach="fog" args={['#0a0a0c', 7, 13]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 4, 5]} intensity={0.6} />

      <ModelViewer vertexCode={shaders.vertexShader} fragmentCode={shaders.fragmentShader} />

      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        enablePan={false}
        minDistance={3}
        maxDistance={9}
      />

      <EffectComposer>
        <Bloom
          luminanceThreshold={0.15}
          luminanceSmoothing={0.85}
          intensity={1.35}
          mipmapBlur
          radius={0.75}
        />
        <ChromaticAberration offset={caOffset} />
        <Vignette eskil={false} offset={0.22} darkness={0.82} />
      </EffectComposer>
    </Canvas>
  );
}
