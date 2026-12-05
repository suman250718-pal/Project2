import type {
  HeapObject,
  MemorySnapshot,
  ScpEntry,
  StackFrame,
  StaticEntry,
  VisualizerAlgorithmId,
  VisualizerProgram,
  VisualizerStep,
} from './types';

function computeRefCounts(
  frames: StackFrame[],
  heap: HeapObject[],
  scp: ScpEntry[]
): { heapObjects: HeapObject[]; scpEntries: ScpEntry[] } {
  const counts = new Map<string, number>();
  for (const frame of frames) {
    for (const slot of frame.slots) {
      if (slot.targetAddress) {
        counts.set(slot.targetAddress, (counts.get(slot.targetAddress) ?? 0) + 1);
      }
    }
  }
  for (const obj of heap) {
    if (obj.scpLink && (counts.get(obj.address) ?? 0) > 0) {
      counts.set(obj.scpLink, (counts.get(obj.scpLink) ?? 0) + 1);
    }
  }

  return {
    heapObjects: heap.map((obj) => {
      const refCount = counts.get(obj.address) ?? 0;
      return {
        ...obj,
        refCount,
        state: refCount === 0 ? 'gc_eligible' : obj.state,
      };
    }),
    scpEntries: scp.map((entry) => ({
      ...entry,
      refCount: counts.get(entry.address) ?? 0,
    })),
  };
}

