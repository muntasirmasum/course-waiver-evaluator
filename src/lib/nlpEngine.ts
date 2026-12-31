import type {
  AssessmentItem,
  ComparisonResult,
  CourseEligibilityPolicy,
  CourseLevel,
  CoverageStatus,
  EligibilityCheckItem,
  EligibilityEvaluation,
  LetterGrade,
  MinimumGradeOption,
  ObjectiveCoverageRow,
  Recommendation,
  ReferenceCourse,
  StudentInfo,
  StudentSyllabusFile,
  TopicCoverageRow,
  TopicItem,
  TopicPriority,
  WeeklyScheduleItem,
} from "../types";

export const SCORING_ENGINE_VERSION = "Deterministic NLP v1.3";

// --- Deterministic Eligibility Policy (Grade, Recency, Credits, Level) ------

export const LETTER_GRADE_OPTIONS: Array<{
  value: LetterGrade;
  label: string;
  points: number | null;
}> = [
  { value: "A", label: "A (4.0)", points: 4.0 },
  { value: "A-", label: "A- (3.7)", points: 3.7 },
  { value: "B+", label: "B+ (3.3)", points: 3.3 },
  { value: "B", label: "B (3.0)", points: 3.0 },
  { value: "B-", label: "B- (2.7)", points: 2.7 },
  { value: "C+", label: "C+ (2.3)", points: 2.3 },
  { value: "C", label: "C (2.0)", points: 2.0 },
  { value: "C-", label: "C- (1.7)", points: 1.7 },
  { value: "D+", label: "D+ (1.3)", points: 1.3 },
  { value: "D", label: "D (1.0)", points: 1.0 },
  { value: "F", label: "F (0.0)", points: 0.0 },
  { value: "P", label: "P (Pass)", points: null },
  { value: "S", label: "S (Satisfactory)", points: null },
];

export const MIN_GRADE_OPTIONS: Array<{
  value: MinimumGradeOption;
  label: string;
}> = [
  { value: "", label: "No minimum grade" },
  { value: "A", label: "A (4.0)" },
  { value: "A-", label: "A- (3.7)" },
  { value: "B+", label: "B+ (3.3)" },
  { value: "B", label: "B (3.0)" },
  { value: "B-", label: "B- (2.7)" },
  { value: "C+", label: "C+ (2.3)" },
  { value: "C", label: "C (2.0)" },
];

const GRADE_POINTS_MAP: Record<string, number> = {
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  F: 0.0,
};

export function gradeToPoints(grade?: string | null): number | null {
  if (!grade) return null;
  const key = grade.trim().toUpperCase();
  return key in GRADE_POINTS_MAP ? GRADE_POINTS_MAP[key] : null;
}

export function formatEligibilityPolicySummary(
  policy?: CourseEligibilityPolicy
): string[] {
  if (!policy) return [];
  const items: string[] = [];
  if (policy.minGrade) items.push(`≥ ${policy.minGrade}`);
  if (policy.maxAgeYears && policy.maxAgeYears > 0) {
    items.push(`≤ ${policy.maxAgeYears} yrs`);
  }
  if (policy.minCredits && policy.minCredits > 0) {
    items.push(`≥ ${policy.minCredits} cr`);
  }
  if (policy.requiredLevel === "graduate") {
    items.push("Grad only");
  }
  return items;
}

/**
 * Deterministically evaluates a student's prior course credentials against the
 * reference course's eligibility policy (minimum grade, course recency,
 * minimum credits, and graduate vs. undergraduate level).
 *
 * Unentered fields are marked "unverified" (never penalized as "fail"), so
 * faculty and students can still inspect syllabus content overlap immediately
 * while seeing a clear reminder of any transcript items still to verify.
 */
