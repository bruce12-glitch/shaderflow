import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, OrbitControls, Sparkles } from '@react-three/drei';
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
 * AdaptiveDpr drops resolution during heavy interaction so orbiting
 * stays at full frame-rate on modest GPUs.
 */
export function SceneCanvas({ shaders }: SceneCanvasProps) {
  const caOffset = useMemo(() => new THREE.Vector2(0.0012, 0.0012), []);

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 6], fov: 42 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#0a0a0c']} />
      <fog attach="fog" args={['#0a0a0c', 7, 13]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 4, 5]} intensity={0.6} />

      <ModelViewer shaders={shaders} />

      {/* Slow-drifting dust motes — depth cue + "alive" ambience */}
      <Sparkles count={90} scale={7} size={1.6} speed={0.25} opacity={0.35} color="#a78bfa" />

      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.65}
        enablePan={false}
        minDistance={3}
        maxDistance={9}
        autoRotate
        autoRotateSpeed={0.35}
      />

      <AdaptiveDpr pixelated />

      <EffectComposer>
        <Bloom
          luminanceThreshold={0.45}
          luminanceSmoothing={0.7}
          intensity={0.7}
          mipmapBlur
          radius={0.6}
        />
        <ChromaticAberration offset={caOffset} />
        <Vignette eskil={false} offset={0.22} darkness={0.82} />
      </EffectComposer>
    </Canvas>
  );
}