function buildMemoryScpProgram(literalText: string): VisualizerProgram {
  const lit = literalText.trim() || 'algo';
  const codeLines = [
    `static int totalCreated = 0;`,
    `void main() {`,
    `  String s1 = "${lit}";           // Stored in SCP`,
    `  String s2 = "${lit}";           // Reuses SCP!`,
    `  String s3 = new String("${lit}"); // New Heap object`,
    `  User u1 = new User("Sam");     // Heap allocation`,
    `  s3 = s3.intern();              // Points to SCP; old Heap unreferenced`,
    `  u1 = null;                     // Heap User eligible for GC`,
    `  System.gc();                   // Sweeps unreachable Heap objects`,
    `}`,
  ];

  const steps: VisualizerStep[] = [];
  let stepNumber = 0;

  const snap = (
    pcLine: number,
    frames: StackFrame[],
    rawHeap: HeapObject[],
    rawScp: ScpEntry[],
    staticArea: StaticEntry[]
  ): MemorySnapshot => {
    const { heapObjects, scpEntries } = computeRefCounts(
      frames,
      rawHeap,
      rawScp
    );
    return {
      pcLine,
      stackFrames: frames,
      heapObjects,
      scpEntries,
      staticArea,
    };
  };

  // Step 0: Class load / Static area
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 0,
    title: 'Method / Static Area Loaded',
    explanation:
      'Static variable totalCreated = 0 is initialized in the Method/Static Area before main() begins.',
    variables: { totalCreated: '0' },
    items: [{ label: 'Static', value: 'totalCreated=0', state: 'active' }],
    memory: snap(
      0,
      [{ id: 'main', functionName: 'main()', status: 'active', returnAddress: 'OS Exit', slots: [] }],
      [],
      [],
      [{ name: 'totalCreated', value: '0' }]
    ),
  });

  // Step 1: s1 literal -> SCP
  const f1: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [{ name: 's1', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' }],
    },
  ];
  const scp1: ScpEntry[] = [
    { address: '0xSCP1', literalValue: `"${lit}"`, refCount: 1, state: 'active' },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 2,
    title: `String s1 = "${lit}" -> Allocated in SCP`,
    explanation: `String literal "${lit}" does not exist in the String Constant Pool yet, so 0xSCP1 is created in SCP and Stack frame s1 points to it.`,
    variables: { s1: '0xSCP1', SCP: `"${lit}"` },
    items: [{ label: 's1 (Stack)', value: '0xSCP1', state: 'highlight' }],
    memory: snap(2, f1, [], scp1, [{ name: 'totalCreated', value: '0' }]),
  });

  // Step 2: s2 literal -> reuses SCP
  const f2: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [
        { name: 's1', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 's2', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
      ],
    },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 3,
    title: `String s2 = "${lit}" -> Reuses SCP (s1 == s2)`,
    explanation: `"${lit}" is already in the String Constant Pool at 0xSCP1! No new memory is allocated; s2 points to the exact same 0xSCP1 address.`,
    variables: { s1: '0xSCP1', s2: '0xSCP1', 's1 == s2': 'true' },
    items: [
      { label: 's1', value: '0xSCP1', state: 'found' },
      { label: 's2', value: '0xSCP1', state: 'found' },
    ],
    memory: snap(3, f2, [], scp1, [{ name: 'totalCreated', value: '0' }]),
  });

  // Step 3: s3 = new String(...) -> Heap
  const f3: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [
        ...f2[0].slots,
        { name: 's3', type: 'reference', value: '-> 0xH104', targetAddress: '0xH104' },
      ],
    },
  ];
  const h3: HeapObject[] = [
    {
      address: '0xH104',
      typeLabel: 'String (new)',
      valuePreview: `"${lit}"`,
      refCount: 1,
      scpLink: '0xSCP1',
      state: 'active',
    },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 4,
    title: `new String("${lit}") -> Forces New Heap Object`,
    explanation: `Using new String(...) forces a fresh Heap allocation at 0xH104 (wrapping SCP value 0xSCP1). Thus s1 == s3 is false even though s1.equals(s3) is true!`,
    variables: { s3: '0xH104', 's1 == s3': 'false', 's1.equals(s3)': 'true' },
    items: [
      { label: 's1', value: '0xSCP1', state: 'active' },
      { label: 's2', value: '0xSCP1', state: 'active' },
      { label: 's3', value: '0xH104 (Heap)', state: 'highlight' },
    ],
    memory: snap(4, f3, h3, scp1, [{ name: 'totalCreated', value: '1' }]),
  });

  // Step 4: User u1 = new User("Sam")
  const f4: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [
        ...f3[0].slots,
        { name: 'u1', type: 'reference', value: '-> 0xH208', targetAddress: '0xH208' },
      ],
    },
  ];
  const h4: HeapObject[] = [
    {
      address: '0xH104',
      typeLabel: 'String (new)',
      valuePreview: `"${lit}"`,
      refCount: 1,
      scpLink: '0xSCP1',
      state: 'live',
    },
    {
      address: '0xH208',
      typeLabel: 'User Object',
      valuePreview: '{ name: "Sam" }',
      refCount: 1,
      state: 'active',
    },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 5,
    title: 'User u1 = new User("Sam") -> Allocated on Heap',
    explanation:
      'Local reference u1 lives on the Stack frame, while the actual User object { name: "Sam" } is allocated on the Heap at 0xH208.',
    variables: { u1: '0xH208', totalCreated: '2' },
    items: [
      { label: '0xH104', value: 'String', state: 'active' },
      { label: '0xH208', value: 'User("Sam")', state: 'highlight' },
    ],
    memory: snap(5, f4, h4, scp1, [{ name: 'totalCreated', value: '2' }]),
  });

  // Step 5: s3 = s3.intern()
  const f5: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [
        { name: 's1', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 's2', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 's3', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 'u1', type: 'reference', value: '-> 0xH208', targetAddress: '0xH208' },
      ],
    },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 6,
    title: 's3 = s3.intern() -> Rebinds to SCP, 0xH104 Unreachable',
    explanation:
      'intern() returns the canonical SCP address 0xSCP1. Now s3 == s1 is true, and Heap object 0xH104 has 0 references (GC Eligible).',
    variables: { s3: '0xSCP1', '0xH104': 'GC Eligible' },
    items: [
      { label: '0xH104', value: 'Unreachable', state: 'eliminated' },
      { label: '0xH208', value: 'User("Sam")', state: 'active' },
    ],
    memory: snap(6, f5, h4, scp1, [{ name: 'totalCreated', value: '2' }]),
  });

  // Step 6: u1 = null
  const f6: StackFrame[] = [
    {
      id: 'main',
      functionName: 'main()',
      status: 'active',
      returnAddress: 'OS Exit',
      slots: [
        { name: 's1', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 's2', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 's3', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
        { name: 'u1', type: 'primitive', value: 'null' },
      ],
    },
  ];
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 7,
    title: 'u1 = null -> Heap User 0xH208 Becomes Unreachable',
    explanation:
      'Setting u1 = null removes the last Stack reference to 0xH208. Both 0xH104 and 0xH208 are now eligible for Garbage Collection.',
    variables: { u1: 'null', gcCandidates: '2' },
    items: [
      { label: '0xH104', value: 'GC Eligible', state: 'eliminated' },
      { label: '0xH208', value: 'GC Eligible', state: 'eliminated' },
    ],
    memory: snap(7, f6, h4, scp1, [{ name: 'totalCreated', value: '2' }]),
  });

  // Step 7: System.gc()
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: 'Garbage Collector Sweeps Unreachable Heap Objects',
    explanation:
      'GC reclaims 0xH104 and 0xH208 from the Heap, while 0xSCP1 stays safely pooled in the String Constant Pool because s1, s2, and s3 still reference it.',
    variables: { heapUsed: '0 objects', scpUsed: '1 entry' },
    items: [{ label: '0xSCP1', value: `"${lit}" (Alive)`, state: 'found' }],
    memory: snap(8, f6, [], scp1, [{ name: 'totalCreated', value: '2' }]),
  });

  return {
    id: 'memory_scp',
    name: 'Memory, Heap, Stack & SCP',
    subtitle: 'See Stack frames, Heap objects, String Constant Pool reuse, and GC',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Stack frames store short-lived local primitives and reference addresses; Heap stores dynamic objects/arrays shared across frames; SCP interns string literals so identical literals share one immutable memory address.',
      timeComplexity: 'O(1) Stack push/pop & pointer dereference; GC depends on live object graph',
      spaceComplexity: 'SCP saves Heap memory by deduplicating identical String literals',
      edgeCases: [
        'new String("abc") always allocates a distinct Heap wrapper outside SCP until .intern() is called.',
        'Setting a reference to null only frees the Heap object once ALL references to that address are gone.',
      ],
      pitfalls: [
        'Using == compares Stack reference addresses rather than object contents; use .equals() for String content comparison.',
      ],
    },
  };
}

