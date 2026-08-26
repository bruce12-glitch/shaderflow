import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';

interface ModelViewerProps {
  vertexCode: string;
  fragmentCode: string;
}

export function ModelViewer({ vertexCode, fragmentCode }: ModelViewerProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  // Stable uniforms object — survives recompiles so u_time never stutters.
  const customUniforms = useMemo(() => ({ u_time: { value: 0 } }), []);

  // GSAP micro-interaction: elastic pop whenever a fresh shader hits the GPU.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    gsap.fromTo(
      mesh.scale,
      { x: 0.9, y: 0.9, z: 0.9 },
      { x: 1, y: 1, z: 1, duration: 1, ease: 'elastic.out(1, 0.5)' },
    );
  }, [vertexCode, fragmentCode]);

  useFrame((state, delta) => {
    if (materialRef.current) {
      materialRef.current.uniforms.u_time.value = state.clock.getElapsedTime();
    }
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.06;
    }
  });

  return (
    <mesh ref={meshRef} castShadow receiveShadow>
      {/* Heavy subdivision = smooth liquid deformation under vertex displacement */}
      <icosahedronGeometry args={[1.25, 64]} />
      <shaderMaterial
        ref={materialRef}
        key={`${vertexCode}\u0000${fragmentCode}`}
        vertexShader={vertexCode}
        fragmentShader={fragmentCode}
        uniforms={customUniforms}
      />
    </mesh>
  );
}
