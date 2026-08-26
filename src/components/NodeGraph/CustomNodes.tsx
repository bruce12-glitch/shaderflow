import { createContext, useContext } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { CSSProperties, ReactNode } from 'react';
import type { NodeProps, NodeTypes } from '@xyflow/react';
import type {
  MathOperation,
  NodeType,
  ShaderFlowNode,
  UpdateNodeDataFn,
} from '../../types/graph';

/* ---------------------- shared plumbing ---------------------- */

const UpdateContext = createContext<UpdateNodeDataFn>(() => {});
export const useUpdateNodeData = () => useContext(UpdateContext);
export const NodeUpdateProvider = UpdateContext.Provider;

export const ACCENTS: Record<NodeType, string> = {
  time: '#fbbf24',
  math: '#38bdf8',
  noise: '#34d399',
  color: '#f472b6',
  output: '#a78bfa',
};

function PortLabel({ children }: { children: string }) {
  return <span className="sf-port-label">{children}</span>;
}

/**
 * Range input whose track fills up to the thumb (via the --fill custom
 * property consumed in CSS) — reads as a proper mini fader, not a bare
 * browser control.
 */
function Slider({
  min,
  max,
  step,
  value,
  onChange,
}: {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ '--fill': fill } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function fmt(v: number | undefined, fallback: number): string {
  return Number.isFinite(v) ? (v as number).toFixed(2).replace(/\.?0+$/, '') : String(fallback);
}

function NodeCard({
  title,
  subtitle,
  accent,
  children,
}: {
  title: string;
  subtitle: string;
  accent: string;
  children: ReactNode;
}) {
  return (
    <div className="sf-node" style={{ '--accent': accent } as CSSProperties}>
      <header className="sf-node__header">
        <i />
        <div>
          <strong>{title}</strong>
          <em>{subtitle}</em>
        </div>
      </header>
      <div className="sf-node__body">{children}</div>
    </div>
  );
}

/* ------------------------- the nodes -------------------------- */

export function TimeNode({ data }: NodeProps<ShaderFlowNode>) {
  return (
    <NodeCard title={data.label} subtitle="u_time · seconds" accent={ACCENTS.time}>
      <Handle type="source" position={Position.Right} id="out" />
      <div className="sf-row sf-row--io">
        <PortLabel>OUT</PortLabel>
        <code>float</code>
      </div>
    </NodeCard>
  );
}

export function MathNode({ id, data }: NodeProps<ShaderFlowNode>) {
  const update = useUpdateNodeData();
  const op = data.operation ?? 'sin';

  return (
    <NodeCard title={data.label} subtitle="scalar op · float" accent={ACCENTS.math}>
      <Handle type="source" position={Position.Right} id="out" />
      <select
        className="sf-select"
        value={op}
        onChange={(e) => update(id, { operation: e.target.value as MathOperation })}
      >
        <option value="sin">sin(x)</option>
        <option value="cos">cos(x)</option>
        <option value="add">a + b</option>
        <option value="multiply">a × b</option>
      </select>
      <div className="sf-row sf-row--io">
        <Handle type="target" position={Position.Left} id="a" />
        <PortLabel>A</PortLabel>
        <input
          type="number"
          step={0.1}
          value={data.paramA ?? 1}
          onChange={(e) => update(id, { paramA: Number(e.target.value) })}
        />
      </div>
      {(op === 'add' || op === 'multiply') && (
        <div className="sf-row sf-row--io">
          <Handle type="target" position={Position.Left} id="b" />
          <PortLabel>B</PortLabel>
          <input
            type="number"
            step={0.1}
            value={data.paramB ?? 2}
            onChange={(e) => update(id, { paramB: Number(e.target.value) })}
          />
        </div>
      )}
    </NodeCard>
  );
}

export function NoiseNode({ id, data }: NodeProps<ShaderFlowNode>) {
  const update = useUpdateNodeData();

  return (
    <NodeCard title={data.label} subtitle="snoise · 3D" accent={ACCENTS.noise}>
      <Handle type="source" position={Position.Right} id="out" />
      <div className="sf-row">
        <PortLabel>SCALE</PortLabel>
        <Slider
          min={0.5}
          max={6}
          step={0.1}
          value={data.scale ?? 2}
          onChange={(v) => update(id, { scale: v })}
        />
        <code>{fmt(data.scale, 2)}</code>
      </div>
      <div className="sf-row">
        <PortLabel>SPEED</PortLabel>
        <Slider
          min={0}
          max={3}
          step={0.1}
          value={data.speed ?? 1}
          onChange={(v) => update(id, { speed: v })}
        />
        <code>{fmt(data.speed, 1)}</code>
      </div>
    </NodeCard>
  );
}

export function ColorNode({ id, data }: NodeProps<ShaderFlowNode>) {
  const update = useUpdateNodeData();
  const hex = data.value ?? '#8b5cf6';

  return (
    <NodeCard title={data.label} subtitle="rgb · vec3" accent={ACCENTS.color}>
      <Handle type="source" position={Position.Right} id="out" />
      <div className="sf-row">
        <input
          type="color"
          value={hex}
          onChange={(e) => update(id, { value: e.target.value })}
        />
        <code>{hex.toUpperCase()}</code>
      </div>
    </NodeCard>
  );
}

export function OutputNode({ id, data }: NodeProps<ShaderFlowNode>) {
  const update = useUpdateNodeData();

  return (
    <NodeCard title={data.label} subtitle="material terminal" accent={ACCENTS.output}>
      <div className="sf-row sf-row--io">
        <Handle type="target" position={Position.Left} id="displacement" />
        <PortLabel>DISPLACEMENT</PortLabel>
        <code>float</code>
      </div>
      <div className="sf-row sf-row--io">
        <Handle type="target" position={Position.Left} id="color" />
        <PortLabel>COLOR</PortLabel>
        <code>vec3</code>
      </div>
      <div className="sf-row">
        <PortLabel>STRENGTH</PortLabel>
        <Slider
          min={0}
          max={1.2}
          step={0.05}
          value={data.strength ?? 0.35}
          onChange={(v) => update(id, { strength: v })}
        />
        <code>{fmt(data.strength, 0.35)}</code>
      </div>
    </NodeCard>
  );
}

/** Stable module-level map — React Flow requires an unchanged reference. */
export const nodeTypes: NodeTypes = {
  time: TimeNode,
  math: MathNode,
  noise: NoiseNode,
  color: ColorNode,
  output: OutputNode,
};