function buildRecursionStackProgram(nInput: number): VisualizerProgram {
  const n = Math.max(1, Math.min(5, Math.floor(nInput || 4)));
  const codeLines = [
    `static int stackDepth = 0;`,
    `int factorial(int n) {`,
    `  stackDepth++;`,
    `  if (n <= 1) return 1;      // Base case`,
    `  int sub = factorial(n - 1); // Push new stack frame`,
    `  return n * sub;            // Unwind & pop frame`,
    `}`,
  ];

  const steps: VisualizerStep[] = [];
  let stepNumber = 0;
  const activeFrames: StackFrame[] = [];

  const cloneFrames = (): StackFrame[] =>
    activeFrames.map((f, idx) => ({
      ...f,
      status: idx === activeFrames.length - 1 ? 'active' : 'waiting',
      slots: f.slots.map((s) => ({ ...s })),
    }));

  // Push phase
  for (let cur = n; cur >= 1; cur--) {
    activeFrames.push({
      id: `fact-${cur}`,
      functionName: `factorial(${cur})`,
      status: 'active',
      returnAddress: cur === n ? 'main():1' : `factorial(${cur + 1}):5`,
      slots: [{ name: 'n', type: 'primitive', value: String(cur) }],
    });

    steps.push({
      stepNumber: stepNumber++,
      activeLine: cur === n ? 1 : 4,
      title: `Push Frame: factorial(${cur})`,
      explanation: `Allocate a new Stack frame for factorial(${cur}) with parameter n = ${cur}. Each call gets its own isolated local variables.`,
      variables: { n: String(cur), stackDepth: String(activeFrames.length) },
      items: activeFrames.map((f) => ({
        label: f.returnAddress,
        value: f.functionName,
        state: f.id === `fact-${cur}` ? 'highlight' : 'active',
      })),
      memory: {
        pcLine: cur === n ? 1 : 4,
        stackFrames: cloneFrames(),
        heapObjects: [],
        scpEntries: [],
        staticArea: [{ name: 'stackDepth', value: String(activeFrames.length) }],
      },
    });
  }

  // Base case + unwind
  let acc = 1;
  for (let cur = 1; cur <= n; cur++) {
    const top = activeFrames[activeFrames.length - 1];
    if (cur === 1) {
      top.status = 'returning';
      top.slots.push({ name: 'return', type: 'primitive', value: '1' });
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 3,
        title: 'Base Case Reached: factorial(1) returns 1',
        explanation:
          'n <= 1 triggers the base case! factorial(1) returns 1 and its Stack frame is popped.',
        variables: { n: '1', returnVal: '1', stackDepth: String(activeFrames.length) },
        items: activeFrames.map((f) => ({
          label: 'Base',
          value: `${f.functionName} -> 1`,
          state: f.id === top.id ? 'found' : 'active',
        })),
        memory: {
          pcLine: 3,
          stackFrames: cloneFrames(),
          heapObjects: [],
          scpEntries: [],
          staticArea: [{ name: 'stackDepth', value: String(activeFrames.length) }],
        },
      });
      activeFrames.pop();
    } else {
      const sub = acc;
      acc = cur * sub;
      top.status = 'returning';
      top.slots.push(
        { name: 'sub', type: 'primitive', value: String(sub) },
        { name: 'return', type: 'primitive', value: String(acc) }
      );
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 5,
        title: `Unwind & Pop: factorial(${cur}) returns ${cur} * ${sub} = ${acc}`,
        explanation: `Caller factorial(${cur}) receives sub = ${sub}, computes ${cur} * ${sub} = ${acc}, and pops its Stack frame.`,
        variables: { n: String(cur), sub: String(sub), returnVal: String(acc) },
        items: activeFrames.map((f) => ({
          label: 'Unwind',
          value: `${f.functionName} -> ${acc}`,
          state: f.id === top.id ? 'found' : 'active',
        })),
        memory: {
          pcLine: 5,
          stackFrames: cloneFrames(),
          heapObjects: [],
          scpEntries: [],
          staticArea: [{ name: 'stackDepth', value: String(activeFrames.length) }],
        },
      });
      activeFrames.pop();
    }
  }

  return {
    id: 'recursion_stack',
    name: 'Recursion Call Stack',
    subtitle: 'Watch Stack frames push, wait, unwind, and pop with isolated locals',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Each recursive call pushes an independent Stack frame holding its own parameters and return address, then pops in LIFO order once the base case returns.',
      timeComplexity: 'O(n) recursive calls',
      spaceComplexity: 'O(n) Stack frames on the Call Stack',
      edgeCases: [
        'n = 0 or n = 1 hits the base case immediately with O(1) stack growth.',
        'Missing or unreachable base case causes StackOverflowError when the Stack Area fills up.',
      ],
      pitfalls: [
        'Forgetting that recursion consumes O(n) Stack memory even when zero Heap objects are allocated.',
      ],
    },
  };
}

