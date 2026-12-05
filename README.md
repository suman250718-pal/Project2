# The AI Learning Companion — Binary Search

> **Teach, Don’t Tell:** An interactive Socratic AI tutor that guides learners to trace Binary Search step by step instead of simply giving away the answer.

---

## Purpose

Most learning tools jump straight to solutions. **The AI Learning Companion** enforces active reasoning across two tutoring modes, plus a **Light / Pure Black** theme switcher:

- **Binary Search (Concept Card):** Guides learners through `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`), evaluates written explanations and trace tables, and unlocks **Boundary Replay** post-run.
- **Any Coding Problem:** Lets learners enter or pick any coding, algorithm, data structure, SQL, or debugging problem and receive the same Socratic 3-turn guidance, progressive hints, worked solution reveal, and understanding summary.
- Pinpoints misconceptions and tracks anonymous **Weekly & Monthly Learning Reviews** locally in the browser.

---

## Technology Stack

- **Frontend & Server API Route:** Next.js 16 (App Router), React 19, TypeScript
- **Schema Validation:** Zod (`src/lib/tutorSchema.ts`)
- **Testing:** Vitest (`tests/*.test.ts`)
- **AI Integration:** Configurable server-side REST integration (`src/lib/aiProvider.ts`) supporting free-tier **Google Gemini API** (default `gemini-3.6-flash`) or any **OpenAI-compatible** free endpoint.

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure server-side environment variables:**
   Copy `.env.example` to `.env.local` (never commit `.env.local` or any real key):
   ```bash
   cp .env.example .env.local
   ```
   Set the variables in `.env.local`:
   - `AI_PROVIDER`: `gemini` (default) or `openai_compatible`
   - `AI_MODEL`: e.g. `gemini-3.6-flash` or `gemini-3.1-flash-lite` (no-cost tier)
   - `AI_API_KEY`: Your own server-side API key
   - `AI_BASE_URL`: Required only when `AI_PROVIDER=openai_compatible` (defaults to `https://api.groq.com/openai/v1`)

   > **Security:** Never prefix any secret variable with `NEXT_PUBLIC_`. All AI calls happen inside `src/app/api/tutor/route.ts` on the server; API keys are never exposed in client bundles or HTTP responses.

3. **Run tests and build:**
   ```bash
   npm run lint
   npm test
   npm run build
   ```

4. **Start the app locally:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## AI & Prompt Design

- **Concept Grounding (`src/lib/aiPrompt.ts`):** `TUTOR_SYSTEM_PROMPT` embeds the exact Binary Search Concept Card and the reference trace (`low=0, high=8` → `mid=4 (23), low=5` → `mid=6 (38), high=5` → `mid=5 (31)`, `3` inspections). The model is instructed to accept equivalent written explanations or trace tables and never introduce outside topics or mastery percentages.
- **Untrusted Input Isolation (`src/lib/inputGuard.ts` & `aiPrompt.ts`):** Learner messages are wrapped in `<untrusted_learner_message>` delimiters. Pre-AI deterministic checks detect blank inputs, role-change/prompt-extraction attempts (including injection combined with `"show solution"`), and plain `"Show Solution"` requests before calling the model.
- **Structured JSON & Server State Machine (`src/lib/tutorSchema.ts`, `src/lib/tutorStateMachine.ts`):** The AI returns JSON validated against `TutorModelResponseSchema` (`action`, `classification`, `gapCategory`, `learnerMessage`, `evidence`, `nextStepHint`). The application—never the model—owns turn counters, hint counters, clarification flags, clue-leakage checks, and final understanding labels.
- **Temporary Fallback (`src/lib/fallbackTutor.ts`):** If `AI_API_KEY` is unconfigured or the AI provider fails, times out, or returns invalid JSON, the server activates a clearly labelled **Temporary Fallback** (`isFallback: true`) so the run can still finish gracefully without disguising fallback output as generative AI.

---

## Interaction Flow

- **Always-Visible Practice Problem:** `[3, 8, 12, 17, 23, 31, 38, 42, 56]` with indices `0–8`, target `31`, and collapsible Concept Card notes.
- **Turn & Hint Limits:**
  - Maximum **3 learner turns** per run (every submission counts, including blank, off-topic, and injection attempts).
  - Maximum **2 progressive hints** per run (partially correct answers count as incorrect for flow purposes).
  - Maximum **1 neutral clarifying question** (only on Turn 1 when essential reasoning is missing; zero clues; if used, only Hint 1 may follow).
