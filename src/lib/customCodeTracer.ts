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

const MAX_TRACE_STEPS = 55;

interface TracerEnv {
  frames: StackFrame[];
  heap: HeapObject[];
  scp: ScpEntry[];
  staticArea: StaticEntry[];
  nextHeapNum: number;
  nextScpNum: number;
  primitives: Record<string, string>;
  arrays: Record<string, string[]>;
  varStringContent: Record<string, string>;
  varKind: Record<string, string>;
  consoleOut: string[];
  hasLoops: boolean;
  hasRecursionOrCalls: boolean;
  hasHeapAlloc: boolean;
  hasScpStrings: boolean;
}

function cloneSnapshot(pcLine: number, env: TracerEnv): MemorySnapshot {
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
  if (idx >= 0) frame.slots[idx] = slot;
  else frame.slots.push(slot);
}

function findSlot(env: TracerEnv, name: string): StackSlot | undefined {
  for (let i = env.frames.length - 1; i >= 0; i--) {
    const found = env.frames[i].slots.find((s) => s.name === name);
    if (found) return found;
  }
  return undefined;
}

function allocOrReuseScp(env: TracerEnv, literal: string): string {
  env.hasScpStrings = true;
  const normalized = `"${literal}"`;
  const existing = env.scp.find((e) => e.literalValue === normalized);
  if (existing) return existing.address;
  const addr = `SCP@${env.nextScpNum++}`;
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
  const addr = `HEAP@${env.nextHeapNum++}`;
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

function getAddressOrValue(expr: string, env: TracerEnv): string | null {
  const clean = expr.trim();
  const internExpr = /^([a-zA-Z_]\w*)\.intern\(\)$/.exec(clean);
  if (internExpr) {
    const slot = findSlot(env, internExpr[1]);
    if (slot?.targetAddress?.startsWith('SCP@')) return slot.targetAddress;
    const heapObj = env.heap.find((h) => h.address === slot?.targetAddress);
    if (heapObj?.scpLink) return heapObj.scpLink;
  }
  const slot = findSlot(env, clean);
  if (slot) {
    return slot.targetAddress || slot.value;
  }
  const strLit = /^["']([^"']*)["']$/.exec(clean);
  if (strLit) {
    const existing = env.scp.find((s) => s.literalValue === `"${strLit[1]}"`);
    return existing ? existing.address : `"${strLit[1]}"`;
  }
  return null;
}

function resolveStringPart(part: string, env: TracerEnv): string | null {
  const p = part.trim();
  const strLit = /^["']([^"']*)["']$/.exec(p);
  if (strLit) return strLit[1];
  if (env.varStringContent[p] !== undefined) return env.varStringContent[p];
  if (env.primitives[p] !== undefined) return env.primitives[p];
  return null;
}

/**
 * Evaluates numeric, boolean, comparison, .equals(), and string expressions safely.
 */
function evalExprWithDetail(
  rawExpr: string,
  env: TracerEnv
): { value: string | null; explanation?: string } {
  const expr = rawExpr.trim().replace(/;$/, '').trim();
  if (!expr) return { value: null };

  if (/^-?\d+(\.\d+)?$/.test(expr)) return { value: expr };
  if (/^(true|false|True|False)$/.test(expr)) return { value: expr.toLowerCase() };
  if (/^(null|None|nullptr|undefined)$/.test(expr)) return { value: 'null' };

  const strLit = /^["']([^"']*)["']$/.exec(expr);
  if (strLit) return { value: strLit[1] };

  if (env.primitives[expr] !== undefined) {
    return { value: env.primitives[expr] };
  }
  if (env.varStringContent[expr] !== undefined) {
    return { value: env.varStringContent[expr] };
  }

  // .equals() check: a.equals(b)
  const equalsMatch = /^([a-zA-Z_]\w*)\.equals\((.+)\)$/.exec(expr);
  if (equalsMatch) {
    const leftVar = equalsMatch[1];
    const rightExpr = equalsMatch[2].trim();
    const leftKind = env.varKind[leftVar];
    const leftStr = env.varStringContent[leftVar];
    const rightStr = resolveStringPart(rightExpr, env);

    if (leftKind === 'String' && leftStr !== undefined && rightStr !== null) {
      const result = leftStr === rightStr;
      return {
        value: String(result),
        explanation: `${expr} compares string contents ("${leftStr}" vs "${rightStr}"): ${result}.`,
      };
    }

    const leftAddr = getAddressOrValue(leftVar, env) ?? leftVar;
    const rightAddr = getAddressOrValue(rightExpr, env) ?? rightExpr;
    const result = leftAddr === rightAddr;
    return {
      value: String(result),
      explanation: `${expr} uses Object.equals (reference comparison: ${leftAddr} == ${rightAddr}): ${result}.`,
    };
  }

  // Equality / inequality: a == b, a === b, a != b, a !== b
  const eqMatch = /^(.+?)\s*(===|!==|==|!=|<=|>=|<|>)\s*(.+)$/.exec(expr);
  if (eqMatch) {
    const lhsRaw = eqMatch[1].trim();
    const op = eqMatch[2];
    const rhsRaw = eqMatch[3].trim();

    if (op === '==' || op === '===' || op === '!=' || op === '!==') {
      const lAddr = getAddressOrValue(lhsRaw, env);
      const rAddr = getAddressOrValue(rhsRaw, env);
      if (lAddr !== null && rAddr !== null) {
        const same = lAddr === rAddr;
        const result = op.startsWith('!') ? !same : same;
        return {
          value: String(result),
          explanation: `${expr} compares ${
            lAddr.includes('@') || rAddr.includes('@') ? 'memory references' : 'values'
          } (${lAddr} ${op} ${rAddr}): ${result}.`,
        };
      }
    }

    const lEval = Number(evalExprWithDetail(lhsRaw, env).value);
    const rEval = Number(evalExprWithDetail(rhsRaw, env).value);
    if (Number.isFinite(lEval) && Number.isFinite(rEval)) {
      let res = false;
      if (op === '==' || op === '===') res = lEval === rEval;
      else if (op === '!=' || op === '!==') res = lEval !== rEval;
      else if (op === '<') res = lEval < rEval;
      else if (op === '<=') res = lEval <= rEval;
      else if (op === '>') res = lEval > rEval;
      else if (op === '>=') res = lEval >= rEval;
      return { value: String(res) };
    }
  }

  // String concatenation: a + b + ...
  if (expr.includes('+') && (expr.includes('"') || expr.includes("'") || Object.keys(env.varStringContent).some((k) => expr.includes(k)))) {
    const parts = expr.split('+');
    const resolvedParts = parts.map((p) => resolveStringPart(p, env));
    if (resolvedParts.every((p) => p !== null)) {
      return { value: resolvedParts.join('') };
    }
  }

  // Math.floor / floor / int
  const floorMatch =
    /^(?:Math\.floor|floor|int)\s*\((.+)\)$/.exec(expr) ||
    /^(.+?)\s*\/\/\s*(\d+)$/.exec(expr);
  if (floorMatch) {
    if (floorMatch[2]) {
      const lhs = Number(evalExprWithDetail(floorMatch[1], env).value);
      const rhs = Number(floorMatch[2]);
      if (Number.isFinite(lhs) && Number.isFinite(rhs) && rhs !== 0) {
        return { value: String(Math.floor(lhs / rhs)) };
      }
    } else {
      const inner = evalExprWithDetail(floorMatch[1], env).value;
      if (inner !== null && Number.isFinite(Number(inner))) {
        return { value: String(Math.floor(Number(inner))) };
      }
    }
  }

  if (expr.startsWith('(') && expr.endsWith(')')) {
    const inner = evalExprWithDetail(expr.slice(1, -1), env);
    if (inner.value !== null) return inner;
  }

  const binMatch = /^(.+?)\s*([+\-*/%])\s*([^+\-*/%]+)$/.exec(expr);
  if (binMatch) {
    const leftNum = Number(evalExprWithDetail(binMatch[1], env).value);
    const rightNum = Number(evalExprWithDetail(binMatch[3], env).value);
    if (Number.isFinite(leftNum) && Number.isFinite(rightNum)) {
      switch (binMatch[2]) {
        case '+':
          return { value: String(leftNum + rightNum) };
        case '-':
          return { value: String(leftNum - rightNum) };
        case '*':
          return { value: String(leftNum * rightNum) };
        case '/':
          return { value: rightNum !== 0 ? String(leftNum / rightNum) : 'NaN' };
        case '%':
          return { value: rightNum !== 0 ? String(leftNum % rightNum) : 'NaN' };
      }
    }
  }

  const lenMatch =
    /^([a-zA-Z_]\w*)\.length$/.exec(expr) || /^len\(([a-zA-Z_]\w*)\)$/.exec(expr);
  if (lenMatch && env.arrays[lenMatch[1]]) {
    return { value: String(env.arrays[lenMatch[1]].length) };
  }

  const idxMatch = /^([a-zA-Z_]\w*)\[(.+)\]$/.exec(expr);
  if (idxMatch && env.arrays[idxMatch[1]]) {
    const idxNum = Number(evalExprWithDetail(idxMatch[2], env).value);
    if (Number.isInteger(idxNum) && env.arrays[idxMatch[1]][idxNum] !== undefined) {
      return { value: env.arrays[idxMatch[1]][idxNum] };
    }
  }

  return { value: null };
}

function evalSimpleExpr(rawExpr: string, env: TracerEnv): string | null {
  return evalExprWithDetail(rawExpr, env).value;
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

  return [{ label: 'PC', value: 'Ready', state: 'default' }];
}

/**
 * Safe multi-language code & memory tracer producing real execution output,
 * SCP@101/HEAP@401 allocations, Stack frames, and step explanations.
 */
export function traceCustomCode(
  rawCode: string,
  runtimeOutputOverride?: string[]
): VisualizerProgram {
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
    staticArea: [{ name: 'status', value: 'Running' }],
    nextHeapNum: 401,
    nextScpNum: 101,
    primitives: {},
    arrays: {},
    varStringContent: {},
    varKind: {},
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
      vars.lastOutput = env.consoleOut[env.consoleOut.length - 1];
    }
    steps.push({
      stepNumber: stepNumber++,
      activeLine: lineIdx,
      title,
      explanation,
      variables: Object.keys(vars).length > 0 ? vars : { line: String(lineIdx + 1) },
      consoleOutput: [...env.consoleOut],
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

    const headerIndent = headerLine.length - headerLine.trimStart().length;
    let lastBody = headerIdx;
    for (let i = headerIdx + 1; i < codeLines.length; i++) {
      const l = codeLines[i];
      if (!l.trim()) continue;
      const indent = l.length - l.trimStart().length;
      if (indent > headerIndent) lastBody = i;
      else break;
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

      // Skip outer class wrapper declarations like `class A {}` or `public class Main {`
      if (/^(?:public\s+|private\s+)?class\s+[a-zA-Z_]\w*/.test(trimmed)) {
        continue;
      }

      const activeFrame = getActiveFrame(env);

      // 1. Static declarations (skip `public static void main`)
      if (!/\bstatic\s+void\s+main\b/.test(trimmed)) {
        const staticMatch =
          /^(?:public\s+|private\s+)?static\s+(?:final\s+)?(?:int|String|boolean|double|float|let|const|var)?\s*([a-zA-Z_]\w*)\s*=\s*(.+?);?$/.exec(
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
                  typeLabel: 'param',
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
          `Entered ${fnName}(${paramsRaw}) execution frame on the Call Stack.`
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
          const args = rangeLoopMatch[2]
            .split(',')
            .map((a) => Number(evalSimpleExpr(a, env) ?? a));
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
            typeLabel: 'int',
            value: String(v),
          });
          pushStep(
            lineIdx,
            `Loop Iteration: ${varName} = ${v}`,
            `Loop variable ${varName} = ${v} (bounded preview up to ${cappedEnd - 1}).`
          );
          if (bodyEnd > lineIdx) {
            executeBlock(lineIdx + 1, bodyEnd);
          }
        }
        lineIdx = Math.max(lineIdx, bodyEnd);
        continue;
      }

      const whileMatch = /^while\s*\(?(.*?)\)?\s*[:{]?$/.exec(trimmed);
      if (whileMatch) {
        env.hasLoops = true;
        const condExpr = whileMatch[1];
        const bodyEnd = Math.min(endIdx, findBlockEnd(lineIdx));
        let guardCount = 0;
        while (guardCount < 5 && steps.length < MAX_TRACE_STEPS) {
          const condRes = evalSimpleExpr(condExpr, env);
          if (condRes === 'false') {
            pushStep(
              lineIdx,
              `Loop Condition False`,
              `Condition (${condExpr}) evaluated to false; exit loop.`
            );
            break;
          }
          pushStep(
            lineIdx,
            `Loop Iteration ${guardCount + 1}`,
            `Condition (${condExpr}) is ${condRes ?? 'active'}; executing loop body.`
          );
          if (bodyEnd > lineIdx) {
            executeBlock(lineIdx + 1, bodyEnd);
          }
          guardCount += 1;
          if (condRes === null) break;
        }
        lineIdx = Math.max(lineIdx, bodyEnd);
        continue;
      }

      // 5. Conditional branch
      const ifMatch = /^(?:if|elif|else\s+if)\s*\(?(.*?)\)?\s*[:{]?$/.exec(trimmed);
      if (ifMatch) {
        const cond = evalSimpleExpr(ifMatch[1], env);
        pushStep(
          lineIdx,
          `Branch (${cond ?? ifMatch[1]})`,
          `Evaluated condition "${ifMatch[1]}": ${cond ?? 'checked'}.`
        );
        if (cond === 'false') {
          const bodyEnd = Math.min(endIdx, findBlockEnd(lineIdx));
          lineIdx = Math.max(lineIdx, bodyEnd);
        }
        continue;
      }

      if (/^else\b/.test(trimmed)) {
        pushStep(lineIdx, 'Else Branch', 'Entering else branch.');
        continue;
      }

      // 6. Print / console.log / System.out.println
      const printMatch =
        /^(?:console\.log|print|System\.out\.println)\s*\((.+)\);?$/.exec(trimmed);
      if (printMatch) {
        const arg = printMatch[1].trim();
        const detail = evalExprWithDetail(arg, env);
        const outputValue = detail.value ?? arg;
        env.consoleOut.push(outputValue);
        pushStep(
          lineIdx,
          `Output: ${outputValue}`,
          detail.explanation || `Printed output to console: ${outputValue}`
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
          typeLabel: 'return',
          value: retVal,
        });
        pushStep(
          lineIdx,
          `Return ${retVal}`,
          `${activeFrame.functionName} returns ${retVal} and pops from the Stack.`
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
          typeLabel: 'int',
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
        const declaredType = assignMatch[1] || '';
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
              typeLabel: 'number',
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
          const prevSlot = findSlot(env, internMatch[1]);
          const heapObj = env.heap.find((h) => h.address === prevSlot?.targetAddress);
          const content =
            env.varStringContent[internMatch[1]] ||
            heapObj?.valuePreview.replace(/^"|"$/g, '') ||
            varName;
          const scpAddr = heapObj?.scpLink || allocOrReuseScp(env, content);
          env.varStringContent[varName] = content;
          env.varKind[varName] = 'String';
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            typeLabel: 'String ref',
            value: scpAddr,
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
          const heapAddr = allocHeap(env, 'new String(...)', `"${lit}"`, scpAddr);
          env.varStringContent[varName] = lit;
          env.varKind[varName] = 'String';
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            typeLabel: 'String ref',
            value: heapAddr,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = new String("${lit}")`,
            `String literal "${lit}" is in SCP (${scpAddr}), and new String("${lit}") allocates a distinct Heap object at ${heapAddr}.`
          );
          continue;
        }

        // String literal "..." or '...'
        const strLitMatch = /^["']([^"']*)["']$/.exec(rhs);
        if (strLitMatch) {
          const lit = strLitMatch[1];
          const scpAddr = allocOrReuseScp(env, lit);
          env.varStringContent[varName] = lit;
          env.varKind[varName] = 'String';
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            typeLabel: 'String ref',
            value: scpAddr,
            targetAddress: scpAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = "${lit}" (SCP)`,
            `String literal "${lit}" is stored/reused at ${scpAddr} in the String Constant Pool; ${varName} points to ${scpAddr}.`
          );
          continue;
        }

        // Runtime String concatenation: e.g., s1 + "!" or "Hi " + s2
        if (
          rhs.includes('+') &&
          (rhs.includes('"') ||
            rhs.includes("'") ||
            Object.keys(env.varStringContent).some((k) => rhs.includes(k)))
        ) {
          const concatVal = evalSimpleExpr(rhs, env);
          if (concatVal !== null) {
            const heapAddr = allocHeap(
              env,
              'Runtime String (+)',
              `"${concatVal}"`
            );
            env.varStringContent[varName] = concatVal;
            env.varKind[varName] = 'String';
            setStackSlot(activeFrame, {
              name: varName,
              type: 'reference',
              typeLabel: 'String ref',
              value: heapAddr,
              targetAddress: heapAddr,
            });
            pushStep(
              lineIdx,
              `${varName} = "${concatVal}" (Heap +)`,
              `Runtime string concatenation (+) creates a new String object "${concatVal}" on the Heap at ${heapAddr}.`
            );
            continue;
          }
        }

        // Array / List literal
        const arrLitMatch =
          /^(?:new\s+\w+\[\]\s*)?[\[{]\s*([^\]}]*)\s*[\]}]$/.exec(rhs);
        if (arrLitMatch && !rhs.includes(':')) {
          const items = arrLitMatch[1]
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean);
          env.arrays[varName] = items;
          env.varKind[varName] = 'Array';
          const heapAddr = allocHeap(
            env,
            `Array[${items.length}]`,
            `[${items.join(', ')}]`
          );
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            typeLabel: 'Array ref',
            value: heapAddr,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `Allocate ${varName} on Heap (${heapAddr})`,
            `Allocated array [${items.join(', ')}] at ${heapAddr}; Stack slot ${varName} points to ${heapAddr}.`
          );
          continue;
        }

        // Object / Map / Set / Class allocation
        const newObjMatch =
          /^(?:new\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)|\{[^}]*:[^}]*\})$/.exec(rhs);
        if (newObjMatch) {
          const typeName = newObjMatch[1] || 'Object / Map';
          const preview = newObjMatch[1]
            ? `${typeName} instance${newObjMatch[2] ? `(${newObjMatch[2]})` : ''}`
            : rhs;
          const heapAddr = allocHeap(env, `${typeName} Object`, preview);
          env.varKind[varName] = typeName;
          setStackSlot(activeFrame, {
            name: varName,
            type: 'reference',
            typeLabel: `${typeName} ref`,
            value: heapAddr,
            targetAddress: heapAddr,
          });
          pushStep(
            lineIdx,
            `${varName} = new ${typeName}()`,
            `Allocated new ${typeName} object on General Heap at ${heapAddr}; Stack slot ${varName} points to ${heapAddr}.`
          );
          continue;
        }

        // null / None assignment
        if (/^(?:null|None|nullptr|undefined)$/.test(rhs)) {
          delete env.primitives[varName];
          delete env.varStringContent[varName];
          setStackSlot(activeFrame, {
            name: varName,
            type: 'primitive',
            typeLabel: declaredType || 'ref',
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
          typeLabel: declaredType || 'var',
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

  // Merge real JS Web Worker runtime output if provided
  if (runtimeOutputOverride && runtimeOutputOverride.length > 0 && steps.length > 0) {
    steps[steps.length - 1] = {
      ...steps[steps.length - 1],
      consoleOutput: runtimeOutputOverride,
    };
  }

  if (steps.length === 0) {
    pushStep(
      0,
      'Ready to Execute',
      'Type or paste any Java, JavaScript, or Python code to trace Stack Memory, SCP, General Heap Objects, and live console output.'
    );
  }

  return {
    id: 'memory_scp',
    name: 'Editable Code & Memory Visualizer',
    subtitle: 'Live executable trace across Stack Memory, String Constant Pool (SCP), and General Heap Objects',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Stack frames store short-lived local primitives and object reference pointers; String literals are pooled in the String Constant Pool (SCP) for reuse; new objects, arrays, and runtime string concatenations live on the General Heap.',
      timeComplexity: env.hasLoops
        ? 'Contains loop constructs — time scales with iteration count'
        : env.hasRecursionOrCalls
          ? 'Contains function calls — depends on call depth'
          : 'O(1) sequential execution',
      spaceComplexity: env.hasHeapAlloc
        ? 'Allocates Heap objects plus Stack frame locals (and SCP entries for unique literals)'
        : 'Uses Stack frame locals (and SCP entries for string literals)',
      edgeCases: [
        'Compare object references (==) vs content (.equals()) carefully.',
        'String concatenation at runtime (+) allocates a new Heap object instead of an SCP literal.',
      ],
      pitfalls: [
        'Assuming new String("x") == "x" is true — new String() creates a separate Heap@ address.',
        'Forgetting that Object.equals() compares references unless overridden (like String.equals).',
      ],
    },
  };
}
