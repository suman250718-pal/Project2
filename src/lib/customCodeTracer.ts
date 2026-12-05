import type {
  HeapObject,
  MemorySnapshot,
  ScpEntry,
  StackFrame,
  StackSlot,
  StaticEntry,
  VisualizerProgram,
  VisualizerStep,
} from './types';

const MAX_TRACE_STEPS = 48;

interface TracerEnv {
  frames: StackFrame[];
  heap: HeapObject[];
  scp: ScpEntry[];
  staticArea: StaticEntry[];
  nextHeapAddr: number;
  nextScpAddr: number;
  primitives: Record<string, string>;
  arrays: Record<string, string[]>;
  consoleOut: string[];
  hasLoops: boolean;
  hasRecursionOrCalls: boolean;
  hasHeapAlloc: boolean;
  hasScpStrings: boolean;
}

function cloneSnapshot(
  pcLine: number,
  env: TracerEnv
): MemorySnapshot {
  const counts = new Map<string, number>();
  for (const frame of env.frames) {
    for (const slot of frame.slots) {
      if (slot.targetAddress) {
        counts.set(slot.targetAddress, (counts.get(slot.targetAddress) ?? 0) + 1);
      }
    }
  }
  for (const obj of env.heap) {
    if (obj.scpLink && (counts.get(obj.address) ?? 0) > 0) {
      counts.set(obj.scpLink, (counts.get(obj.scpLink) ?? 0) + 1);
    }
  }

  return {
    pcLine,
    stackFrames: env.frames.map((f) => ({
      ...f,
      slots: f.slots.map((s) => ({ ...s })),
    })),
    heapObjects: env.heap.map((obj) => {
      const refCount = counts.get(obj.address) ?? 0;
      return {
        ...obj,
        refCount,
        state: refCount === 0 ? 'gc_eligible' : 'active',
      };
    }),
    scpEntries: env.scp.map((entry) => ({
      ...entry,
      refCount: counts.get(entry.address) ?? 0,
    })),
    staticArea: env.staticArea.map((s) => ({ ...s })),
  };
}

function getActiveFrame(env: TracerEnv): StackFrame {
  if (env.frames.length === 0) {
    env.frames.push({
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'Program Exit',
      slots: [],
    });
  }
  return env.frames[env.frames.length - 1];
}

function setStackSlot(frame: StackFrame, slot: StackSlot) {
  const idx = frame.slots.findIndex((s) => s.name === slot.name);
  if (idx >= 0) {
    frame.slots[idx] = slot;
  } else {
    frame.slots.push(slot);
  }
}

function allocOrReuseScp(env: TracerEnv, literal: string): string {
  env.hasScpStrings = true;
  const normalized = `"${literal}"`;
  const existing = env.scp.find((e) => e.literalValue === normalized);
  if (existing) return existing.address;
  const addr = `0xSCP${env.nextScpAddr++}`;
  env.scp.push({
    address: addr,
    literalValue: normalized,
    refCount: 1,
    state: 'active',
  });
  return addr;
}

function allocHeap(
  env: TracerEnv,
  typeLabel: string,
  valuePreview: string,
  scpLink?: string
): string {
  env.hasHeapAlloc = true;
  const addr = `0xH${env.nextHeapAddr.toString(16).toUpperCase()}`;
  env.nextHeapAddr += 16;
  env.heap.push({
    address: addr,
    typeLabel,
    valuePreview,
    refCount: 1,
    scpLink,
    state: 'active',
  });
  return addr;
}

/**
 * Evaluates simple numeric/boolean arithmetic expressions safely without eval().
 */