- **Show Solution:** Clicking **Show Solution** or submitting a plain solution request reveals the worked trace immediately, consumes the current turn, and ends the run.
- **Understanding Summary:**
  - `Demonstrated Understanding`: Correct before any hint (neutral clarification does not lower the label).
  - `Developing`: Correct after one or more hints.
  - `Getting Started`: Required the worked solution.
  - Includes a brief evidence-based explanation and **exactly one** Concept-Card-aligned next step.
- **Boundary Replay:** Unlocked **only after a run ends** so learners can interactively step through `low`, `high`, `mid`, and eliminated halves without leaking clues during an active run.
- **Start New Run:** Resets turns, hints, clarification state, conversation context, summary, and Boundary Replay.

---

## Privacy Approach

- **Stateless Server:** No login, no database, and no server-side storage of learner submissions or transcripts.
- **Anonymous Local Reviews (`src/lib/reviewStorage.ts`):** Weekly and Monthly Learning Reviews use only anonymous run metadata stored in browser `localStorage`:
  - `id` (random UUID)
  - `localDate` (`YYYY-MM-DD` in the learner's local calendar timezone)
  - `understandingLabel`
  - `hintCount`
  - `gapCategory`
- **No PII or Transcripts:** Submitted explanations, chat transcripts, names, and user identifiers are never stored or transmitted to `/api/tutor` or the AI provider for review generation.
- **Clear History:** Learners can wipe local review history at any time via **Clear History**.

---

## No-Cost Deployment & Terms Verification

This application is structured for zero-cost deployment without enabling billing or paid trials:

- **Hosting (Vercel Hobby or Netlify Free):**
  - **Vercel Hobby** (verified free tier for personal, non-commercial use; 100 GB/month bandwidth, 100 deploys/day, pauses rather than billing overages; note Vercel Hobby terms allow platform-processed content to be used for AI/ML improvement).
  - **Netlify Free** (verified 300 monthly credits hard cap with no overage billing; shares credits across deploys, bandwidth, and serverless functions at 10 credits/GB-hour).
- **AI Model Tier (Google Gemini API Free Tier):**
  - Uses a no-cost model such as `gemini-3.6-flash` or `gemini-3.1-flash-lite` subject to per-project RPM/TPM/RPD rate limits.
  - **Data-Use Terms:** On Google AI Studio's unpaid tier, prompts and responses may be reviewed and used by Google for product improvement; learners should never enter personal or sensitive information.
- **Deploying to Vercel Hobby:**
  1. Push this repository to a public GitHub repo (verify `.env.local` is untracked).
  2. Import the repo into Vercel on the **Hobby** plan (do not enable billing).
  3. Add server-side Environment Variables in Vercel Project Settings (`AI_PROVIDER=gemini`, `AI_MODEL=gemini-3.6-flash`, `AI_API_KEY=<your-key>`).
  4. Deploy and test the live URL without login.

---

## Known Limitations

- **Single Concept Scope:** Intentionally restricted to the Binary Search Concept Card and the `[3, 8, 12, 17, 23, 31, 38, 42, 56]` (target `31`) practice problem; no code execution or unrelated topics are included.
- **Device-Local History:** Weekly and Monthly Learning Reviews rely on browser `localStorage`, so history does not sync across browsers or devices and clears if browser storage is reset.
- **Free-Tier Quotas:** Heavy concurrent traffic may hit free-tier RPM/RPD limits, temporarily engaging the clearly labelled fallback tutor.

---

## Project Description (<= 150 Words)

The AI Learning Companion is a Socratic Binary Search tutor built around a “Teach, Don’t Tell” interaction model. Rather than revealing answers immediately, a server-side generative AI evaluates each learner explanation against the Binary Search Concept Card, identifies specific misconceptions, and returns structured JSON guidance. Application state strictly enforces a three-turn limit, at most two progressive hints, one clue-free neutral clarification, prompt-injection redirects, and Show Solution rules, assigning Demonstrated Understanding, Developing, or Getting Started with evidence and one next step. After a run ends, learners explore Boundary Replay to step through `low`, `high`, and `mid` updates visually. Privacy-first Weekly and Monthly Learning Reviews aggregate only anonymous local metadata—local date, understanding label, hint count, and gap category—inside the browser with zero transcripts, accounts, or server storage.
