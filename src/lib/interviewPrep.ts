export interface PracticePlatformProblem {
  platform: 'LeetCode' | 'GFG';
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Concept';
  url: string;
  whyRelated: string;
}

export interface InterviewQuestionItem {
  question: string;
  hint: string;
}

export interface InterviewPrepPack {
  topicTitle: string;
  interviewQuestions: InterviewQuestionItem[];
  edgeAndCornerCases: string[];
  relatedProblems: PracticePlatformProblem[];
}

const BINARY_SEARCH_PACK: InterviewPrepPack = {
  topicTitle: 'Binary Search & Sorted Boundaries',
  interviewQuestions: [
    {
      question:
        'Why should you write mid = low + Math.floor((high - low) / 2) instead of Math.floor((low + high) / 2) in languages like Java or C++?',
      hint: 'When low and high are large 32-bit integers, low + high can overflow INT_MAX before dividing by 2.',
    },
    {
      question:
        'How would you modify Binary Search if the array contains duplicates and you must return the FIRST (leftmost) occurrence?',
      hint: 'When arr[mid] == target, save mid as a candidate answer and continue searching the left half (high = mid - 1).',
    },
    {
      question:
        'When can you use Binary Search even when there is no explicit sorted array (Binary Search on Answer)?',
      hint: 'Whenever a predicate function f(x) is monotonic (false, false, ..., true, true), you can binary search the boundary x.',
    },
  ],
  edgeAndCornerCases: [
    'Empty input array ([]) -> low = 0, high = -1; loop low <= high never executes and returns -1.',
    'Single-element array ([x]) -> low = 0, high = 0; must use <= (not <) in while (low <= high) to inspect index 0.',
    'Target smaller than arr[0] or larger than arr[n - 1] -> loop terminates cleanly when low > high.',
    'Target located at exact boundaries (index 0 or index n - 1).',
    'Duplicate elements when problem asks for first/last occurrence or count.',
    'Unsorted input violates the Binary Search invariant and gives incorrect results.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '704. Binary Search',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/binary-search/',
      whyRelated: 'Direct classic Binary Search on a sorted array.',
    },
    {
      platform: 'LeetCode',
      title: '34. Find First and Last Position of Element in Sorted Array',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/find-first-and-last-position-of-element-in-sorted-array/',
      whyRelated: 'Boundary-shrinking Binary Search for duplicates.',
    },
    {
      platform: 'LeetCode',
      title: '33. Search in Rotated Sorted Array',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/search-in-rotated-sorted-array/',
      whyRelated: 'Identify which half is sorted before updating low or high.',
    },
    {
      platform: 'GFG',
      title: 'Binary Search',
      difficulty: 'Easy',
      url: 'https://www.geeksforgeeks.org/binary-search/',
      whyRelated: 'Iterative vs recursive Binary Search walkthrough and trace.',
    },
    {
      platform: 'GFG',
      title: 'First and Last Occurrences of X',
      difficulty: 'Medium',
      url: 'https://www.geeksforgeeks.org/find-first-and-last-positions-of-an-element-in-a-sorted-array/',
      whyRelated: 'Practises lower-bound and upper-bound pointer updates.',
    },
  ],
};