export function evaluateEligibilityPolicy(
  policy?: CourseEligibilityPolicy,
  studentInfo?: Partial<StudentInfo>,
  evaluationYear = new Date().getFullYear()
): EligibilityEvaluation {
  const checks: EligibilityCheckItem[] = [];

  if (policy?.minGrade) {
    const reqPts = gradeToPoints(policy.minGrade);
    const reqLabel =
      reqPts !== null
        ? `${policy.minGrade} (${reqPts.toFixed(1)})`
        : policy.minGrade;
    const rawGrade = studentInfo?.gradeEarned?.trim().toUpperCase() || "";

    if (!rawGrade) {
      checks.push({
        rule: "grade",
        label: "Minimum Grade",
        requirement: `≥ ${reqLabel}`,
        actual: "Not entered",
        status: "unverified",
        message: `Grade not entered — verify transcript shows at least ${reqLabel}.`,
      });
    } else if (rawGrade === "P" || rawGrade === "S") {
      checks.push({
        rule: "grade",
        label: "Minimum Grade",
        requirement: `≥ ${reqLabel}`,
        actual: rawGrade === "P" ? "P (Pass)" : "S (Satisfactory)",
        status: "unverified",
        message: `${
          rawGrade === "P" ? "Pass" : "Satisfactory"
        } grade — verify prior institution's passing threshold meets ${reqLabel}.`,
      });
    } else {
      const earnedPts = gradeToPoints(rawGrade);
      if (earnedPts !== null && reqPts !== null) {
        if (earnedPts >= reqPts) {
          checks.push({
            rule: "grade",
            label: "Minimum Grade",
            requirement: `≥ ${reqLabel}`,
            actual: `${rawGrade} (${earnedPts.toFixed(1)})`,
            status: "pass",
            message: `Earned ${rawGrade} (${earnedPts.toFixed(
              1
            )}) meets the ${reqLabel} minimum.`,
          });
        } else {
          checks.push({
            rule: "grade",
            label: "Minimum Grade",
            requirement: `≥ ${reqLabel}`,
            actual: `${rawGrade} (${earnedPts.toFixed(1)})`,
            status: "fail",
            message: `Earned ${rawGrade} (${earnedPts.toFixed(
              1
            )}) is below the required minimum ${reqLabel}.`,
          });
        }
      }
    }
  }

  if (policy?.maxAgeYears && policy.maxAgeYears > 0) {
    const maxYrs = policy.maxAgeYears;
    const yr =
      typeof studentInfo?.yearTaken === "number" &&
      Number.isFinite(studentInfo.yearTaken)
        ? studentInfo.yearTaken
        : null;

    if (yr === null) {
      checks.push({
        rule: "recency",
        label: "Course Recency",
        requirement: `Within ${maxYrs} yrs`,
        actual: "Not entered",
        status: "unverified",
        message: `Year taken not entered — verify course was completed within the last ${maxYrs} years.`,
      });
    } else {
      const age = Math.max(0, evaluationYear - yr);
      if (age <= maxYrs) {
        checks.push({
          rule: "recency",
          label: "Course Recency",
          requirement: `Within ${maxYrs} yrs`,
          actual: `${yr} (${age === 0 ? "current year" : `${age} yr${age === 1 ? "" : "s"} ago`})`,
          status: "pass",
          message: `Completed in ${yr} — within the ${maxYrs}-year recency limit.`,
        });
      } else {
        checks.push({
          rule: "recency",
          label: "Course Recency",
          requirement: `Within ${maxYrs} yrs`,
          actual: `${yr} (${age} yrs ago)`,
          status: "fail",
          message: `Completed in ${yr} (${age} years ago) — exceeds the ${maxYrs}-year recency policy.`,
        });
      }
    }
  }

  if (policy?.minCredits && policy.minCredits > 0) {
    const minCr = policy.minCredits;
    const earnedCr =
      typeof studentInfo?.creditsEarned === "number" &&
      Number.isFinite(studentInfo.creditsEarned) &&
      studentInfo.creditsEarned > 0
        ? studentInfo.creditsEarned
        : null;

    if (earnedCr === null) {
      checks.push({
        rule: "credits",
        label: "Minimum Credits",
        requirement: `≥ ${minCr} credits`,
        actual: "Not entered",
        status: "unverified",
        message: `Credit hours not entered — verify prior coursework equals at least ${minCr} credits.`,
      });
    } else if (earnedCr >= minCr) {
      checks.push({
        rule: "credits",
        label: "Minimum Credits",
        requirement: `≥ ${minCr} credits`,
        actual: `${earnedCr} credits`,
        status: "pass",
        message: `${earnedCr} credits meets the ≥ ${minCr} credit requirement.`,
      });
    } else {
      checks.push({
        rule: "credits",
        label: "Minimum Credits",
        requirement: `≥ ${minCr} credits`,
        actual: `${earnedCr} credits`,
        status: "fail",
        message: `${earnedCr} credit${
          earnedCr === 1 ? "" : "s"
        } is below the minimum ${minCr}-credit requirement.`,
      });
    }
  }

  if (policy?.requiredLevel === "graduate") {
    const lvl = studentInfo?.courseLevel || "";
    if (!lvl) {
      checks.push({
        rule: "level",
        label: "Course Level",
        requirement: "Graduate",
        actual: "Not entered",
        status: "unverified",
        message:
          "Course level not entered — verify prior course was taken at the graduate level.",
      });
    } else if (lvl === "graduate") {
      checks.push({
        rule: "level",
        label: "Course Level",
        requirement: "Graduate",
        actual: "Graduate",
        status: "pass",
        message: "Graduate-level coursework meets the course level requirement.",
      });
    } else {
      checks.push({
        rule: "level",
        label: "Course Level",
        requirement: "Graduate",
        actual: "Undergraduate",
        status: "fail",
        message:
          "Undergraduate coursework does not meet the graduate-level requirement.",
      });
    }
  }

  const failedRules = checks.filter((c) => c.status === "fail");
  const unverifiedRules = checks.filter((c) => c.status === "unverified");

  return {
    checks,
    passed: failedRules.length === 0,
    hasUnverified: unverifiedRules.length > 0,
    failedRules,
    unverifiedRules,
  };
}

/**
 * Deterministic 64-bit hex fingerprint (pure JS, synchronous, identical across
 * macOS, Windows, and every browser) for audit-proof rubric & syllabus verification.
 */
function deterministicHashHex(input: string): string {
  // Dual 32-bit FNV-1a mix -> 8-char uppercase hex fingerprint
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const combined = ((h1 >>> 0) ^ (h2 >>> 0)) >>> 0;
  return combined.toString(16).toUpperCase().padStart(8, "0");
}

/**
 * Compute a stable audit fingerprint for a ReferenceCourse's scoring rubric.
 * Two computers with the same rubricHash are guaranteed to use identical
 * topics, keywords, weights, required flags, and learning objectives.
 */
