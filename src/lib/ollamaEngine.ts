import { invoke } from "@tauri-apps/api/core";
import type {
  ChatMessage,
  ComparisonResult,
  OllamaStatus,
  ReferenceCourse,
  StudentInfo,
  StudentSyllabusFile,
} from "../types";
import {
  compareSyllabiLocal,
  parseSyllabusToReference,
} from "./nlpEngine";

export const DEFAULT_OLLAMA_HOST = "http://localhost:11434";
export const DEFAULT_EMBED_MODEL = "nomic-embed-text";
export const DEFAULT_CHAT_MODEL = "gemma3:27b";

/** Detect whether we are running inside the Tauri desktop shell vs a web browser */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function normalizeHost(host: string): string {
  const cleaned = (host || DEFAULT_OLLAMA_HOST).trim().replace(/\/+$/, "");
  return cleaned || DEFAULT_OLLAMA_HOST;
}

/**
 * HTTP bridge that routes through Rust in Tauri (bypassing browser CORS
 * restrictions for localhost or campus Ollama servers) and falls back to
 * standard fetch() when deployed as a web app.
 */
async function ollamaRequest<T>(
  host: string,
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  timeoutMs = 120000
): Promise<T> {
  const baseUrl = normalizeHost(host);

  if (isTauriRuntime()) {
    const raw = await invoke<string>("ollama_proxy", {
      url: `${baseUrl}${path}`,
      method,
      body: body !== undefined ? JSON.stringify(body) : null,
      timeoutSecs: Math.max(2, Math.ceil(timeoutMs / 1000)),
    });
    return JSON.parse(raw) as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Ollama returned HTTP ${resp.status}`);
    }
    return (await resp.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function pickDefaultChatModel(installed: string[], preferred?: string): string {
  if (installed.length === 0) return preferred || DEFAULT_CHAT_MODEL;
  if (preferred && installed.includes(preferred)) return preferred;
  if (installed.includes(DEFAULT_CHAT_MODEL)) return DEFAULT_CHAT_MODEL;
  const gemma = installed.find((m) => /^gemma/i.test(m));
  if (gemma) return gemma;
  const llama = installed.find((m) => /^(llama|qwen|mistral)/i.test(m));
  if (llama) return llama;
  return installed[0];
}

export function pickDefaultEmbedModel(installed: string[], preferred?: string): string {
  if (installed.length === 0) return preferred || DEFAULT_EMBED_MODEL;
  if (preferred && installed.includes(preferred)) return preferred;
  const nomic = installed.find((m) => /nomic-embed/i.test(m));
  if (nomic) return nomic;
  return installed[0];
}

export async function checkOllamaStatus(
  host = DEFAULT_OLLAMA_HOST
): Promise<OllamaStatus> {
  try {
    const data = await ollamaRequest<{ models?: Array<{ name: string }> }>(
      host,
      "/api/tags",
      "GET",
      undefined,
      3000
    );
    const models = (data.models ?? []).map((m) => m.name).filter(Boolean);
    const installedEmbed = models.filter((m) => /embed/i.test(m));
    const installedChat = models.filter((m) => !/embed/i.test(m));
    return {
      running: true,
      hasEmbed: installedEmbed.length > 0,
      hasChat: installedChat.length > 0,
      installedChat,
      installedEmbed,
      models,
    };
  } catch (err) {
    return {
      running: false,
      hasEmbed: false,
      hasChat: false,
      installedChat: [],
      installedEmbed: [],
      models: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function ollamaChat(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  model: string,
  host: string,
  format?: "json"
): Promise<string> {
  const payload: Record<string, unknown> = {
    model,
    messages,
    stream: false,
    options: { temperature: 0, seed: 1220 },
  };
  if (format) payload.format = format;

  const data = await ollamaRequest<{ message?: { content?: string } }>(
    host,
    "/api/chat",
    "POST",
    payload,
    300000
  );
  const content = data.message?.content;
  if (!content) throw new Error("Empty chat response returned by Ollama.");
  return content;
}

function formatReferenceForPrompt(ref: ReferenceCourse): string {
  const objs = ref.learningObjectives
    .map((o, i) => `${i + 1}. ${o}`)
    .join("\n");
  const sched = ref.weeklySchedule
    .map((w) => `Week ${w.week}: ${w.topic}${w.readings && w.readings !== "-" ? ` (Readings: ${w.readings})` : ""}`)
    .join("\n");
  const assess = ref.assessments
    .map((a) => `- ${a.type} (${a.weight}%): ${a.description}`)
    .join("\n");

  const requiredTopics = ref.topics.filter((t) => t.required).map((t) => t.topic);
  const structuredBlock = [
    `COURSE: ${ref.courseName} (${ref.credits} credits), ${ref.institution}`,
    `TEXTBOOK: ${ref.textbook}`,
    ref.topics.length ? `\nTOPICS: ${ref.topics.map((t) => t.topic).join("; ")}` : "",
    requiredTopics.length
      ? `\nREQUIRED / NON-NEGOTIABLE COMPETENCIES: ${requiredTopics.join("; ")}`
      : "",
    objs ? `\nLEARNING OBJECTIVES:\n${objs}` : "",
    sched ? `\nWEEKLY SCHEDULE:\n${sched}` : "",
    assess ? `\nASSESSMENTS:\n${assess}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  if (ref.rawText && ref.isAdHoc) {
    return `${structuredBlock}\n\nFULL REFERENCE SYLLABUS EXCERPT:\n${ref.rawText.slice(0, 5500)}`;
  }
  return structuredBlock;
}

function buildQualitativePrompt(
  ref: ReferenceCourse,
  studentText: string,
  deterministic: ComparisonResult
): string {
  return [
    "You are assisting academic faculty in reviewing a course waiver / transfer credit request.",
    `A deterministic rubric engine has already calculated the official reproducible match score (${deterministic.overallScore}%, Topic Coverage ${deterministic.topicScore}%, Learning Objectives ${deterministic.objectiveScore}%).`,
    "Your role is strictly QUALITATIVE review: compare weekly schedules, textbooks/readings, and assessment rigor to provide helpful academic context for the instructor.",
    "",
    "Return ONLY a valid JSON object with these exact keys:",
    "  summary: 2-4 sentence qualitative academic assessment highlighting alignment and any nuances,",
    "  schedule_comparison: concise comparison of weekly topics and depth of coverage,",
    "  textbook_comparison: concise comparison of textbooks, readings, or academic level,",
    "  assessment_comparison: concise comparison of exams, assignments, and rigor.",
    "",
    "=== REFERENCE COURSE ===",
    formatReferenceForPrompt(ref),
    "",
    "=== STUDENT SYLLABUS ===",
    studentText.slice(0, 6500),
  ].join("\n");
}

function safeParseJson<T>(raw: string): T {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    throw new Error("Model did not return valid JSON.");
  }
}

