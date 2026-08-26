import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { compileGraphToGLSL } from '../src/utils/shaderCompiler.ts';
import type { Edge } from '@xyflow/react';
import type { ShaderFlowNode, ShaderNodeData, NodeType } from '../src/types/graph.ts';

function mk(id: string, type: NodeType, data: Partial<ShaderNodeData> = {}): ShaderFlowNode {
  return { id, type, position: { x: 0, y: 0 }, data: { type, label: id, ...data } };
}

function outputNode(data: Partial<ShaderNodeData> = {}): ShaderFlowNode {
  return mk('o', 'output', { strength: 0.35, ...data });
}

function edge(source: string, target: string, targetHandle: string): Edge {
  return { id: `${source}->${target}:${targetHandle}`, source, target, sourceHandle: 'out', targetHandle };
}

describe('compileGraphToGLSL', () => {
  it('compiles the seed graph: noise -> displacement, color -> color', () => {
    const nodes = [
      mk('n', 'noise', { scale: 3, speed: 0.5 }),
      mk('c', 'color', { value: '#8b5cf6' }),
      outputNode({ strength: 0.4 }),
    ];
    const edges = [edge('n', 'o', 'displacement'), edge('c', 'o', 'color')];
    const r = compileGraphToGLSL(nodes, edges);

    assert.match(r.vertexShader, /snoise\(position\.xyz \* 3 \+ vec3\(u_time \* 0\.5\)\)/);
    assert.ok(r.vertexShader.includes('position + (normal * displacement)'));
    assert.ok(r.vertexShader.includes('* 0.4'));
    assert.ok(!r.fragmentShader.includes('snoise')); // noise feeds vertex only
    assert.ok(r.fragmentShader.includes('vec3(0.5451, 0.3608, 0.9647)')); // #8b5cf6
    assert.ok(r.vertexShader.indexOf('float snoise') < r.vertexShader.indexOf('void main()'));
  });

  it('wires time -> sin -> color exactly like the blueprint example', () => {
    const nodes = [
      mk('t', 'time'),
      mk('m', 'math', { operation: 'sin', paramA: 1 }),
      outputNode(),
    ];
    const edges = [edge('t', 'm', 'a'), edge('m', 'o', 'color')];
    const r = compileGraphToGLSL(nodes, edges);

    assert.match(r.fragmentShader, /float m_m = sin\(u_time\);/);
    assert.ok(r.fragmentShader.includes('vec3(m_m)')); // float coerced into vec3 slot
    assert.ok(!r.fragmentShader.includes('snoise'));
    assert.ok(r.vertexShader.includes('0.12 * sin(u_time * 1.4)')); // graceful fallback
  });

  it('breaks cycles to constant fallbacks instead of hanging', () => {
    const nodes = [
      mk('a', 'math', { operation: 'add', paramA: 1, paramB: 1 }),
      mk('b', 'math', { operation: 'multiply', paramA: 2, paramB: 2 }),
      outputNode(),
    ];
    const edges = [
      edge('a', 'b', 'a'),
      { id: 'cycle-b-to-a', source: 'b', target: 'a', sourceHandle: 'out', targetHandle: 'b' },
      edge('a', 'o', 'displacement'),
    ];
    const r = compileGraphToGLSL(nodes, edges);

    assert.match(r.vertexShader, /float m_b = \(2 \* 2\);/); // cycle edge broke to paramB
    assert.ok(r.vertexShader.includes('(m_a)')); // chain still resolves
    assert.ok(r.vertexShader.includes('float m_a')); // and stays declared
  });

  it('coerces float chains into displacement and parses hex colors', () => {
    const nodes = [
      mk('t', 'time'),
      mk('mul', 'math', { operation: 'multiply', paramA: 1, paramB: 3 }),
      mk('c', 'color', { value: '#ff0000' }),
      outputNode({ strength: 0.25 }),
    ];
    const edges = [edge('t', 'mul', 'a'), edge('mul', 'o', 'displacement'), edge('c', 'o', 'color')];
    const r = compileGraphToGLSL(nodes, edges);

    assert.match(r.vertexShader, /float m_mul = \(u_time \* 3\);/);
    assert.ok(r.vertexShader.includes('(m_mul) * 0.25'));
    assert.ok(r.fragmentShader.includes('vec3(1, 0, 0)')); // #ff0000
  });

  it('falls back to defaults when no output node exists', () => {
    const r = compileGraphToGLSL([mk('t', 'time')], []);
    assert.ok(r.vertexShader.startsWith('void main()'));
    assert.ok(r.fragmentShader.includes('vec4(1.0, 0.0, 0.0, 1.0)'));
  });

  it('emits declarations inside main() in dependency order', () => {
    const nodes = [
      mk('t', 'time'),
      mk('sin1', 'math', { operation: 'sin' }),
      mk('mul1', 'math', { operation: 'multiply', paramB: 2 }),
      outputNode(),
    ];
    const edges = [
      edge('t', 'sin1', 'a'),
      edge('sin1', 'mul1', 'a'),
      edge('mul1', 'o', 'color'),
    ];
    const r = compileGraphToGLSL(nodes, edges);

    const mainIdx = r.fragmentShader.indexOf('void main()');
    const sinIdx = r.fragmentShader.indexOf('float m_sin1');
    const mulIdx = r.fragmentShader.indexOf('float m_mul1');

    // GLSL rejects non-constant global initializers — every node variable
    // referencing uniforms/attributes MUST be declared inside main().
    assert.ok(mainIdx > -1 && sinIdx > mainIdx, 'declarations leaked to global scope');
    assert.ok(mulIdx > sinIdx, 'topological order violated');

    const usageIdx = r.fragmentShader.indexOf('(m_mul1)');
    assert.ok(usageIdx > mulIdx, 'variable used before its declaration');
  });

  it('regression: noise prelude stays inside main(), not at global scope', () => {
    const nodes = [
      mk('n', 'noise', { scale: 2, speed: 1 }),
      outputNode(),
    ];
    const edges = [edge('n', 'o', 'displacement')];
    const r = compileGraphToGLSL(nodes, edges);

    const mainIdx = r.vertexShader.indexOf('void main()');
    const declIdx = r.vertexShader.indexOf('float n_n');
    assert.ok(mainIdx > -1 && declIdx > mainIdx, 'snoise initializer references position/u_time — illegal at global scope');
  });
});