export function computeRubricHash(ref: ReferenceCourse): string {
  const canonical = JSON.stringify({
    code: ref.courseCode.trim().toLowerCase(),
    topics: ref.topics.map((t) => ({
      topic: t.topic.trim().toLowerCase(),
      weight: Number(t.weight.toFixed(4)),
      required: Boolean(t.required),
      keywords: [...t.keywords]
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .sort(),
    })),
    objectives: ref.learningObjectives
      .map((o) => o.trim().toLowerCase())
      .filter(Boolean),
    eligibilityPolicy: ref.eligibilityPolicy
      ? {
          minGrade: ref.eligibilityPolicy.minGrade || "",
          maxAgeYears: ref.eligibilityPolicy.maxAgeYears || 0,
          minCredits: ref.eligibilityPolicy.minCredits || 0,
          requiredLevel: ref.eligibilityPolicy.requiredLevel || "any",
        }
      : null,
  });
  return `RUBRIC-${deterministicHashHex(canonical)}`;
}

/**
 * Compute a stable audit fingerprint for normalized student syllabus text.
 */
export function computeSyllabusHash(studentText: string): string {
  const normalized = studentText.replace(/\s+/g, " ").trim().toLowerCase();
  return `SYLL-${deterministicHashHex(normalized)}`;
}

// --- Human-Readable Topic Weighting Tiers -----------------------------------

export function priorityToWeight(priority: TopicPriority): number {
  switch (priority) {
    case "core":
      return 1.0;
    case "standard":
      return 0.7;
    case "supporting":
      return 0.4;
  }
}

export function weightToPriority(weight: number): TopicPriority {
  if (weight >= 0.85) return "core";
  if (weight >= 0.55) return "standard";
  return "supporting";
}

export function priorityLabel(priority: TopicPriority): string {
  switch (priority) {
    case "core":
      return "Core (High)";
    case "standard":
      return "Standard";
    case "supporting":
      return "Supporting (Low)";
  }
}

/** Combine 1 or more student syllabus files into a single text for evaluation */
export function combineStudentSyllabi(files: StudentSyllabusFile[]): string {
  if (files.length === 0) return "";
  if (files.length === 1) return files[0].text;
  return files
    .map(
      (f, idx) =>
        `=== Student Syllabus ${idx + 1}: ${f.fileName} ===\n${f.text.trim()}`
    )
    .join("\n\n");
}

// --- English Stopwords & Lightweight Porter Stemmer -------------------------

const STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and",
  "any", "are", "as", "at", "be", "because", "been", "before", "being", "below",
  "between", "both", "but", "by", "can", "could", "did", "do", "does", "doing",
  "down", "during", "each", "few", "for", "from", "further", "had", "has", "have",
  "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how",
  "i", "if", "in", "into", "is", "it", "its", "itself", "just", "me", "may",
  "might", "more", "most", "must", "my", "myself", "no", "nor", "not", "now", "of",
  "off", "on", "once", "only", "or", "other", "our", "ours", "ourselves", "out",
  "over", "own", "same", "shall", "she", "should", "so", "some", "such", "than",
  "that", "the", "their", "theirs", "them", "themselves", "then", "there", "these",
  "they", "this", "those", "through", "to", "too", "under", "until", "up", "upon",
  "very", "was", "we", "were", "what", "when", "where", "which", "while", "who",
  "whom", "why", "will", "with", "would", "you", "your", "yours", "yourself",
  "yourselves", "students", "student", "course", "class", "syllabus", "week",
  "module", "unit", "chapter", "reading", "readings", "lecture", "lectures",
  "able", "understand", "explain", "describe", "identify", "apply", "discuss",
  "demonstrate", "learn", "use", "using", "based", "including", "various",
  "different", "well", "also", "within", "across", "per", "etc", "page", "pages",
  "due", "exam", "quiz", "assignment", "assignments", "grade", "grading", "credit",
  "credits", "instructor", "professor", "office", "hours", "email", "fall",
  "spring", "summer", "winter", "monday", "tuesday", "wednesday", "thursday",
  "friday", "saturday", "sunday", "january", "february", "march", "april", "june",
  "july", "august", "september", "october", "november", "december",
]);

/**
 * Lightweight English suffix stemmer (simplified Porter rules) for consistent
 * recall matching across inflections (e.g. confounding/confounder, studies/study).
 */
export function stemWord(raw: string): string {
  let w = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (w.length <= 3) return w;

  // Plurals & past participles
  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "i";
  else if (w.endsWith("sses")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is")) {
    w = w.slice(0, -1);
  }

  if (w.endsWith("ational") && w.length > 8) w = w.slice(0, -5) + "e";
  else if (w.endsWith("tional") && w.length > 7) w = w.slice(0, -2);
  else if (w.endsWith("ization") && w.length > 8) w = w.slice(0, -5) + "e";
  else if (w.endsWith("ation") && w.length > 6) w = w.slice(0, -3) + "e";
  else if (w.endsWith("ement") && w.length > 6) w = w.slice(0, -5);
  else if (w.endsWith("ment") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("ness") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("ity") && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith("ing") && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith("ed") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("ly") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("ic") && w.length > 5) w = w.slice(0, -2);
  else if (w.endsWith("al") && w.length > 5) w = w.slice(0, -2);
  else if (w.endsWith("er") && w.length > 5) w = w.slice(0, -2);

  // Deduplicate trailing double consonant
  if (w.length > 3 && /([bcdfghjklmnpqrstvwxyz])\1$/.test(w)) {
    w = w.slice(0, -1);
  }
  return w;
}