export interface OllamaCompareOptions {
  host: string;
  chatModel: string;
  embedModel?: string;
  useEmbeddings?: boolean;
  useChat?: boolean;
  threshold?: number;
  studentFiles?: StudentSyllabusFile[];
  studentInfo?: Partial<StudentInfo>;
  onProgress?: (message: string) => void;
}

export async function compareSyllabiOllama(
  studentText: string,
  reference: ReferenceCourse,
  options: OllamaCompareOptions
): Promise<ComparisonResult> {
  const {
    host,
    chatModel,
    useChat = true,
    threshold = 75,
    studentFiles,
    studentInfo,
    onProgress,
  } = options;

  const say = (msg: string) => onProgress?.(msg);

  // 1. Always compute the 100% reproducible, audit-proof deterministic score first.
  // Ollama NEVER modifies overallScore, topicScore, objectiveScore, or recommendation.
  say("Computing deterministic rubric score...");
  const deterministic = compareSyllabiLocal(
    studentText,
    reference,
    threshold,
    studentFiles,
    studentInfo
  );

  let aiSummary: string | null = null;
  let scheduleComparison: string | null = null;
  let textbookComparison: string | null = null;
  let assessmentComparison: string | null = null;
  let aiNote: string | null = null;

  if (useChat) {
    say(`Adding qualitative AI review with ${chatModel}...`);
    try {
      const raw = await ollamaChat(
        [
          {
            role: "user",
            content: buildQualitativePrompt(reference, studentText, deterministic),
          },
        ],
        chatModel,
        host,
        "json"
      );
      const parsed = safeParseJson<{
        summary?: string;
        schedule_comparison?: string;
        textbook_comparison?: string;
        assessment_comparison?: string;
      }>(raw);

      if (parsed.summary) aiSummary = String(parsed.summary);
      if (parsed.schedule_comparison) {
        scheduleComparison = String(parsed.schedule_comparison);
      }
      if (parsed.textbook_comparison) {
        textbookComparison = String(parsed.textbook_comparison);
      }
      if (parsed.assessment_comparison) {
        assessmentComparison = String(parsed.assessment_comparison);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      aiNote = `Qualitative AI review unavailable (${msg}); showing deterministic rubric score only.`;
    }
  }

  say("Finalizing report...");
  return {
    ...deterministic,
    method: `Deterministic Rubric NLP + Qualitative AI (${chatModel})`,
    usedAI: true,
    aiSummary,
    scheduleComparison,
    textbookComparison,
    assessmentComparison,
    aiNote,
  };
}

/**
 * Use local Ollama to extract a rich structured ReferenceCourse from any
 * raw syllabus text (used in the Reference Course Library creator).
 * Falls back cleanly to the offline heuristic parser if Ollama fails.
 */
export async function extractReferenceCourseWithOllama(
  rawText: string,
  host: string,
  chatModel: string,
  institutionFallback?: string
): Promise<ReferenceCourse> {
  const heuristic = parseSyllabusToReference(rawText, {
    institution: institutionFallback,
  });

  const prompt = [
    "Extract a structured course rubric from the following academic course syllabus.",
    "Return ONLY a JSON object with keys:",
    "  course_code: string (e.g. 'BIO 201' or 'EPI 501'),",
    "  course_name: string (full course title),",
    "  credits: number (default 3),",
    "  textbook: string,",
    "  topics: array of { topic: string, category: string, weight: number (0.5 to 1.0), keywords: string[] (5-10 domain terms/synonyms) },",
    "  learning_objectives: string[],",
    "  weekly_schedule: array of { week: number, topic: string, readings: string },",
    "  assessments: array of { type: string, weight: number, description: string }",
    "",
    "=== SYLLABUS TEXT ===",
    rawText.slice(0, 7500),
  ].join("\n");

  const raw = await ollamaChat([{ role: "user", content: prompt }], chatModel, host, "json");
  const parsed = safeParseJson<{
    course_code?: string;
    course_name?: string;
    credits?: number;
    textbook?: string;
    topics?: Array<{ topic: string; category?: string; weight?: number; keywords?: string[] }>;
    learning_objectives?: string[];
    weekly_schedule?: Array<{ week: number; topic: string; readings?: string }>;
    assessments?: Array<{ type: string; weight?: number; description?: string }>;
  }>(raw);

  return {
    id: `course-${Date.now()}`,
    courseCode: parsed.course_code?.trim() || heuristic.courseCode,
    courseName: parsed.course_name?.trim() || heuristic.courseName,
    institution: institutionFallback?.trim() || heuristic.institution,
    credits:
      typeof parsed.credits === "number" && parsed.credits > 0
        ? parsed.credits
        : heuristic.credits,
    textbook: parsed.textbook?.trim() || heuristic.textbook,
    topics:
      Array.isArray(parsed.topics) && parsed.topics.length > 0
        ? parsed.topics.map((t) => ({
            topic: String(t.topic),
            category: t.category ? String(t.category) : "Core",
            weight:
              typeof t.weight === "number" && t.weight > 0
                ? Math.min(1, Math.max(0.3, t.weight))
                : 1.0,
            keywords: Array.isArray(t.keywords)
              ? t.keywords.map(String).filter(Boolean)
              : [String(t.topic).toLowerCase()],
          }))
        : heuristic.topics,
    learningObjectives:
      Array.isArray(parsed.learning_objectives) && parsed.learning_objectives.length > 0
        ? parsed.learning_objectives.map(String)
        : heuristic.learningObjectives,
    weeklySchedule:
      Array.isArray(parsed.weekly_schedule) && parsed.weekly_schedule.length > 0
        ? parsed.weekly_schedule.map((w, idx) => ({
            week: typeof w.week === "number" ? w.week : idx + 1,
            topic: String(w.topic),
            readings: w.readings ? String(w.readings) : "-",
          }))
        : heuristic.weeklySchedule,
    assessments:
      Array.isArray(parsed.assessments) && parsed.assessments.length > 0
        ? parsed.assessments.map((a) => ({
            type: String(a.type),
            weight: typeof a.weight === "number" ? a.weight : 0,
            description: a.description ? String(a.description) : String(a.type),
          }))
        : heuristic.assessments,
    rawText,
    isBuiltIn: false,
    isAdHoc: false,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Grounded follow-up Q&A chat about the current evaluation via Ollama.
 */
export async function askEvaluationFollowUp(
  question: string,
  history: ChatMessage[],
  result: ComparisonResult,
  reference: ReferenceCourse,
  studentText: string,
  host: string,
  chatModel: string
): Promise<string> {
  const sysPrompt = [
    "You are assisting a faculty member reviewing an academic course waiver request.",
    "Answer concisely, accurately, and strictly based on the evaluation data and syllabus excerpts below.",
    "",
    `Reference Course: ${reference.courseName} (${reference.credits} credits)`,
    `Overall Match Score: ${result.overallScore}% (Recommendation: ${result.recommendation}, Approval Threshold: ${result.approveThreshold}%)`,
    `Topic Coverage: ${result.topicScore}% | Objective Alignment: ${result.objectiveScore}%`,
    `Strengths: ${result.strengths.length ? result.strengths.join("; ") : "None listed"}`,
    `Identified Gaps: ${result.gaps.length ? result.gaps.join("; ") : "None noted"}`,
    result.eligibility?.failedRules.length
      ? `Eligibility Policy Violations: ${result.eligibility.failedRules
          .map((f) => `${f.label}: ${f.message}`)
          .join("; ")}`
      : "",
    result.aiSummary ? `Prior AI Summary: ${result.aiSummary}` : "",
    reference.rawText ? `\nReference Syllabus Excerpt:\n${reference.rawText.slice(0, 2000)}` : "",
    `\nStudent Syllabus Excerpt:\n${studentText.slice(0, 3500)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: sysPrompt },
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: question },
  ];

  return ollamaChat(messages, chatModel, host);
}