function buildBinarySearchProgram(
  arrInput: number[],
  target: number
): VisualizerProgram {
  const arr = [...arrInput].sort((a, b) => a - b);
  const codeLines = [
    'function binarySearch(arr, target) {',
    '  let low = 0, high = arr.length - 1;',
    '  while (low <= high) {',
    '    const mid = Math.floor((low + high) / 2);',
    '    if (arr[mid] === target) return mid;',
    '    if (arr[mid] < target) low = mid + 1;',
    '    else high = mid - 1;',
    '  }',
    '  return -1;',
    '}',
  ];

  const steps: VisualizerStep[] = [];
  let low = 0;
  let high = arr.length - 1;
  let stepNumber = 0;

  const makeItems = (
    curLow: number,
    curHigh: number,
    curMid: number | null,
    foundIdx: number | null
  ) =>
    arr.map((v, i) => ({
      label: `[${i}]`,
      value: String(v),
      state: (foundIdx === i
        ? 'found'
        : curMid === i
          ? 'highlight'
          : i >= curLow && i <= curHigh
            ? 'active'
            : 'eliminated') as VisualizerStep['items'][number]['state'],
    }));

  const makeMemory = (
    pcLine: number,
    curLow: number,
    curHigh: number,
    curMid: number | null,
    result?: string
  ): MemorySnapshot => ({
    pcLine,
    stackFrames: [
      {
        id: 'bs-frame',
        functionName: 'binarySearch(arr, target)',
        status: result !== undefined ? 'returning' : 'active',
        returnAddress: 'main():1',
        slots: [
          { name: 'arr', type: 'reference', value: '-> 0x1A0', targetAddress: '0x1A0' },
          { name: 'target', type: 'primitive', value: String(target) },
          { name: 'low', type: 'primitive', value: String(curLow) },
          { name: 'high', type: 'primitive', value: String(curHigh) },
          {
            name: 'mid',
            type: 'primitive',
            value: curMid !== null ? String(curMid) : '-',
          },
          ...(result !== undefined
            ? [{ name: 'return', type: 'primitive' as const, value: result }]
            : []),
        ],
      },
    ],
    heapObjects: [
      {
        address: '0x1A0',
        typeLabel: `int[${arr.length}] Array`,
        valuePreview: `[${arr.join(', ')}]`,
        refCount: 1,
        state: 'active',
      },
    ],
    scpEntries: [],
    staticArea: [{ name: 'Algorithm', value: 'O(log n) Iterative' }],
  });

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Initialize Stack Pointers & Heap Array',
    explanation: `Stack frame binarySearch holds arr -> 0x1A0, low = 0, high = ${high}; the array itself lives on the Heap at 0x1A0.`,
    variables: { low: String(low), high: String(high), mid: '-', target: String(target) },
    items: makeItems(low, high, null, null),
    memory: makeMemory(1, low, high, null),
  });

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const val = arr[mid];

    steps.push({
      stepNumber: stepNumber++,
      activeLine: 3,
      title: `Compute Middle Index (mid = ${mid})`,
      explanation: `floor((${low} + ${high}) / 2) = ${mid}, reading Heap 0x1A0[${mid}] = ${val}.`,
      variables: {
        low: String(low),
        high: String(high),
        mid: String(mid),
        'arr[mid]': String(val),
        target: String(target),
      },
      items: makeItems(low, high, mid, null),
      memory: makeMemory(3, low, high, mid),
    });

    if (val === target) {
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 4,
        title: `Target Found at Index ${mid}`,
        explanation: `0x1A0[${mid}] equals target ${target}, so return ${mid} and pop Stack frame.`,
        variables: { low: String(low), high: String(high), mid: String(mid), result: String(mid) },
        items: makeItems(low, high, mid, mid),
        memory: makeMemory(4, low, high, mid, String(mid)),
      });
      return {
        id: 'binary_search',
        name: 'Binary Search',
        subtitle: 'Stack pointers narrowing a sorted Heap array in O(log n)',
        codeLines,
        steps,
        fullUnderstanding: {
          whyItWorks:
            'Because the array on the Heap is sorted in ascending order, comparing target with arr[mid] eliminates half the active range on each iteration while using only O(1) Stack variables.',
          timeComplexity: 'O(log n) — search window halves each iteration',
          spaceComplexity: 'O(1) — iterative low, high, mid live in a single Stack frame',
          edgeCases: [
            'Empty array ([]) returns -1 immediately because low (0) > high (-1).',
            'Single-element array ([8]) checks mid = 0 once.',
            'Target absent terminates when low > high.',
          ],
          pitfalls: [
            'Forgetting +1 or -1 when updating low = mid + 1 / high = mid - 1 causes infinite loops.',
            'Using while (low < high) misses single-element checks.',
          ],
        },
      };
    }

    if (val < target) {
      low = mid + 1;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 5,
        title: `Discard Left Half -> low = ${low}`,
        explanation: `Since ${val} < ${target}, update Stack local low = ${low}.`,
        variables: { low: String(low), high: String(high), mid: String(mid), decision: 'Right half' },
        items: makeItems(low, high, null, null),
        memory: makeMemory(5, low, high, mid),
      });
    } else {
      high = mid - 1;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 6,
        title: `Discard Right Half -> high = ${high}`,
        explanation: `Since ${val} > ${target}, update Stack local high = ${high}.`,
        variables: { low: String(low), high: String(high), mid: String(mid), decision: 'Left half' },
        items: makeItems(low, high, null, null),
        memory: makeMemory(6, low, high, mid),
      });
    }
  }

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: 'Target Not Present (-1)',
    explanation: `low (${low}) > high (${high}), so return -1.`,
    variables: { low: String(low), high: String(high), result: '-1' },
    items: makeItems(low, high, null, null),
    memory: makeMemory(8, low, high, null, '-1'),
  });

  return {
    id: 'binary_search',
    name: 'Binary Search',
    subtitle: 'Stack pointers narrowing a sorted Heap array in O(log n)',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Sorted order allows eliminating half the remaining range after every comparison with the middle element.',
      timeComplexity: 'O(log n)',
      spaceComplexity: 'O(1)',
      edgeCases: ['Empty array returns -1.', 'Target absent stops when low > high.'],
      pitfalls: ['Forgetting mid + 1 / mid - 1 updates can cause infinite loops.'],
    },
  };
}

