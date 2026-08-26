import type { Edge, Node } from '@xyflow/react';
import type { ShaderFlowNode } from '../types/graph';

/* ------------------------------------------------------------------ */
/*  ShaderFlow — the core engine: node graph → GLSL                    */
/*                                                                     */
/*  Strategy: for each shader stage (vertex / fragment) we walk the    */
/*  graph backwards from the Output node's matching input port, doing  */
/*  a memoised depth-first evaluation. Every visited node emits one    */
/*  GLSL variable declaration into that stage's prelude, and returns   */
/*  the variable name + GLSL type so downstream nodes can coerce       */
/*  (float ↔ vec3) at the consumption site.                            */
/*                                                                     */
/*  Tunable node parameters (noise scale, colours, strength …) are     */
/*  emitted as *uniforms* rather than baked constants, so dragging a   */
/*  slider only uploads a new uniform value — the GLSL text stays      */
/*  byte-identical and the GPU program is never rebuilt. Only          */
/*  topology changes (wiring, adding ops) trigger a recompile.         */
/* ------------------------------------------------------------------ */

export type UniformValue = number | [number, number, number];

export interface CompiledShaders {
  vertexShader: string;
  fragmentShader: string;
  /** Current values for every graph-driven uniform (excludes u_time). */
  uniforms: Record<string, UniformValue>;
}

type Stage = 'vertex' | 'fragment';
type GLSLType = 'float' | 'vec3';

interface Expr {
  code: string;
  type: GLSLType;
}

/** Ashima Arts 3D simplex noise — the GPU workhorse behind the Noise node. */
const SIMPLEX_NOISE_CHUNK = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

const DEFAULT_VERTEX = `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DEFAULT_FRAGMENT = `void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }`;

/* ----------------------------- helpers ---------------------------- */

const sanitizeId = (id: string): string => id.replace(/[^a-zA-Z0-9]/g, '_');

function clampNum(v: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

function hexToRgb(hex: string | undefined): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!match) return hexToRgb('#8b5cf6');
  const int = parseInt(match[1], 16);
  return [((int >> 16) & 255) / 255, ((int >> 8) & 255) / 255, (int & 255) / 255];
}

/** Coerce an expression to the type the consumer expects. */
function coerce(expr: Expr, wanted: GLSLType): Expr {
  if (expr.type === wanted) return expr;
  return wanted === 'vec3'
    ? { code: `vec3(${expr.code})`, type: 'vec3' }
    : { code: `(${expr.code}).x`, type: 'float' };
}

/* --------------------------- stage compiler ------------------------ */

class StageCompiler {
  private readonly nodesById = new Map<string, ShaderFlowNode>();
  /** `${targetNodeId}:${targetHandle}` → incoming edge */
  private readonly incoming = new Map<string, Edge>();
  private readonly cache = new Map<string, Expr>();
  private readonly prelude: string[] = [];
  private readonly uniformDecls: string[] = [];
  readonly uniforms: Record<string, UniformValue> = {};
  private usedNoise = false;
  private readonly stage: Stage;

  constructor(nodes: ShaderFlowNode[], edges: Edge[], stage: Stage) {
    this.stage = stage;
    for (const node of nodes) this.nodesById.set(node.id, node);
    for (const edge of edges) {
      if (edge.source && edge.target && edge.targetHandle) {
        this.incoming.set(`${edge.target}:${edge.targetHandle}`, edge);
      }
    }
  }

  /** Entry point: expression feeding `handle` on the Output node. */
  root(nodeId: string, handle: string): Expr | null {
    return this.inputOf(nodeId, handle, new Set());
  }

  /** Declare a graph-driven uniform, remembering its current value. */
  uniform(name: string, type: GLSLType, value: UniformValue): string {
    if (!(name in this.uniforms)) {
      this.uniformDecls.push(`uniform ${type} ${name};`);
      this.uniforms[name] = value;
    }
    return name;
  }

  get noiseChunk(): string {
    return this.usedNoise ? `\n${SIMPLEX_NOISE_CHUNK}\n` : '';
  }

  get uniformText(): string {
    return this.uniformDecls.length ? `${this.uniformDecls.join('\n')}\n` : '';
  }

  /**
   * Variable declarations produced while walking the graph, in dependency
   * order. Must be emitted INSIDE main() — the declarations reference
   * uniforms/varyings/attributes, which GLSL forbids in global initializers.
   */
  get preludeText(): string {
    return this.prelude.length
      ? `${this.prelude.map((line) => `  ${line}`).join('\n')}\n`
      : '';
  }

  private inputOf(nodeId: string, handle: string, visiting: Set<string>): Expr | null {
    const edge = this.incoming.get(`${nodeId}:${handle}`);
    if (!edge) return null;
    return this.evaluate(edge.source, visiting);
  }

  /**
   * Depth-first, memoised evaluation of a node's output.
   * Returns null when the sub-graph is missing or cyclic — callers
   * degrade gracefully to their aesthetic defaults.
   */
  private evaluate(sourceId: string, visiting: Set<string>): Expr | null {
    const node = this.nodesById.get(sourceId);
    if (!node || !node.data) return null;
    if (visiting.has(sourceId)) return null; // cycle guard

    const cached = this.cache.get(sourceId);
    if (cached) return cached;

    visiting.add(sourceId);
    const sid = sanitizeId(sourceId);
    let result: Expr | null;

    switch (node.data.type) {
      case 'time': {
        result = { code: 'u_time', type: 'float' };
        break;
      }

      case 'color': {
        const name = this.uniform(`u_${sid}_rgb`, 'vec3', hexToRgb(node.data.value));
        result = { code: name, type: 'vec3' };
        break;
      }

      case 'noise': {
        this.usedNoise = true;
        const scl = this.uniform(`u_${sid}_scl`, 'float', clampNum(node.data.scale, 0.1, 8, 2));
        const spd = this.uniform(`u_${sid}_spd`, 'float', clampNum(node.data.speed, 0, 5, 1));
        // Vertex stage samples object-space position; fragment stage has no
        // position attribute, so it samples UV space instead.
        const coord =
          this.stage === 'vertex'
            ? `position.xyz * ${scl} + vec3(u_time * ${spd})`
            : `vec3(vUv * ${scl}, u_time * ${spd} * 0.35)`;
        const name = `n_${sid}`;
        this.prelude.push(`float ${name} = snoise(${coord});`);
        result = { code: name, type: 'float' };
        break;
      }

      case 'math': {
        const op = node.data.operation ?? 'sin';
        const wiredA = this.inputOf(sourceId, 'a', visiting);
        const a =
          wiredA ??
          ({
            code: this.uniform(
              `u_${sid}_a`,
              'float',
              clampNum(node.data.paramA, -100, 100, 1),
            ),
            type: 'float',
          } as Expr);
        let rhs: string;
        if (op === 'sin') rhs = `sin(${a.code})`;
        else if (op === 'cos') rhs = `cos(${a.code})`;
        else {
          const wiredB = this.inputOf(sourceId, 'b', visiting);
          const b =
            wiredB ??
            ({
              code: this.uniform(
                `u_${sid}_b`,
                'float',
                clampNum(node.data.paramB, -100, 100, 1),
              ),
              type: 'float',
            } as Expr);
          rhs = op === 'add' ? `(${a.code} + ${b.code})` : `(${a.code} * ${b.code})`;
        }
        const name = `m_${sid}`;
        this.prelude.push(`float ${name} = ${rhs};`);
        result = { code: name, type: 'float' };
        break;
      }

      default:
        result = null;
    }

    visiting.delete(sourceId);
    if (result) this.cache.set(sourceId, result);
    return result;
  }
}

/* ------------------------------ public API ------------------------- */

/**
 * Compiles the interactive React Flow graph into raw GLSL strings ready
 * for a THREE.ShaderMaterial, plus the current uniform values. Recompiles
 * are cheap (<1ms) — and because parameters live in uniforms, the GLSL
 * text only changes when the graph topology changes, so slider drags
 * never rebuild the GPU program.
 */
export function compileGraphToGLSL(nodes: Node[], edges: Edge[]): CompiledShaders {
  const flowNodes = nodes as ShaderFlowNode[];
  const output = flowNodes.find((n) => n.data?.type === 'output');
  if (!output) {
    return { vertexShader: DEFAULT_VERTEX, fragmentShader: DEFAULT_FRAGMENT, uniforms: {} };
  }

  /* --- vertex stage: displacement input drives vertex morphing --- */
  const vertexStage = new StageCompiler(flowNodes, edges, 'vertex');
  const dispRoot = vertexStage.root(output.id, 'displacement');
  const dispExpr = dispRoot ? coerce(dispRoot, 'float').code : '0.12 * sin(u_time * 1.4)';
  const strength = vertexStage.uniform(
    `u_${sanitizeId(output.id)}_str`,
    'float',
    clampNum(output.data.strength, 0, 1.5, 0.35),
  );

  const vertexShader = `// Generated dynamically by ShaderFlow
