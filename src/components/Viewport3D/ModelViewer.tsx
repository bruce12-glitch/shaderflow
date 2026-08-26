import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';
import type { CompiledShaders, UniformValue } from '../../utils/shaderCompiler';

interface ModelViewerProps {
  shaders: CompiledShaders;
}

const toUniform = (v: UniformValue): THREE.IUniform =>
  Array.isArray(v) ? { value: new THREE.Vector3(v[0], v[1], v[2]) } : { value: v };

export function ModelViewer({ shaders }: ModelViewerProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const spinVelocity = useRef(0.06);

  const { vertexShader, fragmentShader } = shaders;

  /**
   * Uniforms are (re)built only when the GLSL text changes — i.e. when the
   * graph topology changes and the material genuinely remounts. Parameter
   * tweaks (sliders, colour pickers) flow through the tween effect below
   * without touching the GPU program.
   */
  const uniforms = useMemo(() => {
    const u: Record<string, THREE.IUniform> = { u_time: { value: 0 } };
    for (const [name, value] of Object.entries(shaders.uniforms)) {
      u[name] = toUniform(value);
    }
    return u;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vertexShader, fragmentShader]);

  /**
   * Buttery parameter response: tween the live GPU uniforms toward the
   * latest graph values. Dragging a slider glides the geometry instead of
   * snapping it, and colour changes cross-fade.
   */
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    const tweens: gsap.core.Tween[] = [];
    for (const [name, value] of Object.entries(shaders.uniforms)) {
      const target = mat.uniforms[name];
      if (!target) continue;
      if (Array.isArray(value) && target.value instanceof THREE.Vector3) {
        tweens.push(
          gsap.to(target.value, {
            x: value[0],
            y: value[1],
            z: value[2],
            duration: 0.45,
            ease: 'power2.out',
            overwrite: 'auto',
          }),
        );
      } else if (typeof value === 'number' && typeof target.value === 'number') {
        tweens.push(
          gsap.to(target, {
            value,
            duration: 0.45,
            ease: 'power2.out',
            overwrite: 'auto',
          }),
        );
      }
    }
    return () => tweens.forEach((t) => t.kill());
  }, [shaders.uniforms]);

  /**
   * Topology change = fresh GPU program: greet it with an elastic pop and
   * a quick spin flourish that decays back to the idle drift.
   */
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    gsap.fromTo(
      mesh.scale,
      { x: 0.86, y: 0.86, z: 0.86 },
      { x: 1, y: 1, z: 1, duration: 1.1, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' },
    );
    gsap.fromTo(
      spinVelocity,
      { current: 0.85 },
      { current: 0.06, duration: 1.6, ease: 'power3.out', overwrite: 'auto' },
    );
  }, [vertexShader, fragmentShader]);

  useFrame((state, delta) => {
    if (materialRef.current) {
      materialRef.current.uniforms.u_time.value = state.clock.getElapsedTime();
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * spinVelocity.current;
      // Gentle idle bob — keeps the scene alive even with zero displacement.
      meshRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.05;
    }
  });

  return (
    <mesh ref={meshRef}>
      {/* Heavy subdivision = smooth liquid deformation under vertex displacement */}
      <icosahedronGeometry args={[1.25, 64]} />
      <shaderMaterial
        ref={materialRef}
        key={`${vertexShader}\u0000${fragmentShader}`}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
}