/**
 * Jaro-Winkler distance in [0, 1] (0 = identical, 1 = completely different),
 * matching stringdist(..., method = "jw", p = 0.1) in R.
 */
export function jaroWinklerDistance(a: string, b: string, p = 0.1): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0 || lenB === 0) return 1;

  const matchWindow = Math.max(0, Math.floor(Math.max(lenA, lenB) / 2) - 1);
  const aMatches = new Array<boolean>(lenA).fill(false);
  const bMatches = new Array<boolean>(lenB).fill(false);

  let matches = 0;
  for (let i = 0; i < lenA; i++) {
    const start = Math.max(0, i - matchWindow);
    const end = Math.min(i + matchWindow + 1, lenB);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }

  if (matches === 0) return 1;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < lenA; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }

  const jaro =
    (matches / lenA + matches / lenB + (matches - transpositions / 2) / matches) / 3;

  let prefix = 0;
  const maxPrefix = Math.min(4, lenA, lenB);
  while (prefix < maxPrefix && a[prefix] === b[prefix]) {
    prefix++;
  }

  const jwSim = jaro + prefix * p * (1 - jaro);
  return Math.max(0, 1 - jwSim);
}

// --- Scoring & Status Helpers -----------------------------------------------

export function scoreToRecommendation(score: number, approve = 75): Recommendation {
  const review = Math.max(0, approve - 15);
  if (score >= approve) return "Approve";
  if (score >= review) return "Needs Review";
  return "Deny";
}

export function statusFromScore(
  x: number,
  covered = 1,
  partial = 0.3
): CoverageStatus {
  if (x >= covered) return "Covered";
  if (x >= partial) return "Partial";
  return "Missing";
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenizeLower(text: string): string[] {
  const matches = text
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2);
  return Array.from(new Set(matches));
}

export function stemContentTokens(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOPWORDS.has(w));
  const stemmed = raw.map(stemWord).filter((w) => w.length > 2);
  return Array.from(new Set(stemmed));
}

function keywordPresent(kw: string, textLc: string, tokensLc: string[]): boolean {
  const kwLc = kw.toLowerCase().trim();
  if (!kwLc) return false;

  if (kwLc.length < 5) {
    const re = new RegExp(`\\b${escapeRegex(kwLc)}\\b`);
    if (re.test(textLc)) return true;
  } else if (textLc.includes(kwLc)) {
    return true;
  }

  const words = kwLc.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words.every((w) => {
      if (w.length < 4) return new RegExp(`\\b${escapeRegex(w)}\\b`).test(textLc);
      return textLc.includes(w);
    });
  }

  if (kwLc.length >= 5 && tokensLc.length > 0) {
    for (const tok of tokensLc) {
      if (Math.abs(tok.length - kwLc.length) > 3) continue;
      if (jaroWinklerDistance(kwLc, tok, 0.1) < 0.12) return true;
    }
  }
  return false;
}

/**
 * Extract up to `maxSnippets` short readable excerpts from `studentText`
 * (or across multiple uploaded student syllabus files, tagging which file matched).
 */
export function findEvidenceSnippets(
  studentText: string,
  keywords: string[],
  maxSnippets = 2,
  studentFiles?: StudentSyllabusFile[]
): string[] {
  if ((!studentText && (!studentFiles || studentFiles.length === 0)) || keywords.length === 0) {
    return [];
  }

  const sources: Array<{ label: string | null; text: string }> =
    studentFiles && studentFiles.length > 1
      ? studentFiles.map((f) => ({ label: f.fileName, text: f.text }))
      : [{ label: null, text: studentText }];

  const ordered = [...keywords].sort((a, b) => b.length - a.length);
  const snippets: string[] = [];
  const seen = new Set<string>();

  for (const kw of ordered) {
    if (snippets.length >= maxSnippets) break;
    const kwLc = kw.toLowerCase().trim();
    if (!kwLc) continue;

    let foundForKw = false;
    for (const src of sources) {
      if (foundForKw || snippets.length >= maxSnippets) break;
      const lines = src.text
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length >= 8 && !l.startsWith("=== Student Syllabus"));

      for (const line of lines) {
        const lineLc = line.toLowerCase();
        const idx =
          kwLc.length < 5
            ? lineLc.search(new RegExp(`\\b${escapeRegex(kwLc)}\\b`))
            : lineLc.indexOf(kwLc);
        if (idx === -1) continue;

        let excerpt = line;
        if (excerpt.length > 160) {
          const start = Math.max(0, idx - 50);
          const end = Math.min(excerpt.length, idx + kwLc.length + 90);
          excerpt =
            (start > 0 ? "…" : "") +
            excerpt.slice(start, end).trim() +
            (end < excerpt.length ? "…" : "");
        }

        const tagged = src.label ? `[${src.label}] ${excerpt}` : excerpt;
        const key = tagged.toLowerCase().slice(0, 70);
        if (!seen.has(key)) {
          seen.add(key);
          snippets.push(tagged);
          foundForKw = true;
          break;
        }
      }
    }
  }

  return snippets;
}

