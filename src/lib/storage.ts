import { DEFAULT_EPI501_COURSE } from "../data/defaultCourses";
import type { AppSettings, EvaluationRecord, ReferenceCourse } from "../types";
import { DEFAULT_CHAT_MODEL, DEFAULT_EMBED_MODEL, DEFAULT_OLLAMA_HOST } from "./ollamaEngine";

const SETTINGS_KEY = "cwe_settings_v1";
const COURSES_KEY = "cwe_reference_courses_v1";
const HISTORY_KEY = "cwe_evaluation_history_v1";
const WALKTHROUGH_KEY = "cwe_walkthrough_seen_v1";

export function hasSeenWalkthrough(): boolean {
  try {
    return localStorage.getItem(WALKTHROUGH_KEY) === "true";
  } catch {
    return false;
  }
}

export function markWalkthroughSeen(seen = true): void {
  try {
    localStorage.setItem(WALKTHROUGH_KEY, seen ? "true" : "false");
  } catch {
    // ignore storage quota errors
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  institutionName: "",
  departmentName: "",
  evaluatorName: "",
  reportTitle: "Course Waiver Evaluation Report",
  defaultApproveThreshold: 75,
  defaultEligibilityPolicy: {
    minGrade: "B",
    maxAgeYears: 5,
    minCredits: 3,
    requiredLevel: "graduate",
  },
  ollamaHost: DEFAULT_OLLAMA_HOST,
  preferredChatModel: DEFAULT_CHAT_MODEL,
  preferredEmbedModel: DEFAULT_EMBED_MODEL,
  theme: "system",
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultEligibilityPolicy: {
        ...DEFAULT_SETTINGS.defaultEligibilityPolicy,
        ...(parsed.defaultEligibilityPolicy ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadCourses(): ReferenceCourse[] {
  try {
    const raw = localStorage.getItem(COURSES_KEY);
    if (!raw) {
      const initial = [DEFAULT_EPI501_COURSE];
      localStorage.setItem(COURSES_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as ReferenceCourse[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_EPI501_COURSE];
    }
    // Migrate older built-in EPI 501 example to include required flags, rubricVersion, and eligibilityPolicy
    let migrated = false;
    const updated = parsed.map((c) => {
      if (c.id === DEFAULT_EPI501_COURSE.id && c.isBuiltIn) {
        if (!c.rubricVersion && !c.topics.some((t) => t.required)) {
          migrated = true;
          return DEFAULT_EPI501_COURSE;
        }
        if (!c.eligibilityPolicy) {
          migrated = true;
          return {
            ...c,
            eligibilityPolicy: DEFAULT_EPI501_COURSE.eligibilityPolicy,
          };
        }
      }
      return c;
    });
    if (migrated) {
      localStorage.setItem(COURSES_KEY, JSON.stringify(updated));
    }
    return updated;
  } catch {
    return [DEFAULT_EPI501_COURSE];
  }
}

export function saveCourses(courses: ReferenceCourse[]): void {
  localStorage.setItem(COURSES_KEY, JSON.stringify(courses));
}

export function loadHistory(): EvaluationRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EvaluationRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: EvaluationRecord[]): void {
  // Keep latest 50 evaluations locally
  localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, 50)));
}