const MEMORY_SCP_PACK: InterviewPrepPack = {
  topicTitle: 'Java Strings, Heap, Stack & SCP',
  interviewQuestions: [
    {
      question:
        'How many objects are created by `String s = new String("Hello");` if "Hello" is not yet in the String Constant Pool?',
      hint: 'Two: one pooled literal "Hello" in SCP (if absent) and one distinct String wrapper on the General Heap.',
    },
    {
      question:
        'Why does `a1.equals(a2)` return false for `class A {}` while `s1.equals(s2)` returns true for two `new String("Hello")` objects?',
      hint: 'Class A inherits Object.equals() which compares references (==), whereas String overrides equals() to compare character contents.',
    },
    {
      question:
        'Why are Strings immutable in Java, and how does `.intern()` interact with SCP?',
      hint: 'Immutability makes SCP sharing thread-safe and cacheable; intern() returns the canonical SCP reference.',
    },
  ],
  edgeAndCornerCases: [
    'Calling s1.equals(s2) when s1 is null throws NullPointerException (use Objects.equals(s1, s2) or "Hello".equals(s1)).',
    'Compile-time constant concatenation ("Hel" + "lo") resolves to SCP, whereas runtime concatenation (s1 + "!") allocates on Heap.',
    'Empty string "" is also interned inside SCP.',
    'Comparing Heap objects with == checks memory addresses, not field equality.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '14. Longest Common Prefix',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/longest-common-prefix/',
      whyRelated: 'String traversal and prefix comparison edge cases.',
    },
    {
      platform: 'LeetCode',
      title: '125. Valid Palindrome',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/valid-palindrome/',
      whyRelated: 'Immutability-aware two-pointer string checking without extra Heap copies.',
    },
    {
      platform: 'GFG',
      title: 'String Constant Pool in Java',
      difficulty: 'Concept',
      url: 'https://www.geeksforgeeks.org/string-constant-pool-in-java/',
      whyRelated: 'Deep dive into SCP vs Heap allocation and intern().',
    },
    {
      platform: 'GFG',
      title: 'Difference between == and .equals() in Java',
      difficulty: 'Concept',
      url: 'https://www.geeksforgeeks.org/difference-between-and-equals-method-in-java/',
      whyRelated: 'Reference comparison vs content comparison in interviews.',
    },
  ],
};

const TWO_SUM_PACK: InterviewPrepPack = {
  topicTitle: 'Two Sum & Hash Map Lookups',
  interviewQuestions: [
    {
      question:
        'Why must we check `seen.has(target - nums[i])` BEFORE inserting `nums[i]` into the HashMap?',
      hint: 'Checking first prevents using the same index twice (e.g., nums = [3, 2, 4], target = 6).',
    },
    {
      question:
        'If the input array is guaranteed sorted, how can you optimize auxiliary space from O(n) down to O(1)?',
      hint: 'Use two pointers (left = 0, right = n - 1) instead of a HashMap.',
    },
    {
      question:
        'How does this approach scale if asked to return all unique pairs or triplets (3Sum)?',
      hint: 'Sorting + two pointers avoids duplicate triplets cleanly without complex map deduplication.',
    },
  ],
  edgeAndCornerCases: [
    'Duplicate values forming the target (e.g., [3, 3] with target 6 -> must return [0, 1], not [0, 0]).',
    'Negative numbers and zero in the array (e.g., [-3, 4, 3, 90], target 0).',
    'Array with fewer than 2 elements or no valid pair -> return empty result.',
    'Integer overflow when computing complement or sum in strongly typed languages.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '1. Two Sum',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/two-sum/',
      whyRelated: 'Core O(n) single-pass HashMap complement lookup.',
    },
    {
      platform: 'LeetCode',
      title: '167. Two Sum II - Input Array Is Sorted',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/',
      whyRelated: 'O(1) space two-pointer variation on sorted arrays.',
    },
    {
      platform: 'LeetCode',
      title: '15. 3Sum',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/3sum/',
      whyRelated: 'Classic follow-up combining sorting, two pointers, and duplicate skipping.',
    },
    {
      platform: 'GFG',
      title: 'Two Sum - Pair with Given Sum',
      difficulty: 'Easy',
      url: 'https://www.geeksforgeeks.org/check-if-pair-with-given-sum-exists-in-array/',
      whyRelated: 'Compares sorting + two pointers vs HashSet/HashMap.',
    },
  ],
};

