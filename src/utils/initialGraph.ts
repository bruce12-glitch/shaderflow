import type { Edge } from '@xyflow/react';
import type { ShaderFlowNode } from '../types/graph';

/**
 * The seed scene the editor boots with:
 *   noise → output.displacement   (liquid vertex ripple)
 *   color → output.color          (violet base, bloom picks up the ridges)
 */
export function createInitialGraph(): { nodes: ShaderFlowNode[]; edges: Edge[] } {
  const nodes: ShaderFlowNode[] = [
    {
      id: 'noise-seed',
      type: 'noise',
      position: { x: -160, y: 40 },
      data: { type: 'noise', label: 'Noise', scale: 2.2, speed: 0.8 },
    },
    {
      id: 'color-seed',
      type: 'color',
      position: { x: -160, y: 260 },
      data: { type: 'color', label: 'Color', value: '#8b5cf6' },
    },
    {
      id: 'output-seed',
      type: 'output',
      position: { x: 300, y: 130 },
      data: { type: 'output', label: 'Output', strength: 0.4 },
    },
  ];

  const edges: Edge[] = [
    {
      id: 'e-noise-displacement',
      source: 'noise-seed',
      target: 'output-seed',
      sourceHandle: 'out',
      targetHandle: 'displacement',
      animated: true,
    },
    {
      id: 'e-color-color',
      source: 'color-seed',
      target: 'output-seed',
      sourceHandle: 'out',
      targetHandle: 'color',
      animated: true,
    },
  ];

  return { nodes, edges };
}