function buildTwoSumProgram(nums: number[], target: number): VisualizerProgram {
  const codeLines = [
    'function twoSum(nums, target) {',
    '  const seen = new Map();',
    '  for (let i = 0; i < nums.length; i++) {',
    '    const need = target - nums[i];',
    '    if (seen.has(need)) return [seen.get(need), i];',
    '    seen.set(nums[i], i);',
    '  }',
    '  return [];',
    '}',
  ];

  const steps: VisualizerStep[] = [];
  const seen = new Map<number, number>();
  let stepNumber = 0;

  const mapAux = () =>
    Array.from(seen.entries()).map(([k, v]) => ({
      key: `val ${k}`,
      value: `idx ${v}`,
    }));

  const makeMemory = (
    pcLine: number,
    iVal: string,
    needVal: string,
    resultPair?: string
  ): MemorySnapshot => ({
    pcLine,
    stackFrames: [
      {
        id: 'twosum-frame',
        functionName: 'twoSum(nums, target)',
        status: resultPair ? 'returning' : 'active',
        returnAddress: 'main():1',
        slots: [
          { name: 'nums', type: 'reference', value: '-> 0x1A0', targetAddress: '0x1A0' },
          { name: 'seen', type: 'reference', value: '-> 0x2B4', targetAddress: '0x2B4' },
          { name: 'target', type: 'primitive', value: String(target) },
          { name: 'i', type: 'primitive', value: iVal },
          { name: 'need', type: 'primitive', value: needVal },
          ...(resultPair
            ? [{ name: 'return', type: 'reference' as const, value: '-> 0x3C8', targetAddress: '0x3C8' }]
            : []),
        ],
      },
    ],
    heapObjects: [
      {
        address: '0x1A0',
        typeLabel: `int[${nums.length}] nums`,
        valuePreview: `[${nums.join(', ')}]`,
        refCount: 1,
        state: 'live',
      },
      {
        address: '0x2B4',
        typeLabel: 'HashMap seen',
        valuePreview:
          seen.size === 0
            ? '{}'
            : `{ ${Array.from(seen.entries())
                .map(([k, v]) => `${k}: ${v}`)
                .join(', ')} }`,
        refCount: 1,
        state: 'active',
      },
      ...(resultPair
        ? [
            {
              address: '0x3C8',
              typeLabel: 'int[2] Result',
              valuePreview: resultPair,
              refCount: 1,
              state: 'active' as const,
            },
          ]
        : []),
    ],
    scpEntries: [],
    staticArea: [{ name: 'Strategy', value: 'HashMap O(n)' }],
  });

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Allocate HashMap on Heap (0x2B4)',
    explanation: 'Create seen = new Map() on the Heap at 0x2B4 and store its reference in Stack frame twoSum.',
    variables: { i: '-', target: String(target), mapSize: '0' },
    items: nums.map((v, i) => ({ label: `[${i}]`, value: String(v), state: 'default' })),
    auxItems: [],
    memory: makeMemory(1, '-', '-'),
  });

  for (let i = 0; i < nums.length; i++) {
    const cur = nums[i];
    const need = target - cur;

    steps.push({
      stepNumber: stepNumber++,
      activeLine: 3,
      title: `Visit nums[${i}] = ${cur}`,
      explanation: `Compute complement need = ${target} - ${cur} = ${need}.`,
      variables: { i: String(i), 'nums[i]': String(cur), need: String(need) },
      items: nums.map((v, idx) => ({
        label: `[${idx}]`,
        value: String(v),
        state: idx === i ? 'highlight' : idx < i ? 'active' : 'default',
      })),
      auxItems: mapAux(),
      memory: makeMemory(3, String(i), String(need)),
    });

    if (seen.has(need)) {
      const matchIdx = seen.get(need)!;
      const pair = `[${matchIdx}, ${i}]`;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 4,
        title: `Pair Found: ${pair}`,
        explanation: `Heap HashMap 0x2B4 contains ${need} at index ${matchIdx}. Allocate result ${pair} at 0x3C8 and return.`,
        variables: { i: String(i), need: String(need), result: pair },
        items: nums.map((v, idx) => ({
          label: `[${idx}]`,
          value: String(v),
          state: idx === matchIdx || idx === i ? 'found' : 'eliminated',
        })),
        auxItems: mapAux(),
        memory: makeMemory(4, String(i), String(need), pair),
      });

      return {
        id: 'two_sum',
        name: 'Two Sum (Hash Map)',
        subtitle: 'Single-pass Heap HashMap complement lookup in O(n)',
        codeLines,
        steps,
        fullUnderstanding: {
          whyItWorks:
            'Storing visited values in a Heap HashMap converts inner-loop scanning into O(1) complement lookups.',
          timeComplexity: 'O(n) — each element is inserted and queried at most once',
          spaceComplexity: 'O(n) — HashMap on Heap stores up to n entries',
          edgeCases: [
            'Duplicate values like [3, 3] with target 6 work because lookup runs before insertion.',
            'Negative numbers and zero work identically.',
          ],
          pitfalls: ['Inserting nums[i] before checking need causes self-pairing bugs.'],
        },
      };
    }

    seen.set(cur, i);
    steps.push({
      stepNumber: stepNumber++,
      activeLine: 5,
      title: `Store ${cur} -> index ${i} in Heap Map`,
      explanation: `${need} is not in 0x2B4 yet, so insert ${cur} -> ${i}.`,
      variables: { i: String(i), stored: `${cur} -> ${i}` },
      items: nums.map((v, idx) => ({
        label: `[${idx}]`,
        value: String(v),
        state: idx <= i ? 'active' : 'default',
      })),
      auxItems: mapAux(),
      memory: makeMemory(5, String(i), String(need)),
    });
  }

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 7,
    title: 'No Pair Found',
    explanation: 'Finished scanning the array with no matching complement.',
    variables: { result: '[]' },
    items: nums.map((v, i) => ({ label: `[${i}]`, value: String(v), state: 'eliminated' })),
    auxItems: mapAux(),
    memory: makeMemory(7, String(nums.length), '-', '[]'),
  });

  return {
    id: 'two_sum',
    name: 'Two Sum (Hash Map)',
    subtitle: 'Single-pass Heap HashMap complement lookup in O(n)',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks: 'A hash map converts inner-loop scanning into O(1) complement lookups.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      edgeCases: ['Duplicate values, negative numbers, or no valid pair.'],
      pitfalls: ['Checking after inserting causes self-pairing bugs.'],
    },
  };
}

