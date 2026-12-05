import type { AppFeatureEntry } from './types';

export const APP_FEATURE_CATALOG: readonly AppFeatureEntry[] = [
  {
    id: 'binary-search-tutor',
    title: 'Binary Search Socratic Tutor',
    keywords: ['binary search', 'concept card', 'tutor', 'hints', 'turns', 'trace'],
    description:
      'Guides you step-by-step through Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] (target 31) with a 3-turn limit, up to 2 progressive hints, 1 neutral clarification, and understanding labels.',
    howToUse:
      'Select "Binary Search (Concept Card)" in the Practice Tutor tab or sidebar, write your trace, and submit.',
    actionLabel: 'Open Binary Search Tutor',
    actionTarget: 'mode:binary_search',
  },
  {
    id: 'general-coding-tutor',
    title: 'Any Coding Problem Tutor',
    keywords: ['any coding', 'coding problem', 'python', 'javascript', 'sql', 'recursion', 'two sum', 'debug', 'general'],
    description:
      'Socratic tutoring for any coding, algorithm, data structure, SQL, or debugging question. Includes sample prompts, language focus chips, and a local pseudocode scratchpad.',
    howToUse:
      'Switch to "Any Coding Problem", pick a sample or paste your own problem, and submit your reasoning.',
    actionLabel: 'Open Any Coding Problem',
    actionTarget: 'mode:general_coding',
  },
  {
    id: 'code-visualizer',
    title: 'Interactive Code Visualizer & Full Understanding',
    keywords: ['visualizer', 'code visualizer', 'step', 'variables', 'animate', 'complexity', 'full understanding', 'pitfalls', 'edge cases', 'bubble sort', 'two sum', 'parentheses'],
    description:
      'Interactive line-by-line code execution visualizer for Binary Search, Two Sum, Valid Parentheses, and Bubble Sort with custom inputs, live variable state, speed control, and a Full Understanding breakdown (why it works, complexity, edge cases, pitfalls).',
    howToUse:
      'Open the "Code Visualizer" tab, choose an algorithm or edit inputs, and click Auto-Play or Step Next.',
    actionLabel: 'Open Code Visualizer',
    actionTarget: 'tab:visualizer',
  },
  {
    id: 'boundary-replay',
    title: 'Boundary Replay',
    keywords: ['boundary replay', 'replay', 'low', 'high', 'mid', 'animation'],
    description:
      'Post-run interactive replay for Binary Search that lets you step or auto-play through low, high, and mid boundary updates after a run completes.',
    howToUse:
      'Finish any Binary Search tutoring run (or click Show Solution) to unlock Boundary Replay below the Understanding Summary.',
    actionLabel: 'Go to Practice Tutor',
    actionTarget: 'tab:tutor',
  },
  {
    id: 'color-studio',
    title: 'Manual Panel Colors, Text Colors & Background Studio',
    keywords: ['color', 'colors', 'panel', 'text color', 'background', 'gradient', 'customize', 'studio', 'palette'],
    description:
      'Apply custom colors manually to individual panels (Sidebar, Practice, Tutor Chat, Visualizer), change heading/body text colors, pick accent colors, and choose multi-color background combinations.',
    howToUse:
      'Open the "Color Studio" section in the left sidebar dashboard (or tap ☰ Menu on mobile) to pick panel, text, and background colors.',
    actionLabel: 'Open Color Studio',
    actionTarget: 'panel:colors',
  },
  {
    id: 'theme-switcher',
    title: 'Sun / Moon Bright & Dark Theme Button',
    keywords: ['dark', 'black', 'white', 'bright', 'light', 'theme', 'sun', 'moon', 'mode'],
    description:
      'Instantly switch between Bright White mode (Sun icon) and Pure Black Dark mode (Moon icon) from the header or sidebar.',
    howToUse:
      'Click the Sun/Moon icon button in the top-right header or in the sidebar.',
    actionLabel: 'Toggle Sun / Moon Theme',
    actionTarget: 'theme:toggle',
  },
  {
    id: 'learning-reviews',
    title: 'Weekly & Monthly Learning Reviews',
    keywords: ['review', 'reviews', 'weekly', 'monthly', 'progress', 'history', 'privacy', 'clear history', 'gap'],
    description:
      'Privacy-first local calendar summaries showing counts by understanding label, most common observed gap, recent anonymous runs, one next step, and Clear History.',
    howToUse:
      'Open the "Learning Reviews" tab from the top header or sidebar.',
    actionLabel: 'Open Learning Reviews',
    actionTarget: 'tab:reviews',
  },
  {
    id: 'interview-prep',
    title: 'Interview Questions, Edge Cases & LeetCode / GFG',
    keywords: ['interview', 'edge', 'corner', 'leetcode', 'gfg', 'geeksforgeeks', 'follow up', 'practice problems'],
    description:
      'Question-matched panel featuring interview follow-ups with revealable hints, interactive edge and corner case checklists, and direct LeetCode & GeeksforGeeks practice links.',
    howToUse:
      'Scroll below the Tutor Session or Code Visualizer to explore Interview Questions, Edge & Corner Cases, and LeetCode & GFG cards.',
    actionLabel: 'Open Practice Tutor',
    actionTarget: 'tab:tutor',
  },
];

export function searchAppFeatures(query: string): AppFeatureEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...APP_FEATURE_CATALOG];

  const words = q.split(/\s+/).filter(Boolean);
  const scored = APP_FEATURE_CATALOG.map((entry) => {
    const haystack = `${entry.title} ${entry.keywords.join(' ')} ${entry.description}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (haystack.includes(w)) score += 2;
      if (entry.keywords.some((k) => k.includes(w))) score += 3;
    }
    return { entry, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.length > 0 ? scored.map((s) => s.entry) : [...APP_FEATURE_CATALOG.slice(0, 3)];
}
