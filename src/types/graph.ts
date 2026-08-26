import type { Node } from '@xyflow/react';

export type NodeType = 'time' | 'math' | 'noise' | 'color' | 'output';
export type MathOperation = 'sin' | 'cos' | 'add' | 'multiply';

/**
 * Payload carried by every ShaderFlow node. A type alias (not an interface)
 * so it satisfies React Flow's `Record<string, unknown>` data constraint.
 */
export type ShaderNodeData = {
  label: string;
  type: NodeType;
  /** Hex colour (#rrggbb) — used by the colour node. */
  value?: string;
  /** Selected operation — used by the math node. */
  operation?: MathOperation;
  /** Fallback constant for math input "a" when nothing is wired in. */
  paramA?: number;
  /** Fallback constant for math input "b" when nothing is wired in. */
  paramB?: number;
  /** Noise field scale. */
  scale?: number;
  /** Noise time-drift speed. */
  speed?: number;
  /** Displacement multiplier on the output node. */
  strength?: number;
};

export type ShaderFlowNode = Node<ShaderNodeData, NodeType>;

/** Mutate one node's data — provided to custom nodes via context. */
export type UpdateNodeDataFn = (id: string, patch: Partial<ShaderNodeData>) => void;