/**
 * Auto-detect prior course title and institution from the top lines of a
 * dropped student syllabus so faculty don't have to type them manually.
 */
export function extractStudentMetadata(
  rawText: string,
  fileName?: string | null
): {
  courseName?: string;
  institution?: string;
  creditsEarned?: number;
  yearTaken?: number;
  courseLevel?: CourseLevel;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && l.length <= 140)
    .slice(0, 28);

  let institution: string | undefined;
  let courseName: string | undefined;
  let creditsEarned: number | undefined;
  let yearTaken: number | undefined;
  let courseLevel: CourseLevel | undefined;

  const instRe =
    /\b(university|college|institute\s+of\s+[a-z]+|polytechnic|school\s+of\s+public\s+health|medical\s+school)\b/i;
  const codeRe = /\b([A-Z]{2,5}\s*-?\s*\d{3,4}[A-Z]?)\b/;

  for (const line of lines) {
    // Detect institution name
    if (
      !institution &&
      instRe.test(line) &&
      line.length <= 95 &&
      !/^(course|syllabus|textbook|required|this\s+course|students\s+will|welcome|objectives)/i.test(
        line
      )
    ) {
      // Strip leading "Department of ..., " if followed by University/College
      const cleaned = line
        .replace(/^(institution|university|school)\s*:\s*/i, "")
        .replace(/\s*\|\s*.*$/, "")
        .trim();
      if (cleaned.length >= 5) institution = cleaned;
    }

    // Detect course title
    if (!courseName) {
      const labeled = line.match(
        /^(?:course\s+(?:title|name)|course)\s*:\s*(.+)$/i
      );
      if (labeled && labeled[1].trim().length >= 5) {
        courseName = labeled[1].trim().slice(0, 95);
        continue;
      }
      if (
        codeRe.test(line) &&
        !/^(prerequisite|corequisite|room|location|office|bldg|building|fall|spring|summer)/i.test(
          line
        ) &&
        !/\b(syllabus|credit|credits)\s*$/i.test(line.replace(/\(.*?\)/g, "").trim())
      ) {
        courseName = line
          .replace(/\(\s*\d+(?:\.\d)?\s*credits?\s*\)/i, "")
          .trim()
          .slice(0, 95);
      }
    }
  }

  // Fallback to cleaned filename for course title if it looks like a course code
  if (!courseName && fileName) {
    const base = fileName.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
    if (codeRe.test(base) && base.length <= 80) {
      courseName = base;
    }
  }

  // Conservatively detect credits, term year, and explicit level from header excerpt
  const headerSlice = rawText.slice(0, 1500);
  const creditMatch = headerSlice.match(
    /\b(\d(?:\.\d)?)\s*(?:semester\s*)?(?:credit\s*hours?|credits?|units?)\b/i
  );
  if (creditMatch) {
    const parsed = parseFloat(creditMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 12) {
      creditsEarned = parsed;
    }
  }

  const termYearMatch = headerSlice.match(
    /\b(?:fall|spring|summer|winter|semester|term|quarter)\s+(20[0-3]\d)\b/i
  );
  if (termYearMatch) {
    const yr = parseInt(termYearMatch[1], 10);
    if (yr >= 2000 && yr <= new Date().getFullYear() + 1) {
      yearTaken = yr;
    }
  }

  if (/\bundergraduate\b/i.test(headerSlice) && !/\bgraduate\s+(?:course|level|students|credit)\b/i.test(headerSlice)) {
    courseLevel = "undergraduate";
  } else if (/\b(?:graduate\s+(?:course|level|students|credit|program)|mph|phd|drph|m\.s\.|m\.p\.h\.)\b/i.test(headerSlice)) {
    courseLevel = "graduate";
  }

  return { courseName, institution, creditsEarned, yearTaken, courseLevel };
}

function computeObjectiveCoverage(
  studentText: string,
  objectives: string[],
  backgroundDocs: string[]
): number[] {
  if (objectives.length === 0) return [];
  const syllTokens = stemContentTokens(studentText);
  const syllSet = new Set(syllTokens);
  const objTokenLists = objectives.map(stemContentTokens);

  const bgDocs = [
    ...objTokenLists,
    ...backgroundDocs.map(stemContentTokens),
  ].filter((d) => d.length > 0);

  const df = new Map<string, number>();
  for (const doc of bgDocs) {
    for (const w of doc) {
      df.set(w, (df.get(w) ?? 0) + 1);
    }
  }

  const N = bgDocs.length;
  const idf = new Map<string, number>();
  let maxIdf = 1;
  for (const [w, count] of df.entries()) {
    const val = Math.log((N + 1) / (count + 0.5));
    idf.set(w, val);
    if (val > maxIdf) maxIdf = val;
  }

  return objTokenLists.map((ot) => {
    if (ot.length === 0) return 0;
    let totalW = 0;
    let matchedW = 0;

    for (const term of ot) {
      const w = idf.get(term) ?? maxIdf;
      totalW += w;
      let hit = syllSet.has(term);
      if (!hit && term.length >= 5) {
        for (const st of syllTokens) {
          if (Math.abs(st.length - term.length) > 2) continue;
          if (jaroWinklerDistance(term, st, 0.1) < 0.1) {
            hit = true;
            break;
          }
        }
      }
      if (hit) matchedW += w;
    }
    return totalW > 0 ? matchedW / totalW : 0;
  });
}