const VALID_PARENS_PACK: InterviewPrepPack = {
  topicTitle: 'Valid Parentheses & Stack Invariants',
  interviewQuestions: [
    {
      question:
        'Why does keeping simple integer counters for `(`, `[`, and `{` fail on inputs like `"([)]"`?',
      hint: 'Counts match, but LIFO nesting order is violated; a stack preserves the exact most recent unclosed opener.',
    },
    {
      question:
        'How can you solve Valid Parentheses in O(1) extra space if there is only ONE bracket type `(` and `)`?',
      hint: 'A single balance counter works for one bracket type as long as it never dips below zero.',
    },
  ],
  edgeAndCornerCases: [
    'Empty string "" -> valid (true) because stack ends empty.',
    'Odd-length string -> always invalid (can early-return false in O(1)).',
    'Starts with a closing bracket (e.g., ")(") -> popping empty stack must fail safely.',
    'Unclosed opening brackets remaining after loop ends (e.g., "(((") -> must check stack.length === 0.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '20. Valid Parentheses',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/valid-parentheses/',
      whyRelated: 'Classic LIFO stack matching problem.',
    },
    {
      platform: 'LeetCode',
      title: '22. Generate Parentheses',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/generate-parentheses/',
      whyRelated: 'Backtracking extension using open/close count invariants.',
    },
    {
      platform: 'LeetCode',
      title: '32. Longest Valid Parentheses',
      difficulty: 'Hard',
      url: 'https://leetcode.com/problems/longest-valid-parentheses/',
      whyRelated: 'Index-tracking stack / DP follow-up.',
    },
    {
      platform: 'GFG',
      title: 'Parenthesis Checker',
      difficulty: 'Easy',
      url: 'https://www.geeksforgeeks.org/check-for-balanced-parentheses-in-an-expression/',
      whyRelated: 'Covers edge cases and step-by-step stack traces.',
    },
  ],
};

const RECURSION_PACK: InterviewPrepPack = {
  topicTitle: 'Recursion, Base Cases & Call Stack',
  interviewQuestions: [
    {
      question:
        'What happens in Stack Memory if a recursive function lacks a reachable base case?',
      hint: 'Each call pushes a new stack frame until the Call Stack exhausts its memory (StackOverflowError).',
    },
    {
      question:
        'How do you convert simple recursion like factorial(n) or Fibonacci into O(1) space?',
      hint: 'Use an iterative loop maintaining only the previous 1–2 state variables.',
    },
  ],
  edgeAndCornerCases: [
    'Base case inputs (n = 0, n = 1) must terminate immediately without negative recursion.',
    'Negative inputs (n < 0) should be guarded to prevent infinite recursion.',
    'Integer overflow for factorial(n) beyond n = 12 (32-bit) or n = 20 (64-bit).',
    'Deep inputs (e.g., n = 100,000) overflow the Call Stack even with a valid base case.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '509. Fibonacci Number',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/fibonacci-number/',
      whyRelated: 'Compares naive recursion tree vs memoization vs O(1) iteration.',
    },
    {
      platform: 'LeetCode',
      title: '70. Climbing Stairs',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/climbing-stairs/',
      whyRelated: 'Classic recurrence relation and base case analysis.',
    },
    {
      platform: 'LeetCode',
      title: '104. Maximum Depth of Binary Tree',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/',
      whyRelated: 'Recursive Call Stack depth equals tree height.',
    },
    {
      platform: 'GFG',
      title: 'Introduction to Recursion',
      difficulty: 'Concept',
      url: 'https://www.geeksforgeeks.org/introduction-to-recursion-2/',
      whyRelated: 'Explains Call Stack frame push/pop and base cases.',
    },
  ],
};

