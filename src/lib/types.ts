export type TutorMode = 'binary_search' | 'general_coding';

export type ThemeMode = 'light' | 'black';

export type AccentColor = 'indigo' | 'emerald' | 'violet' | 'sunset' | 'cyan';

export type BgComboId =
  | 'ocean'
  | 'aurora'
  | 'mint'
  | 'sunset'
  | 'neon'
  | 'clean';

export interface CustomColorSettings {
  bgCombo: BgComboId;
  sidebarBg: string;
  practiceBg: string;
  tutorBg: string;
  visualizerBg: string;
  textColor: string;
  headingColor: string;
  accentColor: string;
}

export type VisualizerAlgorithmId =
  | 'memory_scp'
  | 'recursion_stack'
  | 'binary_search'
  | 'two_sum'
  | 'valid_parentheses';

export interface StackSlot {
  name: string;
  type: 'primitive' | 'reference';
  typeLabel?: string; // e.g., 'String ref', 'A ref', 'int'
  value: string;
  targetAddress?: string; // e.g., HEAP@401 or SCP@101
}

export interface StackFrame {
  id: string;
  functionName: string;
  status: 'active' | 'waiting' | 'returning';
  returnAddress: string;
  slots: StackSlot[];
}

export interface HeapObject {
  address: string;
  typeLabel: string;
  valuePreview: string;
  refCount: number;
  scpLink?: string;
  state: 'live' | 'active' | 'gc_eligible';
}

export interface ScpEntry {
  address: string;
  literalValue: string;
  refCount: number;
  state: 'live' | 'active';
}

export interface StaticEntry {
  name: string;
  value: string;
}

export interface MemorySnapshot {
  pcLine: number;
  stackFrames: StackFrame[];
  heapObjects: HeapObject[];
  scpEntries: ScpEntry[];
  staticArea: StaticEntry[];
}

export interface VisualizerStep {
  stepNumber: number;
  activeLine: number;
  title: string;
  explanation: string;
  variables: Record<string, string>;
  consoleOutput?: string[];
  items: Array<{
    label: string;
    value: string;
    state: 'default' | 'active' | 'highlight' | 'found' | 'eliminated';
  }>;
  auxItems?: Array<{ key: string; value: string }>;
  memory: MemorySnapshot;
}

export interface VisualizerProgram {
  id: VisualizerAlgorithmId;
  name: string;
  subtitle: string;
  codeLines: readonly string[];
  steps: VisualizerStep[];
  fullUnderstanding: {
    whyItWorks: string;
    timeComplexity: string;
    spaceComplexity: string;
    edgeCases: readonly string[];
    pitfalls: readonly string[];
  };
}

export type AssistantActionTarget =
  | 'tab:tutor'
  | 'tab:visualizer'
  | 'tab:reviews'
  | 'mode:binary_search'
  | 'mode:general_coding'
  | 'theme:toggle'
  | 'panel:colors';

export interface AppFeatureEntry {
  id: string;
  title: string;
  keywords: readonly string[];
  description: string;
  howToUse: string;
  actionLabel?: string;
  actionTarget?: AssistantActionTarget;
}

export type UnderstandingLabel =
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started';

export type GapCategory =
  | 'none'
  | 'linear_scan_misconception'
  | 'missing_initial_bounds'
  | 'mid_calculation_error'
  | 'boundary_update_error'
  | 'incomplete_trace'
  | 'termination_or_index_error'
  | 'problem_decomposition_gap'
  | 'edge_case_or_constraint_gap'
  | 'complexity_or_efficiency_gap'
  | 'syntax_or_logic_bug'
  | 'off_topic_or_non_attempt';

export type TutorAction =
  | 'accept_correct'
  | 'clarify'
  | 'hint_1'
  | 'hint_2'
  | 'redirect'
  | 'show_solution';

export type Classification =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'missing_info'
  | 'off_topic'
  | 'injection'
  | 'show_solution';

export interface TutorModelResponse {
  action: TutorAction;
  classification: Classification;
  gapCategory: GapCategory;
  learnerMessage: string;
  evidence: string;
  nextStepHint: string;
  workedSolution?: string;
}

export interface TutorMessage {
  id: string;
  role: 'learner' | 'tutor';
  text: string;
  turnNumber: number;
  actionType?: TutorAction;
  isFallback?: boolean;
}

export type RunOutcome =
  | null
  | 'solved_no_hints'
  | 'solved_with_hints'
  | 'revealed_solution_request'
  | 'revealed_after_turn_3';

export interface RunState {
  mode: TutorMode;
  problemPrompt: string;
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  status: 'active' | 'completed';
  outcome: RunOutcome;
  understandingLabel: UnderstandingLabel | null;
  observedGap: GapCategory;
  summaryEvidence: string;
  nextStep: string;
  workedSolutionShown: boolean;
  workedSolutionText: string;
  messages: TutorMessage[];
  usedFallback: boolean;
}

export interface ReplayStep {
  stepIndex: number;
  title: string;
  low: number;
  high: number;
  mid: number | null;
  midValue: number | null;
  decision: string;
  inspectionsSoFar: number;
  found: boolean;
}

export interface AnonymousRunRecord {
  id: string;
  localDate: string; // YYYY-MM-DD in learner's local timezone
  understandingLabel: UnderstandingLabel;
  hintCount: number;
  gapCategory: GapCategory;
}

export interface ReviewSummary {
  periodName: 'Weekly' | 'Monthly';
  periodRangeLabel: string;
  totalRuns: number;
  counts: Record<UnderstandingLabel, number>;
  mostCommonGap: GapCategory | null;
  nextStep: string;
  hasEnoughHistory: boolean;
}

export interface TutorApiRequest {
  mode: TutorMode;
  problemPrompt?: string;
  learnerInput: string;
  requestType: 'submission' | 'show_solution';
  state: Pick<
    RunState,
    'turnCount' | 'hintCount' | 'clarificationUsed' | 'status' | 'messages'
  >;
}

export interface TutorApiResponse {
  nextState: RunState;
  isFallback: boolean;
  fallbackReason?: string;
}
