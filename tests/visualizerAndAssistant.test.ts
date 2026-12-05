import { describe, expect, it } from 'vitest';
import { POST as assistantPost } from '@/app/api/assistant/route';
import { searchAppFeatures } from '@/lib/appFeatureGuide';
import { traceCustomCode } from '@/lib/customCodeTracer';
import {
  buildVisualizerProgram,
  createInitialSandboxState,
  getSandboxMemorySnapshot,
  sandboxAllocHeapObject,
  sandboxAllocStringLiteral,
  sandboxNullifyRef,
  sandboxPopFrame,
  sandboxPushFrame,
  sandboxRunGc,
} from '@/lib/visualizerEngine';

describe('visualizerEngine (Stack, Heap, SCP, Static & Algorithms)', () => {
  it('models Stack, Heap, SCP pooling, and GC in memory_scp trace', () => {
    const prog = buildVisualizerProgram('memory_scp', { literalInput: 'code' });
    // Step 2: s1 and s2 share 0xSCP1
    const step2 = prog.steps[2];
    expect(step2.memory.scpEntries).toHaveLength(1);
    expect(step2.memory.scpEntries[0].address).toBe('0xSCP1');
    expect(step2.memory.scpEntries[0].refCount).toBe(2);

    // Final step: GC swept heap objects, SCP entry remains alive
    const last = prog.steps[prog.steps.length - 1];
    expect(last.memory.heapObjects).toHaveLength(0);
    expect(last.memory.scpEntries).toHaveLength(1);
  });

  it('pushes and unwinds Call Stack frames in recursion_stack trace', () => {
    const prog = buildVisualizerProgram('recursion_stack', { depthInput: '3' });
    // Step 2 has factorial(3), factorial(2), factorial(1) on stack
    expect(prog.steps[2].memory.stackFrames).toHaveLength(3);
    const last = prog.steps[prog.steps.length - 1];
    expect(last.variables.returnVal).toBe('6');
  });

  it('generates Binary Search, Two Sum, and Valid Parentheses traces with memory snapshots', () => {
    const bs = buildVisualizerProgram('binary_search', {
      arrayInput: '3, 8, 12, 17, 23, 31, 38, 42, 56',
      targetInput: '31',
    });
    const bsLast = bs.steps[bs.steps.length - 1];
    expect(bsLast.variables.result).toBe('5');
    expect(bsLast.memory.heapObjects[0].address).toBe('0x1A0');

    const twoSum = buildVisualizerProgram('two_sum', {
      arrayInput: '2, 7, 11, 15',
      targetInput: '9',
    });
    expect(twoSum.steps[twoSum.steps.length - 1].variables.result).toBe('[0, 1]');

    const parens = buildVisualizerProgram('valid_parentheses', {
      bracketInput: '{[()]}',
    });
    expect(parens.steps[parens.steps.length - 1].variables.result).toBe('true');
    expect(parens.steps[0].memory.scpEntries[0].address).toBe('0xSCP1');
  });

  it('supports interactive Memory Sandbox allocations, SCP pooling, frame pop, and GC sweep', () => {
    let sb = createInitialSandboxState();
    sb = sandboxAllocStringLiteral(sb, 'a', 'java');
    sb = sandboxAllocStringLiteral(sb, 'b', 'java');
    sb = sandboxAllocHeapObject(sb, 'obj', 'User', '{id:1}');
    let snap = getSandboxMemorySnapshot(sb);
    expect(snap.scpEntries).toHaveLength(1);
    expect(snap.scpEntries[0].refCount).toBe(2);
    expect(snap.heapObjects).toHaveLength(1);
    expect(snap.heapObjects[0].refCount).toBe(1);

    // Nullify obj -> becomes GC eligible -> GC sweeps it
    sb = sandboxNullifyRef(sb, 'obj');
    snap = getSandboxMemorySnapshot(sb);
    expect(snap.heapObjects[0].state).toBe('gc_eligible');
    sb = sandboxRunGc(sb);
    snap = getSandboxMemorySnapshot(sb);
    expect(snap.heapObjects).toHaveLength(0);

    // Push & pop stack frame
    sb = sandboxPushFrame(sb, 'helper');
    expect(sb.frames).toHaveLength(2);
    sb = sandboxPopFrame(sb);
    expect(sb.frames).toHaveLength(1);
  });

  it('traces arbitrary edited Java, Python, and JavaScript code safely', () => {
    const javaProg = traceCustomCode(`
      static int count = 0;
      void main() {
        String a = "dev";
        String b = "dev";
        String c = new String("dev");
        c = c.intern();
        System.gc();
      }
    `);
    const lastJava = javaProg.steps[javaProg.steps.length - 1];
    expect(lastJava.memory.staticArea.some((s) => s.name === 'count')).toBe(true);
    expect(lastJava.memory.scpEntries).toHaveLength(1);
    expect(lastJava.memory.scpEntries[0].refCount).toBe(3);
    expect(lastJava.memory.heapObjects).toHaveLength(0);

    const pyProg = traceCustomCode(`
def calc():
  nums = [4, 8, 15]
  total = 0
  for i in range(3):
    total += 5
  return total
`);
    const lastPy = pyProg.steps[pyProg.steps.length - 1];
    expect(lastPy.variables.return).toBe('15');

    const jsProg = traceCustomCode(`
let low = 0;
let high = 8;
let mid = Math.floor((low + high) / 2);
`);
    expect(jsProg.steps[jsProg.steps.length - 1].variables.mid).toBe('4');
  });
});

describe('app feature assistant', () => {
  it('matches relevant features for user queries', () => {
    const colorMatches = searchAppFeatures('manual panel colors');
    expect(colorMatches[0].id).toBe('color-studio');

    const visMatches = searchAppFeatures('code visualizer');
    expect(visMatches[0].id).toBe('code-visualizer');
  });

  it('responds cleanly from POST /api/assistant', async () => {
    const req = new Request('http://localhost:3000/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Where is the sun moon dark theme?' }),
    });
    const res = await assistantPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      reply: string;
      matches: Array<{ id: string }>;
    };
    expect(data.reply.length).toBeGreaterThan(10);
    expect(data.matches.some((m) => m.id === 'theme-switcher')).toBe(true);
  });
});