function evalSimpleExpr(
  rawExpr: string,
  env: TracerEnv
): string | null {
  const expr = rawExpr.trim().replace(/;$/, '').trim();
  if (!expr) return null;

  if (/^-?\d+(\.\d+)?$/.test(expr)) return expr;
  if (/^(true|false|True|False)$/.test(expr)) return expr.toLowerCase();
  if (/^(null|None|nullptr|undefined)$/.test(expr)) return 'null';

  if (env.primitives[expr] !== undefined) {
    return env.primitives[expr];
  }

  // Handle Math.floor((a + b) / 2) or (a + b) // 2
  const floorMatch =
    /^(?:Math\.floor|floor|int)\s*\((.+)\)$/.exec(expr) ||
    /^(.+?)\s*\/\/\s*(\d+)$/.exec(expr);
  if (floorMatch) {
    if (floorMatch[2]) {
      const lhs = Number(evalSimpleExpr(floorMatch[1], env));
      const rhs = Number(floorMatch[2]);
      if (Number.isFinite(lhs) && Number.isFinite(rhs) && rhs !== 0) {
        return String(Math.floor(lhs / rhs));
      }
    } else {
      const inner = evalSimpleExpr(floorMatch[1], env);
      if (inner !== null && Number.isFinite(Number(inner))) {
        return String(Math.floor(Number(inner)));
      }
    }
  }

  // Strip outer parentheses
  if (expr.startsWith('(') && expr.endsWith(')')) {
    const inner = evalSimpleExpr(expr.slice(1, -1), env);
    if (inner !== null) return inner;
  }

  // Binary arithmetic: +, -, *, /, %
  const binMatch = /^(.+?)\s*([+\-*/%])\s*([^+\-*/%]+)$/.exec(expr);
  if (binMatch) {
    const leftVal = evalSimpleExpr(binMatch[1], env);
    const rightVal = evalSimpleExpr(binMatch[3], env);
    const leftNum = Number(leftVal);
    const rightNum = Number(rightVal);
    if (Number.isFinite(leftNum) && Number.isFinite(rightNum)) {
      switch (binMatch[2]) {
        case '+':
          return String(leftNum + rightNum);
        case '-':
          return String(leftNum - rightNum);
        case '*':
          return String(leftNum * rightNum);
        case '/':
          return rightNum !== 0 ? String(leftNum / rightNum) : 'NaN';
        case '%':
          return rightNum !== 0 ? String(leftNum % rightNum) : 'NaN';
      }
    }
  }

  // Array length: arr.length or len(arr)
  const lenMatch =
    /^([a-zA-Z_]\w*)\.length$/.exec(expr) || /^len\(([a-zA-Z_]\w*)\)$/.exec(expr);
  if (lenMatch && env.arrays[lenMatch[1]]) {
    return String(env.arrays[lenMatch[1]].length);
  }

  // Array indexing: arr[idx]
  const idxMatch = /^([a-zA-Z_]\w*)\[(.+)\]$/.exec(expr);
  if (idxMatch && env.arrays[idxMatch[1]]) {
    const idxStr = evalSimpleExpr(idxMatch[2], env);
    const idxNum = Number(idxStr);
    if (Number.isInteger(idxNum) && env.arrays[idxMatch[1]][idxNum] !== undefined) {
      return env.arrays[idxMatch[1]][idxNum];
    }
  }

  return null;
}

function buildItemsFromEnv(env: TracerEnv): VisualizerStep['items'] {
  const firstArrEntry = Object.entries(env.arrays)[0];
  if (firstArrEntry) {
    const [arrName, vals] = firstArrEntry;
    return vals.slice(0, 12).map((v, i) => ({
      label: `${arrName}[${i}]`,
      value: v,
      state: 'active',
    }));
  }

  const slotItems = getActiveFrame(env).slots.slice(0, 10);
  if (slotItems.length > 0) {
    return slotItems.map((s) => ({
      label: s.name,
      value: s.value,
      state: s.type === 'reference' ? 'highlight' : 'active',
    }));
  }

  return [{ label: 'PC', value: 'Running', state: 'default' }];
}

/**
 * Safe multi-language symbolic code & memory tracer for arbitrary code edited
 * in the Code Visualizer (supports JS/TS, Python, Java, C/C++, and pseudocode).
 */