uniform float u_time;
varying vec2 vUv;
varying vec3 vNormal;
varying float vDisp;
${vertexStage.uniformText}${vertexStage.noiseChunk}
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
${vertexStage.preludeText}  float displacement = (${dispExpr}) * ${strength};
  vDisp = displacement;
  vec3 displacedPosition = position + (normal * displacement);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displacedPosition, 1.0);
}`;

  /* --- fragment stage: colour input drives the final pixel --- */
  const fragmentStage = new StageCompiler(flowNodes, edges, 'fragment');
  const colorRoot = fragmentStage.root(output.id, 'color');
  const colorExpr = colorRoot ? coerce(colorRoot, 'vec3').code : 'vec3(0.23, 0.16, 0.46)';

  const fragmentShader = `// Generated dynamically by ShaderFlow
uniform float u_time;
varying vec2 vUv;
varying vec3 vNormal;
varying float vDisp;
${fragmentStage.uniformText}${fragmentStage.noiseChunk}
void main() {
${fragmentStage.preludeText}  vec3 finalColor = ${colorExpr};

  // Fresnel rim light — sells the "premium blob" silhouette
  float rim = pow(1.0 - max(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0), 2.5);
  finalColor += rim * vec3(0.32, 0.52, 1.0) * 0.45;

  // Emissive ridge glow along displaced geometry (feeds Bloom)
  finalColor += vec3(0.85, 0.93, 1.0) * min(abs(vDisp) * 1.6, 1.0) * 0.35;

  gl_FragColor = vec4(finalColor, 1.0);
}`;

  return {
    vertexShader,
    fragmentShader,
    uniforms: { ...vertexStage.uniforms, ...fragmentStage.uniforms },
  };
}

export function defaultShaders(): CompiledShaders {
  return { vertexShader: DEFAULT_VERTEX, fragmentShader: DEFAULT_FRAGMENT, uniforms: {} };
}