/**
 * Document-level asymmetric stemmed unigram + bigram recall used as a backup
 * when an ad-hoc reference syllabus has no explicit bulleted learning objectives.
 */
function computeDocumentConceptRecall(refText: string, studentText: string): number {
  const refWords = refText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOPWORDS.has(w))
    .map(stemWord)
    .filter((w) => w.length > 2);

  const stuSet = new Set(stemContentTokens(studentText));
  if (refWords.length === 0 || stuSet.size === 0) return 0;

  // Weight terms by frequency in reference syllabus (capped so boilerplate doesn't dominate)
  const counts = new Map<string, number>();
  for (const w of refWords) {
    counts.set(w, Math.min(5, (counts.get(w) ?? 0) + 1));
  }

  let total = 0;
  let matched = 0;
  for (const [w, c] of counts.entries()) {
    total += c;
    if (stuSet.has(w)) matched += c;
  }

  return total > 0 ? matched / total : 0;
}

// --- Automatic Syllabus Parser (for Ad-Hoc Two-Syllabus Mode & Import) ------

function extractKeywordsFromLine(line: string): string[] {
  const clean = line
    .replace(/^[-*•\d.)\s]+/, "")
    .replace(/^(week|module|unit|session|topic|class|ch\.?|chapter)\s*\d*\s*[:\-–—]?\s*/i, "")
    .trim();

  // Extract meaningful multi-word chunks split by commas/semicolons/slashes
  const chunks = clean
    .split(/[,;/()]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 3 && c.length <= 45);

  const contentWords = clean
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !STOPWORDS.has(w));

  const combined = new Set<string>();
  for (const c of chunks) {
    const words = c.toLowerCase().split(/\s+/).filter((w) => !STOPWORDS.has(w) && w.length > 2);
    if (words.length >= 1 && words.length <= 4) {
      combined.add(c.toLowerCase());
    }
  }
  for (const w of contentWords) {
    combined.add(w);
  }
  return Array.from(combined).slice(0, 12);
}

/**
 * Heuristically parse any raw course syllabus text into a structured
 * ReferenceCourse object so both Local NLP and Ollama AI can compare ANY
 * two syllabi side-by-side without manual setup.
 */
