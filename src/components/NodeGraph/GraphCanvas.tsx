import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import type { Connection, Edge, NodeTypes } from '@xyflow/react';
import gsap from 'gsap';
import { ACCENTS, NodeUpdateProvider, nodeTypes } from './CustomNodes';
import { compileGraphToGLSL } from '../../utils/shaderCompiler';
import type { CompiledShaders } from '../../utils/shaderCompiler';
import type { NodeType, ShaderFlowNode, ShaderNodeData } from '../../types/graph';

interface GraphCanvasProps {
  initialNodes: ShaderFlowNode[];
  initialEdges: Edge[];
  onCompile: (result: CompiledShaders) => void;
}

let uid = 0;
const nextId = (prefix: string) =>
  `${prefix}-${++uid}-${Math.random().toString(36).slice(2, 6)}`;

const NEW_NODE_DATA: Record<NodeType, ShaderNodeData> = {
  time: { type: 'time', label: 'Time' },
  math: { type: 'math', label: 'Math', operation: 'sin', paramA: 1, paramB: 2 },
  noise: { type: 'noise', label: 'Noise', scale: 2, speed: 1 },
  color: { type: 'color', label: 'Color', value: '#22d3ee' },
  output: { type: 'output', label: 'Output', strength: 0.35 },
};

export function GraphCanvas({ initialNodes, initialEdges, onCompile }: GraphCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<ShaderFlowNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges);
  const wrapper = useRef<HTMLDivElement>(null);

  /**
   * Graph state → compiler → viewport, but only when it MATTERS.
   * The signature ignores node x/y, so dragging cards around the canvas
   * never re-compiles or re-renders the 3D scene — a huge smoothness win.
   */
  const graphSignature = useMemo(
    () =>
      JSON.stringify([
        nodes.map((n) => [n.id, n.data]),
        edges.map((e) => [e.source, e.sourceHandle, e.target, e.targetHandle]),
      ]),
    [nodes, edges],
  );

  useEffect(() => {
    onCompile(compileGraphToGLSL(nodes, edges));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphSignature, onCompile]);

  const updateNodeData = useCallback(
    (id: string, patch: Partial<ShaderNodeData>) => {
      setNodes((nds) =>
        nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      );
    },
    [setNodes],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) => addEdge({ ...connection, id: nextId('edge'), animated: true }, eds));
      if (wrapper.current) {
        gsap.fromTo(
          wrapper.current,
          { boxShadow: 'inset 0 0 0 rgba(139, 92, 246, 0)' },
          {
            boxShadow: 'inset 0 0 64px rgba(139, 92, 246, 0.16)',
            duration: 0.18,
            yoyo: true,
            repeat: 1,
            ease: 'power1.out',
          },
        );
      }
    },
    [setEdges],
  );

  const addNode = useCallback(
    (type: NodeType) => {
      const node: ShaderFlowNode = {
        id: nextId(type),
        type,
        position: { x: 60 + Math.random() * 280, y: 30 + Math.random() * 260 },
        data: { ...NEW_NODE_DATA[type] },
      };
      setNodes((nds) => [...nds, node]);
    },
    [setNodes],
  );

  return (
    <NodeUpdateProvider value={updateNodeData}>
      <div className="graph-wrap" ref={wrapper}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes as NodeTypes}
          fitView
          fitViewOptions={{ padding: 0.25 }}
          minZoom={0.15}
          maxZoom={2.5}
          connectionLineStyle={{ stroke: '#8b5cf6', strokeWidth: 2 }}
          defaultEdgeOptions={{
            animated: true,
            style: { stroke: '#8b5cf6', strokeWidth: 2 },
          }}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="#26263a" />
          <Panel position="top-left" className="add-bar">
            {(Object.keys(NEW_NODE_DATA) as NodeType[]).map((type) => (
              <button
                key={type}
                type="button"
                className="add-btn"
                style={{ '--accent': ACCENTS[type] } as React.CSSProperties}
                onClick={() => addNode(type)}
              >
                <i />
                {type}
              </button>
            ))}
          </Panel>
          <MiniMap
            pannable
            zoomable
            bgColor="#0c0c12"
            maskColor="rgba(8, 8, 12, 0.72)"
            nodeColor={(n) => ACCENTS[(n.data as ShaderNodeData).type] ?? '#444'}
            nodeStrokeWidth={0}
            nodeBorderRadius={4}
          />
          <Controls showInteractive={false} />
        </ReactFlow>
        <footer className="graph-hint">drag a port to connect · select + del to remove · scroll to zoom</footer>
      </div>
    </NodeUpdateProvider>
  );
}