function buildValidParenthesesProgram(inputStr: string): VisualizerProgram {
  const codeLines = [
    'function isValid(s) {',
    '  const stack = [];',
    '  const pair = { ")": "(", "]": "[", "}": "{" };',
    '  for (let i = 0; i < s.length; i++) {',
    '    const ch = s[i];',
    '    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);',
    '    else if (stack.pop() !== pair[ch]) return false;',
    '  }',
    '  return stack.length === 0;',
    '}',
  ];

  const chars = inputStr.split('');
  const pair: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  const steps: VisualizerStep[] = [];
  let stepNumber = 0;

  const stackAux = () =>
    stack.map((v, idx) => ({ key: `stack[${idx}]`, value: v }));

  const makeMemory = (pcLine: number, iVal: string, chVal: string): MemorySnapshot => ({
    pcLine,
    stackFrames: [
      {
        id: 'vp-frame',
        functionName: 'isValid(s)',
        status: 'active',
        returnAddress: 'main():1',
        slots: [
          { name: 's', type: 'reference', value: '-> 0xSCP1', targetAddress: '0xSCP1' },
          { name: 'stack', type: 'reference', value: '-> 0x2F0', targetAddress: '0x2F0' },
          { name: 'i', type: 'primitive', value: iVal },
          { name: 'ch', type: 'primitive', value: chVal },
        ],
      },
    ],
    heapObjects: [
      {
        address: '0x2F0',
        typeLabel: 'Stack<char> List',
        valuePreview: `[${stack.join(', ')}]`,
        refCount: 1,
        state: 'active',
      },
    ],
    scpEntries: [
      {
        address: '0xSCP1',
        literalValue: `"${inputStr}"`,
        refCount: 1,
        state: 'live',
      },
    ],
    staticArea: [{ name: 'pairMap', value: '")":"(", "]":"[", "}":"{"' }],
  });

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Initialize Heap Stack & SCP Input',
    explanation: 'String literal s lives in SCP (0xSCP1), while the dynamic stack list is allocated on the Heap (0x2F0).',
    variables: { i: '-', stack: '[]' },
    items: chars.map((c, idx) => ({ label: `[${idx}]`, value: c, state: 'default' })),
    auxItems: [],
    memory: makeMemory(1, '-', '-'),
  });

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 5,
        title: `Push Opening '${ch}' to Heap 0x2F0`,
        explanation: `ch = '${ch}' is an opening bracket, so push it onto Heap stack 0x2F0.`,
        variables: { i: String(i), ch, stack: `[${stack.join(', ')}]` },
        items: chars.map((c, idx) => ({
          label: `[${idx}]`,
          value: c,
          state: idx === i ? 'highlight' : idx < i ? 'active' : 'default',
        })),
        auxItems: stackAux(),
        memory: makeMemory(5, String(i), `'${ch}'`),
      });
    } else {
      const popped = stack.pop();
      const expected = pair[ch];
      if (popped !== expected) {
        steps.push({
          stepNumber: stepNumber++,
          activeLine: 6,
          title: `Mismatch at '${ch}' -> false`,
          explanation: `Expected '${expected ?? '?'}' from 0x2F0, got '${popped ?? 'empty'}'. Return false.`,
          variables: { i: String(i), ch, popped: popped ?? 'empty', result: 'false' },
          items: chars.map((c, idx) => ({
            label: `[${idx}]`,
            value: c,
            state: idx === i ? 'eliminated' : idx < i ? 'active' : 'default',
          })),
          auxItems: stackAux(),
          memory: makeMemory(6, String(i), `'${ch}'`),
        });

        return {
          id: 'valid_parentheses',
          name: 'Valid Parentheses (Stack)',
          subtitle: 'SCP string input paired with LIFO Heap stack validation',
          codeLines,
          steps,
          fullUnderstanding: {
            whyItWorks:
              'Nested brackets follow Last-In, First-Out (LIFO) order: the innermost unclosed opening bracket is always on top of the stack.',
            timeComplexity: 'O(n)',
            spaceComplexity: 'O(n) on Heap for stack storage',
            edgeCases: ['Empty string returns true.', 'Leading close bracket fails immediately.'],
            pitfalls: ['Counters alone fail on interleaved brackets like "([)]".'],
          },
        };
      }

      steps.push({
        stepNumber: stepNumber++,
        activeLine: 6,
        title: `Match '${popped}' with '${ch}'`,
        explanation: `Popped '${popped}' from 0x2F0 matches closing '${ch}'.`,
        variables: { i: String(i), ch, popped, stack: `[${stack.join(', ')}]` },
        items: chars.map((c, idx) => ({
          label: `[${idx}]`,
          value: c,
          state: idx === i ? 'found' : idx < i ? 'active' : 'default',
        })),
        auxItems: stackAux(),
        memory: makeMemory(6, String(i), `'${ch}'`),
      });
    }
  }

  const valid = stack.length === 0;
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: valid ? 'Valid: Stack Empty (true)' : 'Invalid: Unclosed Brackets (false)',
    explanation: valid
      ? 'All brackets matched and Heap 0x2F0 is empty, so return true.'
      : `Heap 0x2F0 still contains [${stack.join(', ')}], so return false.`,
    variables: { stack: `[${stack.join(', ')}]`, result: String(valid) },
    items: chars.map((c, idx) => ({
      label: `[${idx}]`,
      value: c,
      state: valid ? 'found' : 'eliminated',
    })),
    auxItems: stackAux(),
    memory: makeMemory(8, String(chars.length), '-'),
  });

  return {
    id: 'valid_parentheses',
    name: 'Valid Parentheses (Stack)',
    subtitle: 'SCP string input paired with LIFO Heap stack validation',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks: 'A stack enforces LIFO matching for nested pairs.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      edgeCases: ['Empty string, leading close bracket, unclosed brackets.'],
      pitfalls: ['Counters alone fail on "([)]".'],
    },
  };
}