export function parseSyllabusToReference(
  rawText: string,
  overrides?: Partial<Pick<ReferenceCourse, "courseName" | "courseCode" | "institution">>
): ReferenceCourse {
  const lines = rawText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Try to detect course title / code from the top lines
  let detectedCode = overrides?.courseCode?.trim() || "";
  let detectedName = overrides?.courseName?.trim() || "";
  const codeRe = /\b([A-Z]{2,5}\s*-?\s*\d{3}[A-Z]?)\b/;

  for (const line of lines.slice(0, 12)) {
    if (!detectedCode) {
      const m = line.match(codeRe);
      if (m) detectedCode = m[1].replace(/\s+/g, " ");
    }
    if (
      !detectedName &&
      line.length >= 8 &&
      line.length <= 120 &&
      !/^(university|college|department|school|syllabus|fall|spring|summer|instructor|office|email)/i.test(
        line
      )
    ) {
      if (codeRe.test(line) || /introduction|principles|methods|foundations|seminar|topics|analysis|theory|systems/i.test(line)) {
        detectedName = line;
      }
    }
  }
  if (!detectedName) {
    detectedName = detectedCode || lines[0]?.slice(0, 80) || "Reference Course Syllabus";
  }

  // 2. Detect credits
  let credits = 3;
  const creditMatch = rawText.match(/\b(\d(?:\.\d)?)\s*(?:semester\s*)?(?:credit|credits|units|credit hours)\b/i);
  if (creditMatch) {
    const parsed = parseFloat(creditMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 12) credits = parsed;
  }

  // 3. Detect textbook
  let textbook = "Not specified in syllabus";
  const tbIdx = lines.findIndex((l) =>
    /^(required\s+)?(textbook|textbooks|course\s+text|required\s+text|required\s+readings)/i.test(l)
  );
  if (tbIdx !== -1) {
    const inline = lines[tbIdx].replace(/^[^:]+:\s*/, "").trim();
    const next = lines[tbIdx + 1] || "";
    textbook = inline.length > 10 ? inline : next || textbook;
  }

  // 4. Detect Learning Objectives section
  const learningObjectives: string[] = [];
  const objHeaderIdx = lines.findIndex((l) =>
    /^(course\s+|student\s+|learning\s+)?(objectives|outcomes|competencies|goals)\b/i.test(l) ||
    /upon\s+(successful\s+)?completion\s+of\s+this\s+course/i.test(l)
  );
  if (objHeaderIdx !== -1) {
    for (let i = objHeaderIdx + 1; i < Math.min(lines.length, objHeaderIdx + 28); i++) {
      const line = lines[i];
      // Stop when hitting another major section heading
      if (
        /^(required\s+text|textbook|grading|evaluation|assessment|course\s+schedule|weekly\s+schedule|tentative\s+schedule|course\s+policies|attendance|academic\s+integrity|prerequisites)/i.test(
          line
        )
      ) {
        break;
      }
      const stripped = line.replace(/^[-*•●◦▪\d.)\s]+/, "").trim();
      if (stripped.length >= 20 && stripped.length <= 260) {
        if (/^[-*•●◦▪]|^\d+[.)]\s/.test(line) || learningObjectives.length < 10) {
          learningObjectives.push(stripped);
        }
      }
      if (learningObjectives.length >= 12) break;
    }
  }

  // 5. Detect Weekly Schedule & Topics
  const weeklySchedule: WeeklyScheduleItem[] = [];
  const topics: TopicItem[] = [];
  const seenTopics = new Set<string>();

  const weekLineRe = /^(?:week|module|unit|session|topic)\s*(\d{1,2})\b\s*[:\-–—.]?\s*(.+)/i;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(weekLineRe);
    if (!m) continue;
    const wkNum = parseInt(m[1], 10);
    let topicText = m[2].trim();
    // Skip pure administrative weeks (holidays, breaks, exam-only)
    if (topicText.length < 4 && i + 1 < lines.length) {
      topicText = lines[i + 1].trim();
    }
    if (!topicText || topicText.length < 4) continue;

    weeklySchedule.push({
      week: wkNum,
      topic: topicText,
      readings: "-",
    });

    if (
      /^(spring|fall|thanksgiving|winter)\s+break$/i.test(topicText) ||
      /^(no\s+class|holiday|review\s+only)$/i.test(topicText)
    ) {
      continue;
    }

    const kws = extractKeywordsFromLine(topicText);
    const key = topicText.toLowerCase().slice(0, 60);
    if (kws.length > 0 && !seenTopics.has(key)) {
      seenTopics.add(key);
      topics.push({
        topic: topicText.length > 90 ? topicText.slice(0, 87) + "..." : topicText,
        keywords: kws,
        weight: 1.0,
        category: `Week ${wkNum}`,
      });
    }
  }

  // 6. If few/no weekly topics found, check a "Course Topics / Outline" section
  if (topics.length < 4) {
    const topicHeaderIdx = lines.findIndex((l) =>
      /^(course\s+)?(topics|content|outline|modules|curriculum|schedule)\b/i.test(l)
    );
    if (topicHeaderIdx !== -1) {
      for (let i = topicHeaderIdx + 1; i < Math.min(lines.length, topicHeaderIdx + 30); i++) {
        const line = lines[i];
        if (
          /^(grading|assessment|policies|attendance|academic|accommodations|textbook)/i.test(line)
        ) {
          break;
        }
        const cleaned = line.replace(/^[-*•●◦▪\d.)\s]+/, "").trim();
        if (cleaned.length >= 6 && cleaned.length <= 120) {
          const kws = extractKeywordsFromLine(cleaned);
          const key = cleaned.toLowerCase().slice(0, 60);
          if (kws.length > 0 && !seenTopics.has(key)) {
            seenTopics.add(key);
            topics.push({
              topic: cleaned,
              keywords: kws,
              weight: 1.0,
              category: "Core Topics",
            });
          }
        }
        if (topics.length >= 16) break;
      }
    }
  }

  // 7. Fallback: extract top domain terms/phrases from the full syllabus text
  if (topics.length < 3) {
    const freq = new Map<string, number>();
    const words = rawText
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 5 && !/^\d+$/.test(w) && !STOPWORDS.has(w));
    for (const w of words) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
    const topTerms = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    for (const [term, count] of topTerms) {
      const label = term.charAt(0).toUpperCase() + term.slice(1);
      if (!seenTopics.has(term)) {
        seenTopics.add(term);
        topics.push({
          topic: label,
          keywords: [term, stemWord(term)],
          weight: Math.min(1, 0.5 + count * 0.1),
          category: "Extracted Concept",
        });
      }
    }
  }

  // 8. Detect assessments (lines containing percentages)
  const assessments: AssessmentItem[] = [];
  for (const line of lines) {
    const pctMatch = line.match(/^[-*•\s]*([A-Za-z][A-Za-z0-9\s/&\-]{2,40}?)[\s:–—-]+(\d{1,2})\s*%/);
    if (pctMatch) {
      const type = pctMatch[1].trim();
      const weight = parseInt(pctMatch[2], 10);
      if (weight > 0 && weight <= 100 && assessments.length < 10) {
        assessments.push({ type, weight, description: line });
      }
    }
  }

  return {
    id: `adhoc-${Date.now()}`,
    courseCode: detectedCode || "REF",
    courseName: detectedName,
    institution: overrides?.institution?.trim() || "Home Institution",
    credits,
    textbook,
    topics: topics.slice(0, 20),
    learningObjectives,
    weeklySchedule,
    assessments,
    rawText,
    isAdHoc: true,
    updatedAt: new Date().toISOString(),
  };
}

// --- Main Local NLP Comparison Engine ---------------------------------------