export function traceCustomCode(rawCode: string): VisualizerProgram {
  const codeLines = rawCode.replace(/\r\n/g, '\n').split('\n');
  const env: TracerEnv = {
    frames: [
      {
        id: 'main',
        functionName: 'main()',
        status: 'active',
        returnAddress: 'Program Exit',
        slots: [],
      },
    ],
    heap: [],
    scp: [],
    staticArea: [{ name: 'status', value: 'Ready' }],
    nextHeapAddr: 0x100,
    nextScpAddr: 1,
    primitives: {},
    arrays: {},
    consoleOut: [],
    hasLoops: false,
    hasRecursionOrCalls: false,
    hasHeapAlloc: false,
    hasScpStrings: false,
  };

  const steps: VisualizerStep[] = [];
  let stepNumber = 0;

  const pushStep = (lineIdx: number, title: string, explanation: string) => {
    if (steps.length >= MAX_TRACE_STEPS) return;
    const vars: Record<string, string> = {};
    for (const s of getActiveFrame(env).slots) {
      vars[s.name] = s.value;
    }
    if (env.consoleOut.length > 0) {
      vars.output = env.consoleOut[env.consoleOut.length - 1];
    }
    steps.push({
      stepNumber: stepNumber++,
      activeLine: lineIdx,
      title,
      explanation,
      variables: Object.keys(vars).length > 0 ? vars : { line: String(lineIdx + 1) },
      items: buildItemsFromEnv(env),
      memory: cloneSnapshot(lineIdx, env),
    });
  };

  const findBlockEnd = (headerIdx: number): number => {
    const headerLine = codeLines[headerIdx];
    const headerTrimmed = headerLine.trim();
    if (headerTrimmed.endsWith('{')) {
      let depth = 0;
      for (let i = headerIdx; i < codeLines.length; i++) {
        for (const ch of codeLines[i]) {
          if (ch === '{') depth += 1;
          else if (ch === '}') depth -= 1;
        }
        if (depth <= 0 && i > headerIdx) {
          return i - 1;
        }
      }
      return codeLines.length - 1;
    }

    // Python / indentation-based block
    const headerIndent = headerLine.length - headerLine.trimStart().length;
    let lastBody = headerIdx;
    for (let i = headerIdx + 1; i < codeLines.length; i++) {
      const l = codeLines[i];
      if (!l.trim()) continue;
      const indent = l.length - l.trimStart().length;
      if (indent > headerIndent) {
        lastBody = i;
      } else {
        break;
      }
    }
    return lastBody;
  };

  const executeBlock = (startIdx: number, endIdx: number) => {
    for (let lineIdx = startIdx; lineIdx <= endIdx; lineIdx++) {
      if (steps.length >= MAX_TRACE_STEPS) break;

      const rawLine = codeLines[lineIdx];
      const trimmed = rawLine.trim();

      if (
        !trimmed ||
        trimmed.startsWith('//') ||
        trimmed.startsWith('#') ||
        trimmed.startsWith('/*') ||
        trimmed.startsWith('*') ||
        trimmed === '{' ||
        trimmed === '}'
      ) {
        continue;
      }

      const activeFrame = getActiveFrame(env);

      // 1. Static declarations
      const staticMatch =
        /^static\s+(?:final\s+)?(?:int|String|boolean|double|float|let|const|var)?\s*([a-zA-Z_]\w*)\s*=\s*(.+?);?$/.exec(
          trimmed
        );
      if (staticMatch) {
        const name = staticMatch[1];
        const val = evalSimpleExpr(staticMatch[2], env) ?? staticMatch[2].replace(/;$/, '');
        const existingIdx = env.staticArea.findIndex((s) => s.name === name);
        if (existingIdx >= 0) env.staticArea[existingIdx].value = val;
        else env.staticArea.push({ name, value: val });
        env.primitives[name] = val;
        pushStep(
          lineIdx,
          `Static Area: ${name} = ${val}`,
          `Stored static variable ${name} = ${val} in the Method / Static Area.`
        );
        continue;
      }

      // 2. Function / method definition
      const fnDefMatch =
        /^(?:async\s+)?(?:function\s+|def\s+|(?:public|private|protected)?\s*(?:static\s+)?(?:void|int|String|boolean|double|float|auto)\s+)([a-zA-Z_]\w*)\s*\(([^)]*)\)/.exec(
          trimmed
        );
      if (fnDefMatch) {
        const fnName = fnDefMatch[1];
        const paramsRaw = fnDefMatch[2].trim();
        env.hasRecursionOrCalls = true;
        if (fnName !== 'main') {
          const prev = env.frames[env.frames.length - 1];
          if (prev) prev.status = 'waiting';
          const paramSlots: StackSlot[] = paramsRaw
            ? paramsRaw
                .split(',')
                .map((p) => p.trim().split(/\s+/).pop() || p.trim())
                .filter(Boolean)
                .map((pName) => ({
                  name: pName.replace(/=.*/, '').trim(),
                  type: 'primitive' as const,
                  value: '(param)',
                }))
            : [];
          env.frames.push({
            id: `fn-${fnName}-${lineIdx}`,
            functionName: `${fnName}()`,
            status: 'active',
            returnAddress: prev ? `${prev.functionName}:${lineIdx + 1}` : 'Exit',
            slots: paramSlots,
          });
        }
        pushStep(
          lineIdx,
          `Enter ${fnName}() Stack Frame`,
          `Push/enter execution frame for ${fnName}(${paramsRaw}) on the Call Stack.`
        );
        continue;
      }

      // 3. Garbage collector call
      if (/^(?:System\.gc\(\)|gc\.collect\(\));?$/.test(trimmed)) {
        const snapBefore = cloneSnapshot(lineIdx, env);
        const liveHeap = snapBefore.heapObjects.filter((o) => o.refCount > 0);
        const swept = snapBefore.heapObjects.length - liveHeap.length;
        env.heap = liveHeap;
        pushStep(
          lineIdx,
          `GC Sweep (${swept} reclaimed)`,
          `Garbage Collector swept ${swept} unreachable Heap object(s) while keeping pooled SCP entries.`
        );
        continue;
      }

      // 4. Loop header (for / while)
      const rangeLoopMatch =
        /^for\s+([a-zA-Z_]\w*)\s+in\s+range\s*\(([^)]+)\)\s*:?$/.exec(trimmed);
      const cForMatch =
        /^for\s*\(\s*(?:let|var|int|size_t)?\s*([a-zA-Z_]\w*)\s*=\s*(-?\d+)\s*;\s*\1\s*<\s*(-?\d+|[a-zA-Z_]\w*(?:\.length)?)\s*;/.exec(
          trimmed
        );
      if (rangeLoopMatch || cForMatch) {
        env.hasLoops = true;
        const varName = rangeLoopMatch ? rangeLoopMatch[1] : cForMatch![1];
        let startVal = 0;
        let endVal = 3;
        if (rangeLoopMatch) {
          const args = rangeLoopMatch[2].split(',').map((a) => Number(evalSimpleExpr(a, env) ?? a));
          if (args.length === 1 && Number.isFinite(args[0])) endVal = args[0];
          else if (args.length >= 2 && Number.isFinite(args[0]) && Number.isFinite(args[1])) {
            startVal = args[0];
            endVal = args[1];
          }
        } else if (cForMatch) {
          startVal = Number(cForMatch[2]);
          const resolvedEnd = Number(evalSimpleExpr(cForMatch[3], env) ?? cForMatch[3]);
          if (Number.isFinite(resolvedEnd)) endVal = resolvedEnd;
        }
        const bodyEnd = Math.min(endIdx, findBlockEnd(lineIdx));
        const cappedEnd = Math.min(startVal + 5, endVal);
        for (let v = startVal; v < cappedEnd; v++) {
          if (steps.length >= MAX_TRACE_STEPS) break;
          env.primitives[varName] = String(v);
          setStackSlot(activeFrame, {
            name: varName,
            type: 'primitive',
            value: String(v),
          });
          pushStep(
            lineIdx,
            `Loop Iteration: ${varName} = ${v}`,
            `Loop variable ${varName} updates to ${v} (bounded preview up to ${cappedEnd - 1}).`
          );
          if (bodyEnd > lineIdx) {
            executeBlock(lineIdx + 1, bodyEnd);
          }
        }
        lineIdx = Math.max(lineIdx, bodyEnd);
        continue;
      }

      if (/^(?:while|for)\b/.test(trimmed)) {
        env.hasLoops = true;
        pushStep(
          lineIdx,
          `Evaluate Loop Condition`,
          `Check loop condition: ${trimmed.replace(/[{:]+$/, '')}.`
        );
        continue;
      }

      // 5. Conditional branch
      if (/^(?:if|else\s+if|elif|else)\b/.test(trimmed)) {
        pushStep(
          lineIdx,
          `Branch Check`,
          `Evaluate conditional branch: ${trimmed.replace(/[{:]+$/, '')}.`
        );
        continue;
      }

      // 6. Print / console.log
      const printMatch =
        /^(?:console\.log|print|System\.out\.println)\s*\((.+)\);?$/.exec(trimmed);
      if (printMatch) {
        const arg = printMatch[1].trim();
        const evaluated = evalSimpleExpr(arg, env) ?? arg;
        env.consoleOut.push(evaluated);
        pushStep(
          lineIdx,
          `Output: ${evaluated}`,
          `Evaluate expression and emit output: ${evaluated}.`
        );
        continue;
      }

      // 7. Return statement
      const returnMatch = /^return(?:\s+(.+?))?;?$/.exec(trimmed);
      if (returnMatch) {
        const retExpr = returnMatch[1]?.trim() || 'void';
        const retVal = evalSimpleExpr(retExpr, env) ?? retExpr;
        activeFrame.status = 'returning';
        setStackSlot(activeFrame, {
          name: 'return',
          type: 'primitive',
          value: retVal,
        });
        pushStep(
          lineIdx,
          `Return ${retVal}`,
          `${activeFrame.functionName} returns ${retVal} and prepares to pop from the Stack.`
        );
        if (env.frames.length > 1) {
          env.frames.pop();
          env.frames[env.frames.length - 1].status = 'active';
        }
        continue;
      }

      // 8. Increment/decrement: i++ or i--
      const incMatch = /^([a-zA-Z_]\w*)(\+\+|--);?$/.exec(trimmed);
      if (incMatch) {
        const cur = Number(env.primitives[incMatch[1]] ?? '0');
        const next = incMatch[2] === '++' ? cur + 1 : cur - 1;
        env.primitives[incMatch[1]] = String(next);
        setStackSlot(activeFrame, {
          name: incMatch[1],
          type: 'primitive',
          value: String(next),
        });
        pushStep(
          lineIdx,
          `Update ${incMatch[1]} = ${next}`,
          `Updated local primitive ${incMatch[1]} to ${next}.`
        );
        continue;
      }

      // 9. Variable declaration / assignment
      const assignMatch =
        /^(?:(?:const|let|var|int|long|double|float|boolean|bool|String|str|auto|final)\s+)*(?:([a-zA-Z_]\w*(?:\[\])?)\s+)*([a-zA-Z_]\w*)\s*([+\-*/]?=)\s*(.+?);?$/.exec(
          trimmed
        );
      if (assignMatch) {
        const varName = assignMatch[2];
        const op = assignMatch[3];
        const rhs = assignMatch[4].trim();

        // Compound assignment (+=, -=, *=)
        if (op.length === 2 && op[1] === '=') {
          const curNum = Number(env.primitives[varName] ?? '0');
          const rhsNum = Number(evalSimpleExpr(rhs, env) ?? rhs);
          if (Number.isFinite(curNum) && Number.isFinite(rhsNum)) {
            const next =
              op[0] === '+'
                ? curNum + rhsNum
                : op[0] === '-'
                  ? curNum - rhsNum
                  : op[0] === '*'
                    ? curNum * rhsNum
                    : curNum;
            env.primitives[varName] = String(next);
            setStackSlot(activeFrame, {
              name: varName,
              type: 'primitive',
              value: String(next),
            });
            pushStep(
              lineIdx,
              `${varName} ${op} ${rhsNum} -> ${next}`,
              `Updated ${varName} to ${next} in ${activeFrame.functionName}.`
            );
            continue;
          }
        }

        // .intern() call
        const internMatch = /^([a-zA-Z_]\w*)\.intern\(\)$/.exec(rhs);
        if (internMatch) {
          const prevSlot = activeFrame.slots.find((s) => s.name === internMatch[1]);
          const heapObj = env.heap.find((h) => h.address === prevSlot?.targetAddress);
          const scpAddr = heapObj?.scpLink || allocOrReuseScp(env, varName);
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            value: `-> ${scpAddr}`,
            targetAddress: scpAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = ${internMatch[1]}.intern()`,
            `Rebound ${varName} to pooled SCP address ${scpAddr}; unreferenced Heap wrapper becomes GC-eligible.`
          );
          continue;
        }

        // new String("...")
        const newStrMatch = /^new\s+String\s*\(\s*["']([^"']*)["']\s*\)$/.exec(rhs);
        if (newStrMatch) {
          const lit = newStrMatch[1];
          const scpAddr = allocOrReuseScp(env, lit);
          const heapAddr = allocHeap(env, 'String (new)', `"${lit}"`, scpAddr);
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            value: `-> ${heapAddr}`,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = new String("${lit}")`,
            `Allocated new Heap String at ${heapAddr} (linking to SCP ${scpAddr}).`
          );
          continue;
        }

        // String literal "..." or '...'
        const strLitMatch = /^["']([^"']*)["']$/.exec(rhs);
        if (strLitMatch) {
          const lit = strLitMatch[1];
          const scpAddr = allocOrReuseScp(env, lit);
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            value: `-> ${scpAddr}`,
            targetAddress: scpAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = "${lit}" (SCP)`,
            `Pooled string literal "${lit}" at ${scpAddr} in the String Constant Pool; ${varName} points to ${scpAddr}.`
          );
          continue;
        }

        // Array / List literal: [1, 2, 3] or {1, 2, 3} or new int[]{...}
        const arrLitMatch =
          /^(?:new\s+\w+\[\]\s*)?[\[{]\s*([^\]}]*)\s*[\]}]$/.exec(rhs);
        if (arrLitMatch && !rhs.includes(':')) {
          const items = arrLitMatch[1]
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          env.arrays[varName] = items;
          const heapAddr = allocHeap(
            env,
            `Array[${items.length}]`,
            `[${items.join(', ')}]`
          );
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            value: `-> ${heapAddr}`,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `Allocate ${varName} on Heap (${heapAddr})`,
            `Allocated array [${items.join(', ')}] at Heap ${heapAddr} and stored reference in ${varName}.`
          );
          continue;
        }

        // Object / Map / Set / Class allocation
        const newObjMatch =
          /^(?:new\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)|\{[^}]*:[^}]*\})$/.exec(rhs);
        if (newObjMatch) {
          const typeName = newObjMatch[1] || 'Object / Map';
          const preview = newObjMatch[1] ? `${typeName}(${newObjMatch[2]})` : rhs;
          const heapAddr = allocHeap(env, typeName, preview);
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            value: `-> ${heapAddr}`,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `Allocate ${typeName} at Heap ${heapAddr}`,
            `Allocated ${preview} on the Heap at ${heapAddr}; Stack slot ${varName} holds -> ${heapAddr}.`
          );
          continue;
        }

        // null / None assignment
        if (/^(?:null|None|nullptr|undefined)$/.test(rhs)) {
          delete env.primitives[varName];
          setStackSlot(activeFrame, {
            name: varName,
            type: 'primitive',
            value: 'null',
          });
          pushStep(
            lineIdx,
            `${varName} = null`,
            `Cleared reference ${varName} on Stack; any Heap object with 0 remaining references becomes GC-eligible.`
          );
          continue;
        }

        // Primitive / expression assignment
        const evaluated = evalSimpleExpr(rhs, env) ?? rhs;
        env.primitives[varName] = evaluated;
        setStackSlot(activeFrame, {
          name: varName,
          type: 'primitive',
          value: evaluated,
        });
        pushStep(
          lineIdx,
          `${varName} = ${evaluated}`,
          `Assigned ${varName} = ${evaluated} in ${activeFrame.functionName} Stack frame.`
        );
        continue;
      }

      // 10. Generic statement / method call fallback
      pushStep(
        lineIdx,
        `Execute Line ${lineIdx + 1}`,
        `Execute statement: ${trimmed}`
      );
    }
  };

  executeBlock(0, codeLines.length - 1);

  if (steps.length === 0) {
    pushStep(
      0,
      'Empty or Comment-Only Code',
      'Type any code statements (variables, arrays, strings, loops, functions) to trace Stack, Heap, SCP, and Static memory.'
    );
  }

  return {
    id: 'binary_search',
    name: 'Custom Editable Code',
    subtitle: 'Live step-by-step trace of your own edited code across Stack, Heap, SCP & Static Area',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Local primitives and object references live inside Stack frames; dynamically created arrays, maps, and objects live on the Heap; string literals are deduplicated inside the String Constant Pool (SCP); and static bindings live in the Static/Method Area.',
      timeComplexity: env.hasLoops
        ? 'Contains loop constructs — time grows with iteration count (typically O(n) or O(n^2) / O(log n) depending on loop bounds)'
        : env.hasRecursionOrCalls
          ? 'Contains function/recursive calls — depends on call depth and branching'
          : 'O(1) sequential execution across statements',
      spaceComplexity: env.hasHeapAlloc
        ? 'Uses Heap allocations (O(n) for arrays/objects) plus Stack frame locals'
        : 'Uses Stack frame locals (and SCP entries if string literals are created)',
      edgeCases: [
        'Test empty inputs, null/None references, and boundary values on loops.',
        'Check whether reassigned references leave unreachable Heap objects for Garbage Collection.',
        ...(env.hasScpStrings
          ? ['Compare string values with .equals() / == cleanly depending on SCP vs Heap allocation.']
          : []),
      ],
      pitfalls: [
        'Infinite loops occur when loop boundaries are never updated toward termination.',
        'Confusing a Stack reference address with the underlying Heap object causes unexpected aliasing bugs.',
      ],
    },
  };
}
