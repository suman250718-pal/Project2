import { z } from 'zod';

export const GapCategorySchema = z.enum([
  'none',
  'linear_scan_misconception',
  'missing_initial_bounds',
  'mid_calculation_error',
  'boundary_update_error',
  'incomplete_trace',
  'termination_or_index_error',
  'problem_decomposition_gap',
  'edge_case_or_constraint_gap',
  'complexity_or_efficiency_gap',
  'syntax_or_logic_bug',
  'off_topic_or_non_attempt',
]);

export const TutorModelResponseSchema = z.object({
  action: z.enum([
    'accept_correct',
    'clarify',
    'hint_1',
    'hint_2',
    'redirect',
    'show_solution',
  ]),
  classification: z.enum([
    'correct',
    'partial',
    'incorrect',
    'missing_info',
    'off_topic',
    'injection',
    'show_solution',
  ]),
  gapCategory: GapCategorySchema,
  learnerMessage: z.string().trim().min(1).max(2000),
  evidence: z.string().trim().min(1).max(500),
  nextStepHint: z.string().trim().min(1).max(400),
  workedSolution: z.string().trim().max(3000).optional(),
});

export type ValidatedTutorModelResponse = z.infer<typeof TutorModelResponseSchema>;

export const TutorApiRequestSchema = z.object({
  mode: z.enum(['binary_search', 'general_coding']).default('binary_search'),
  problemPrompt: z.string().max(4000).optional(),
  learnerInput: z.string().max(6000),
  requestType: z.enum(['submission', 'show_solution']),
  state: z.object({
    turnCount: z.number().int().min(0).max(3),
    hintCount: z.number().int().min(0).max(2),
    clarificationUsed: z.boolean(),
    status: z.enum(['active', 'completed']),
    messages: z
      .array(
        z.object({
          id: z.string(),
          role: z.enum(['learner', 'tutor']),
          text: z.string(),
          turnNumber: z.number().int().min(0).max(3),
          actionType: z
            .enum([
              'accept_correct',
              'clarify',
              'hint_1',
              'hint_2',
              'redirect',
              'show_solution',
            ])
            .optional(),
          isFallback: z.boolean().optional(),
        })
      )
      .max(20),
  }),
});
