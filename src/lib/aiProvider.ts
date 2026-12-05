import {
  buildGeneralShowSolutionPrompt,
  buildTutorUserPrompt,
  getSystemPromptForMode,
} from './aiPrompt';
import { runFallbackTutor } from './fallbackTutor';
import { TutorModelResponseSchema } from './tutorSchema';
import type { TutorMessage, TutorMode, TutorModelResponse } from './types';

export interface AiCallResult {
  response: TutorModelResponse;
  isFallback: boolean;
  fallbackReason?: string;
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';
const DEFAULT_OPENAI_COMPAT_MODEL = 'llama-3.1-8b-instant';
const REQUEST_TIMEOUT_MS = 12000;

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fenced) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseAndValidateModelOutput(
  rawText: string
): TutorModelResponse {
  const jsonText = extractJsonText(rawText);
  const parsed: unknown = JSON.parse(jsonText);
  return TutorModelResponseSchema.parse(parsed);
}

async function callGeminiProvider(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  signal: AbortSignal;
}): Promise<string> {
  const { apiKey, model, systemPrompt, userPrompt, signal } = params;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text || typeof text !== 'string') {
    throw new Error('Gemini API returned empty content');
  }
  return text;
}

async function callOpenAiCompatibleProvider(params: {
  apiKey: string;
  model: string;
  baseUrl: string;
  systemPrompt: string;
  userPrompt: string;
  signal: AbortSignal;
}): Promise<string> {
  const { apiKey, model, baseUrl, systemPrompt, userPrompt, signal } = params;
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const endpoint = cleanBase.endsWith('/chat/completions')
    ? cleanBase
    : `${cleanBase}/chat/completions`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal,
  });

  if (!res.ok) {
    throw new Error(`Provider API HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string;
      };
    }>;
  };

  const text = data.choices?.[0]?.message?.content;
  if (!text || typeof text !== 'string') {
    throw new Error('Provider returned empty content');
  }
  return text;
}

async function invokeConfiguredModel(
  systemPrompt: string,
  userPrompt: string
): Promise<TutorModelResponse> {
  const provider = (process.env.AI_PROVIDER || 'gemini').trim().toLowerCase();
  const apiKey = (process.env.AI_API_KEY || '').trim();
  const model = (
    process.env.AI_MODEL ||
    (provider === 'openai_compatible'
      ? DEFAULT_OPENAI_COMPAT_MODEL
      : DEFAULT_GEMINI_MODEL)
  ).trim();
  const baseUrl = (
    process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1'
  ).trim();

  if (!apiKey) {
    throw new Error('AI_API_KEY is not configured on the server.');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const rawText =
      provider === 'openai_compatible'
        ? await callOpenAiCompatibleProvider({
            apiKey,
            model,
            baseUrl,
            systemPrompt,
            userPrompt,
            signal: controller.signal,
          })
        : await callGeminiProvider({
            apiKey,
            model,
            systemPrompt,
            userPrompt,
            signal: controller.signal,
          });

    return parseAndValidateModelOutput(rawText);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function requestTutorEvaluation(params: {
  mode?: TutorMode;
  problemPrompt?: string;
  learnerInput: string;
  nextTurn: number;
  hintCount: number;
  clarificationUsed: boolean;
  priorMessages: readonly TutorMessage[];
}): Promise<AiCallResult> {
  const mode = params.mode ?? 'binary_search';
  const systemPrompt = getSystemPromptForMode(mode);
  const userPrompt = buildTutorUserPrompt({
    mode,
    problemPrompt: params.problemPrompt,
    nextTurn: params.nextTurn,
    hintCount: params.hintCount,
    clarificationUsed: params.clarificationUsed,
    priorMessages: params.priorMessages,
    learnerInput: params.learnerInput,
  });

  try {
    const validated = await invokeConfiguredModel(systemPrompt, userPrompt);
    return {
      response: validated,
      isFallback: false,
    };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'AI provider request failed';
    return {
      response: runFallbackTutor(params),
      isFallback: true,
      fallbackReason: reason.includes('AI_API_KEY')
        ? reason
        : `Temporary fallback active (${reason}).`,
    };
  }
}

export async function requestGeneralShowSolution(
  problemPrompt: string
): Promise<{ solutionText: string; isFallback: boolean; fallbackReason?: string }> {
  try {
    const systemPrompt = getSystemPromptForMode('general_coding');
    const userPrompt = buildGeneralShowSolutionPrompt(problemPrompt);
    const validated = await invokeConfiguredModel(systemPrompt, userPrompt);
    return {
      solutionText: validated.workedSolution || validated.learnerMessage,
      isFallback: false,
    };
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'AI provider request failed';
    const fallback = runFallbackTutor({
      mode: 'general_coding',
      problemPrompt,
      learnerInput: 'show solution',
      nextTurn: 1,
      hintCount: 0,
      clarificationUsed: false,
    });
    return {
      solutionText: fallback.workedSolution || fallback.learnerMessage,
      isFallback: true,
      fallbackReason: reason.includes('AI_API_KEY')
        ? reason
        : `Temporary fallback active (${reason}).`,
    };
  }
}