export function compareSyllabiLocal(
  studentText: string,
  reference: ReferenceCourse,
  threshold = 75,
  studentFiles?: StudentSyllabusFile[],
  studentInfo?: Partial<StudentInfo>,
  evaluationYear?: number
): ComparisonResult {
  if (!studentText || !studentText.trim()) {
    throw new Error("Student syllabus text is empty.");
  }

  const textLc = studentText.toLowerCase();
  const tokensLc = tokenizeLower(studentText);

  // 1. Topic Coverage (60%)
  const topics = reference.topics;
  const topicSummary: TopicCoverageRow[] = [];
  let weightedCreditSum = 0;
  let totalWeight = 0;

  for (const t of topics) {
    const kws = t.keywords.length > 0 ? t.keywords : extractKeywordsFromLine(t.topic);
    const matchedKeywords: string[] = [];
    for (const kw of kws) {
      if (keywordPresent(kw, textLc, tokensLc)) {
        matchedKeywords.push(kw);
      }
    }
    const frac = kws.length > 0 ? matchedKeywords.length / kws.length : 0;
    const saturation = kws.length <= 4 ? 0.5 : 0.35;
    const credit = Math.min(1, frac / saturation);
    const status = statusFromScore(credit, 1, 0.3);

    weightedCreditSum += credit * t.weight;
    totalWeight += t.weight;

    const evidenceSnippets = findEvidenceSnippets(
      studentText,
      matchedKeywords.length > 0 ? matchedKeywords : [t.topic],
      2,
      studentFiles
    );

    topicSummary.push({
      topic: t.topic,
      category: t.category,
      weight: t.weight,
      required: Boolean(t.required),
      matchPct: Math.round(credit * 100),
      status,
      matchedKeywords,
      evidenceSnippets,
    });
  }

  const topicScore =
    totalWeight > 0
      ? (weightedCreditSum / totalWeight) * 100
      : reference.rawText
      ? computeDocumentConceptRecall(reference.rawText, studentText) * 100
      : 0;

  // 2. Learning Objectives Alignment (40%)
  const objectives = reference.learningObjectives;
  let objectiveScore: number;
  let objSummary: ObjectiveCoverageRow[];

  if (objectives.length > 0) {
    const bgDocs = [
      ...topics.map((t) => `${t.topic} ${t.keywords.join(" ")}`),
      ...reference.weeklySchedule.map((w) => w.topic),
      ...reference.assessments.map((a) => a.description),
    ];
    const objCov = computeObjectiveCoverage(studentText, objectives, bgDocs);
    objectiveScore =
      (objCov.reduce((acc, v) => acc + v, 0) / objCov.length) * 100;

    objSummary = objectives.map((obj, idx) => ({
      objective: obj,
      matchPct: Math.round(objCov[idx] * 100),
      status: statusFromScore(objCov[idx], 0.7, 0.4),
    }));
  } else if (reference.rawText) {
    const docRecall = computeDocumentConceptRecall(reference.rawText, studentText);
    objectiveScore = docRecall * 100;
    objSummary = [
      {
        objective:
          "Overall syllabus terminology & concept recall (no explicit learning objectives section detected in reference syllabus)",
        matchPct: Math.round(objectiveScore),
        status: statusFromScore(docRecall, 0.65, 0.35),
      },
    ];
  } else {
    objectiveScore = topicScore;
    objSummary = [];
  }

  const overallScore = Math.round(0.6 * topicScore + 0.4 * objectiveScore);
  const missingRequiredTopics = topicSummary
    .filter((r) => r.required && r.status === "Missing")
    .map((r) => r.topic);

  // Evaluate deterministic course eligibility policy (grade, recency, credits, level)
  const eligibility = evaluateEligibilityPolicy(
    reference.eligibilityPolicy,
    studentInfo,
    evaluationYear
  );

  // Gate 1: Competency Gate (never auto-Approve if a Required competency is Missing)
  let recommendation = scoreToRecommendation(overallScore, threshold);
  if (missingRequiredTopics.length > 0 && recommendation === "Approve") {
    recommendation = "Needs Review";
  }
  // Gate 2: Eligibility Policy Gate (any entered field violating policy -> Deny;
  // unentered fields remain "unverified" and do not override content recommendation)
  if (eligibility.failedRules.length > 0) {
    recommendation = "Deny";
  }

  const strengths = topicSummary
    .filter((r) => r.status === "Covered")
    .map((r) => r.topic);
  const gaps = topicSummary
    .filter((r) => r.status === "Missing")
    .map((r) => r.topic);

  const fileNames = studentFiles?.map((f) => f.fileName).filter(Boolean);
  const rubricHash = computeRubricHash(reference);
  const syllabusHash = computeSyllabusHash(studentText);

  return {
    method: reference.isAdHoc
      ? "Deterministic Rubric NLP (Ad-Hoc Syllabus)"
      : "Deterministic Rubric NLP",
    usedAI: false,
    overallScore,
    topicScore: Math.round(topicScore),
    objectiveScore: Math.round(objectiveScore),
    structuralScore: null,
    recommendation,
    approveThreshold: threshold,
    topicSummary,
    objSummary,
    strengths,
    gaps,
    missingRequiredTopics,
    eligibility: eligibility.checks.length > 0 ? eligibility : undefined,
    studentFileCount: fileNames?.length ?? 1,
    studentFileNames: fileNames,
    engineVersion: SCORING_ENGINE_VERSION,
    rubricHash,
    syllabusHash,
    aiSummary: null,
    scheduleComparison: null,
    textbookComparison: null,
    assessmentComparison: null,
    aiNote: null,
    evaluatedAt: new Date().toISOString(),
  };
}