export function buildVisualizerProgram(
  id: VisualizerAlgorithmId,
  options?: {
    arrayInput?: string;
    targetInput?: string;
    bracketInput?: string;
    literalInput?: string;
    depthInput?: string;
  }
): VisualizerProgram {
  if (id === 'memory_scp') {
    return buildMemoryScpProgram(options?.literalInput || 'algo');
  }

  if (id === 'recursion_stack') {
    return buildRecursionStackProgram(Number(options?.depthInput || '4'));
  }

  const parsedNums = (options?.arrayInput || '')
    .split(/[\s,]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .slice(0, 10);

  if (id === 'two_sum') {
    const nums = parsedNums.length >= 2 ? parsedNums : [2, 7, 11, 15];
    const target = Number.isFinite(Number(options?.targetInput))
      ? Number(options?.targetInput)
      : 9;
    return buildTwoSumProgram(nums, target);
  }

  if (id === 'valid_parentheses') {
    const raw = (options?.bracketInput || '{[()]}')
      .replace(/[^()[\]{}]/g, '')
      .slice(0, 12);
    return buildValidParenthesesProgram(raw || '{[()]}');
  }

  const nums =
    parsedNums.length > 0 ? parsedNums : [3, 8, 12, 17, 23, 31, 38, 42, 56];
  const target = Number.isFinite(Number(options?.targetInput))
    ? Number(options?.targetInput)
    : 31;
  return buildBinarySearchProgram(nums, target);
}

/* === Interactive Live Memory Sandbox === */
export interface SandboxState {
  nextHeapAddr: number;
  nextScpAddr: number;
  frames: StackFrame[];
  heap: HeapObject[];
  scp: ScpEntry[];
  staticArea: StaticEntry[];
  log: string[];
}

export function createInitialSandboxState(): SandboxState {
  return {
    nextHeapAddr: 0x100,
    nextScpAddr: 1,
    frames: [
      {
        id: 'main',
        functionName: 'main()',
        status: 'active',
        returnAddress: 'OS Exit',
        slots: [],
      },
    ],
    heap: [],
    scp: [],
    staticArea: [{ name: 'gcRuns', value: '0' }],
    log: ['main() pushed onto Call Stack. Use the interactive buttons to allocate memory!'],
  };
}

export function getSandboxMemorySnapshot(state: SandboxState): MemorySnapshot {
  const { heapObjects, scpEntries } = computeRefCounts(
    state.frames,
    state.heap,
    state.scp
  );
  return {
    pcLine: 0,
    stackFrames: state.frames,
    heapObjects,
    scpEntries,
    staticArea: state.staticArea,
  };
}

export function sandboxPushFrame(
  state: SandboxState,
  fnName: string
): SandboxState {
  const cleanName = fnName.trim() || `helper${state.frames.length}()`;
  const prevTop = state.frames[state.frames.length - 1];
  const updatedFrames: StackFrame[] = state.frames.map((f) => ({
    ...f,
    status: 'waiting',
  }));
  updatedFrames.push({
    id: `frame-${Date.now()}-${state.frames.length}`,
    functionName: cleanName.endsWith(')') ? cleanName : `${cleanName}()`,
    status: 'active',
    returnAddress: prevTop ? `${prevTop.functionName}:ret` : 'OS Exit',
    slots: [],
  });
  return {
    ...state,
    frames: updatedFrames,
    log: [...state.log, `Pushed Stack frame ${cleanName}.`].slice(-6),
  };
}

export function sandboxPopFrame(state: SandboxState): SandboxState {
  if (state.frames.length <= 1) {
    return {
      ...state,
      log: [...state.log, 'Cannot pop root main() frame.'].slice(-6),
    };
  }
  const popped = state.frames[state.frames.length - 1];
  const remaining = state.frames.slice(0, -1).map((f, idx, arr) => ({
    ...f,
    status: idx === arr.length - 1 ? ('active' as const) : ('waiting' as const),
  }));
  return {
    ...state,
    frames: remaining,
    log: [
      ...state.log,
      `Popped ${popped.functionName}; any unreferenced Heap objects are now GC-eligible.`,
    ].slice(-6),
  };
}

export function sandboxAllocStringLiteral(
  state: SandboxState,
  varName: string,
  literal: string
): SandboxState {
  const cleanVar = varName.trim() || `str${state.frames[state.frames.length - 1].slots.length + 1}`;
  const cleanLit = literal.trim() || 'hello';
  const existing = state.scp.find((e) => e.literalValue === `"${cleanLit}"`);

  let nextScp = state.scp;
  let nextScpAddr = state.nextScpAddr;
  let addr: string;

  if (existing) {
    addr = existing.address;
  } else {
    addr = `0xSCP${nextScpAddr}`;
    nextScpAddr += 1;
    nextScp = [
      ...state.scp,
      { address: addr, literalValue: `"${cleanLit}"`, refCount: 1, state: 'active' },
    ];
  }

  const frames = state.frames.map((f, idx) => {
    if (idx !== state.frames.length - 1) return f;
    const filtered = f.slots.filter((s) => s.name !== cleanVar);
    return {
      ...f,
      slots: [
        ...filtered,
        { name: cleanVar, type: 'reference' as const, value: `-> ${addr}`, targetAddress: addr },
      ],
    };
  });

  return {
    ...state,
    nextScpAddr,
    scp: nextScp,
    frames,
    log: [
      ...state.log,
      existing
        ? `String "${cleanLit}" hit SCP at ${addr}; ${cleanVar} reuses it!`
        : `String "${cleanLit}" allocated in SCP at ${addr}; ${cleanVar} points to it.`,
    ].slice(-6),
  };
}

export function sandboxAllocHeapObject(
  state: SandboxState,
  varName: string,
  typeLabel: string,
  valuePreview: string,
  isNewString = false
): SandboxState {
  const cleanVar =
    varName.trim() || `ref${state.frames[state.frames.length - 1].slots.length + 1}`;
  const addr = `0xH${state.nextHeapAddr.toString(16).toUpperCase()}`;

  let nextScp = state.scp;
  let nextScpAddr = state.nextScpAddr;
  let scpLink: string | undefined;

  if (isNewString) {
    const litVal = `"${valuePreview.replace(/^"|"$/g, '') || 'hello'}"`;
    const existing = state.scp.find((e) => e.literalValue === litVal);
    if (existing) {
      scpLink = existing.address;
    } else {
      scpLink = `0xSCP${nextScpAddr}`;
      nextScpAddr += 1;
      nextScp = [
        ...state.scp,
        { address: scpLink, literalValue: litVal, refCount: 1, state: 'live' },
      ];
    }
  }

  const newObj: HeapObject = {
    address: addr,
    typeLabel,
    valuePreview,
    refCount: 1,
    scpLink,
    state: 'active',
  };

  const frames = state.frames.map((f, idx) => {
    if (idx !== state.frames.length - 1) return f;
    const filtered = f.slots.filter((s) => s.name !== cleanVar);
    return {
      ...f,
      slots: [
        ...filtered,
        { name: cleanVar, type: 'reference' as const, value: `-> ${addr}`, targetAddress: addr },
      ],
    };
  });

  return {
    ...state,
    nextHeapAddr: state.nextHeapAddr + 16,
    nextScpAddr,
    scp: nextScp,
    heap: [...state.heap, newObj],
    frames,
    log: [
      ...state.log,
      `Allocated ${typeLabel} at Heap ${addr}; ${cleanVar} -> ${addr}.`,
    ].slice(-6),
  };
}

export function sandboxNullifyRef(
  state: SandboxState,
  varName: string
): SandboxState {
  const frames = state.frames.map((f, idx) => {
    if (idx !== state.frames.length - 1) return f;
    return {
      ...f,
      slots: f.slots.map((s) =>
        s.name === varName
          ? { name: s.name, type: 'primitive' as const, value: 'null' }
          : s
      ),
    };
  });

  return {
    ...state,
    frames,
    log: [...state.log, `Set ${varName} = null on active Stack frame.`].slice(-6),
  };
}

export function sandboxRunGc(state: SandboxState): SandboxState {
  const { heapObjects } = computeRefCounts(state.frames, state.heap, state.scp);
  const liveHeap = heapObjects.filter((o) => o.refCount > 0);
  const sweptCount = heapObjects.length - liveHeap.length;
  const currentGc = Number(state.staticArea[0]?.value || '0') + 1;

  return {
    ...state,
    heap: liveHeap,
    staticArea: [{ name: 'gcRuns', value: String(currentGc) }],
    log: [
      ...state.log,
      `Garbage Collector swept ${sweptCount} unreachable Heap object(s).`,
    ].slice(-6),
  };
}