const SQL_PACK: InterviewPrepPack = {
  topicTitle: 'SQL Ranking, Ties & Empty Groups',
  interviewQuestions: [
    {
      question:
        'What is the difference between ROW_NUMBER(), RANK(), and DENSE_RANK() when handling score ties?',
      hint: 'ROW_NUMBER assigns unique sequential numbers; RANK skips numbers after ties (1,1,3); DENSE_RANK does not skip (1,1,2).',
    },
    {
      question:
        'Why should you use LEFT JOIN instead of INNER JOIN when a department might have zero students?',
      hint: 'INNER JOIN drops departments with no matching rows, whereas LEFT JOIN preserves them with NULL aggregates.',
    },
  ],
  edgeAndCornerCases: [
    'Tied scores at the Top-K boundary (decide RANK vs DENSE_RANK vs ROW_NUMBER).',
    'Departments or groups with fewer than K records or zero rows.',
    'NULL values inside score/ranking columns (NULLS LAST vs NULLS FIRST).',
    'Empty input tables returning 0 rows cleanly.',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '185. Department Top Three Salaries',
      difficulty: 'Hard',
      url: 'https://leetcode.com/problems/department-top-three-salaries/',
      whyRelated: 'Exact Top-3 per group with ties using DENSE_RANK().',
    },
    {
      platform: 'LeetCode',
      title: '176. Second Highest Salary',
      difficulty: 'Medium',
      url: 'https://leetcode.com/problems/second-highest-salary/',
      whyRelated: 'Tests NULL / empty-result edge cases.',
    },
    {
      platform: 'GFG',
      title: 'SQL Window Functions (RANK, DENSE_RANK, ROW_NUMBER)',
      difficulty: 'Concept',
      url: 'https://www.geeksforgeeks.org/window-functions-in-sql/',
      whyRelated: 'Walkthrough of partitioning, ordering, and tie handling.',
    },
  ],
};

const GENERAL_DSA_PACK: InterviewPrepPack = {
  topicTitle: 'Algorithm Design, Edge Cases & Complexity',
  interviewQuestions: [
    {
      question:
        'What is your brute-force baseline, and which bottleneck data structure or invariant reduces its time complexity?',
      hint: 'Always establish correctness and complexity of brute force first, then optimize repeated work (hashing, sorting, two pointers, or stack).',
    },
    {
      question:
        'What are the time and auxiliary space trade-offs of your chosen approach?',
      hint: 'Clarify whether extra Heap space (e.g., HashMap/Stack) or Call Stack depth is acceptable under constraints.',
    },
  ],
  edgeAndCornerCases: [
    'Empty input ([], "", null/None) and single-element input.',
    'Duplicate elements, negative numbers, zero, and already-sorted / reverse-sorted inputs.',
    'Upper-bound constraints (e.g., n = 10^5 requires O(n) or O(n log n), not O(n^2)).',
    'Off-by-one boundary indices (0 vs n - 1, < vs <=).',
  ],
  relatedProblems: [
    {
      platform: 'LeetCode',
      title: '1. Two Sum',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/two-sum/',
      whyRelated: 'Trade-off between O(n^2) loops and O(n) HashMap lookup.',
    },
    {
      platform: 'LeetCode',
      title: '704. Binary Search',
      difficulty: 'Easy',
      url: 'https://leetcode.com/problems/binary-search/',
      whyRelated: 'Boundary invariants and O(log n) search.',
    },
    {
      platform: 'GFG',
      title: 'Top 100 Data Structure and Algorithms Interview Questions',
      difficulty: 'Concept',
      url: 'https://www.geeksforgeeks.org/top-100-data-structure-and-algorithms-dsa-interview-questions-topic-wise/',
      whyRelated: 'Topic-wise practice across arrays, strings, stacks, trees, and DP.',
    },
  ],
};

export function getInterviewPrepForContext(queryText: string): InterviewPrepPack {
  const lower = queryText.toLowerCase();

  if (
    /\b(binary search|binary_search|mid\s*=|low\s*<=?\s*high|sorted array)\b/i.test(
      lower
    )
  ) {
    return BINARY_SEARCH_PACK;
  }

  if (
    /\b(scp|string constant pool|new string|intern|equals|heap memory|memory_scp|class a)\b/i.test(
      lower
    )
  ) {
    return MEMORY_SCP_PACK;
  }

  if (/\b(two sum|two_sum|complement|target -|hashmap|seen\.has)\b/i.test(lower)) {
    return TWO_SUM_PACK;
  }

  if (
    /\b(parenthes|bracket|valid_parentheses|balanced|stack\.pop)\b/i.test(lower)
  ) {
    return VALID_PARENS_PACK;
  }

  if (/\b(recursion|factorial|base case|stack overflow|recursion_stack)\b/i.test(lower)) {
    return RECURSION_PACK;
  }

  if (/\b(sql|select|dense_rank|row_number|join|group by|department)\b/i.test(lower)) {
    return SQL_PACK;
  }

  return GENERAL_DSA_PACK;
}
