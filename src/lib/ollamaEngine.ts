import { invoke } from "@tauri-apps/api/core";
import type {
  ChatMessage,
  ComparisonResult,
  ObjectiveCoverageRow,
  OllamaStatus,
  ReferenceCourse,
  StudentSyllabusFile,
  TopicCoverageRow,
} from "../types";
import {
  compareSyllabiLocal,
  findEvidenceSnippets,
  parseSyllabusToReference,
  scoreToRecommendation,
  statusFromScore,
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

async function ollamaEmbed(
  text: string,
  model: string,
  host: string
): Promise<number[]> {
  const data = await ollamaRequest<{ embedding?: number[] }>(
    host,
    "/api/embeddings",
    "POST",
    { model, prompt: text.slice(0, 8000) },
    60000
  );
  if (!Array.isArray(data.embedding) || data.embedding.length === 0) {
    throw new Error("Empty embedding returned by Ollama.");
  }
  return data.embedding;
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

function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom === 0) return 0;
  return dot / denom;
}

/** Map nomic-embed cosine similarity (~0.40-0.75 for related academic content) to [0, 1]. */
function embedCredit(sim: number): number {
  return Math.min(1, Math.max(0, (sim - 0.4) / 0.35));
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

function buildAnalysisPrompt(ref: ReferenceCourse, studentText: string): string {
  return [
    "You are assisting academic faculty in evaluating a course waiver / transfer credit request.",
    "Compare the STUDENT SYLLABUS against the REFERENCE COURSE and judge whether the student's prior course covers equivalent content and rigor.",
    "",
    "Return ONLY a valid JSON object with these exact keys:",
    "  overall_alignment: integer 0-100 (how well the student course matches the reference course),",
    "  summary: 2-4 sentence overall academic assessment explaining whether a waiver is warranted,",
    "  schedule_comparison: concise comparison of weekly topics and depth of coverage,",
    "  textbook_comparison: concise comparison of textbooks, readings, or level of material,",
    "  assessment_comparison: concise comparison of exams, assignments, and rigor,",
    "  strengths: array of strings (key areas where the student's course aligns well),",
    "  gaps: array of strings (important reference topics or skills missing or under-covered).",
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
    embedModel = DEFAULT_EMBED_MODEL,
    useEmbeddings = true,
    useChat = true,
    threshold = 75,
    studentFiles,
    onProgress,
  } = options;

  const say = (msg: string) => onProgress?.(msg);

  // Start with local NLP baseline if embeddings aren't installed/available
  let topicSummary: TopicCoverageRow[] = [];
  let objSummary: ObjectiveCoverageRow[] = [];
  let topicScoreEmbed = 0;
  let objectiveScoreEmbed = 0;
  let embeddingScore = 0;
  let aiNote: string | null = null;

  if (useEmbeddings) {
    say("Embedding student syllabus...");
    const studentVec = await ollamaEmbed(studentText, embedModel, host);

    say(`Comparing ${reference.topics.length} topics semantically...`);
    let weightedCredit = 0;
    let totalWeight = 0;
    for (const t of reference.topics) {
      const topicStr = t.keywords.length
        ? `${t.topic}: ${t.keywords.join(", ")}`
        : t.topic;
      const vec = await ollamaEmbed(topicStr, embedModel, host);
      const credit = embedCredit(cosineSimilarity(studentVec, vec));
      weightedCredit += credit * t.weight;
      totalWeight += t.weight;
      topicSummary.push({
        topic: t.topic,
        category: t.category,
        weight: t.weight,
        required: Boolean(t.required),
        matchPct: Math.round(credit * 100),
        status: statusFromScore(credit, 1, 0.3),
        evidenceSnippets: findEvidenceSnippets(
          studentText,
          t.keywords.length ? t.keywords : [t.topic],
          2,
          studentFiles
        ),
      });
    }
    topicScoreEmbed = totalWeight > 0 ? (weightedCredit / totalWeight) * 100 : 0;

    if (reference.learningObjectives.length > 0) {
      say(`Comparing ${reference.learningObjectives.length} learning objectives...`);
      let objSum = 0;
      for (const obj of reference.learningObjectives) {
        const vec = await ollamaEmbed(obj, embedModel, host);
        const credit = embedCredit(cosineSimilarity(studentVec, vec));
        objSum += credit;
        objSummary.push({
          objective: obj,
          matchPct: Math.round(credit * 100),
          status: statusFromScore(credit, 1, 0.3),
        });
      }
      objectiveScoreEmbed = (objSum / reference.learningObjectives.length) * 100;
    } else if (reference.rawText) {
      const refVec = await ollamaEmbed(reference.rawText, embedModel, host);
      const docCredit = embedCredit(cosineSimilarity(studentVec, refVec));
      objectiveScoreEmbed = docCredit * 100;
      objSummary = [
        {
          objective: "Overall semantic syllabus alignment (document-level embedding)",
          matchPct: Math.round(objectiveScoreEmbed),
          status: statusFromScore(docCredit, 0.8, 0.4),
        },
      ];
    } else {
      objectiveScoreEmbed = topicScoreEmbed;
    }

    embeddingScore = 0.6 * topicScoreEmbed + 0.4 * objectiveScoreEmbed;
  } else {
    const localBaseline = compareSyllabiLocal(
      studentText,
      reference,
      threshold,
      studentFiles
    );
    topicSummary = localBaseline.topicSummary;
    objSummary = localBaseline.objSummary;
    topicScoreEmbed = localBaseline.topicScore;
    objectiveScoreEmbed = localBaseline.objectiveScore;
    embeddingScore = localBaseline.overallScore;
    aiNote =
      "No Ollama embedding model found (e.g. nomic-embed-text); combined Local NLP topic scoring with Ollama chat analysis.";
  }

  let aiSummary: string | null = null;
  let scheduleComparison: string | null = null;
  let textbookComparison: string | null = null;
  let assessmentComparison: string | null = null;
  let strengths = topicSummary
    .filter((t) => t.status === "Covered")
    .map((t) => t.topic);
  let gaps = topicSummary
    .filter((t) => t.status === "Missing")
    .map((t) => t.topic);
  let chatScore: number | null = null;

  if (useChat) {
    say(`Running deep analysis with ${chatModel}...`);
    try {
      const raw = await ollamaChat(
        [{ role: "user", content: buildAnalysisPrompt(reference, studentText) }],
        chatModel,
        host,
        "json"
      );
      const parsed = safeParseJson<{
        overall_alignment?: number;
        summary?: string;
        schedule_comparison?: string;
        textbook_comparison?: string;
        assessment_comparison?: string;
        strengths?: string[];
        gaps?: string[];
      }>(raw);

      if (typeof parsed.overall_alignment === "number" && Number.isFinite(parsed.overall_alignment)) {
        chatScore = Math.min(100, Math.max(0, Math.round(parsed.overall_alignment)));
      }
      if (parsed.summary) aiSummary = String(parsed.summary);
      if (parsed.schedule_comparison) scheduleComparison = String(parsed.schedule_comparison);
      if (parsed.textbook_comparison) textbookComparison = String(parsed.textbook_comparison);
      if (parsed.assessment_comparison) assessmentComparison = String(parsed.assessment_comparison);
      if (Array.isArray(parsed.strengths) && parsed.strengths.length > 0) {
        strengths = parsed.strengths.map(String);
      }
      if (Array.isArray(parsed.gaps) && parsed.gaps.length > 0) {
        gaps = parsed.gaps.map(String);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      aiNote = `Chat analysis unavailable, using embeddings only: ${msg}`;
    }
  }

  const overallScore =
    chatScore !== null
      ? Math.round(0.4 * embeddingScore + 0.6 * chatScore)
      : Math.round(embeddingScore);

  const missingRequiredTopics = topicSummary
    .filter((t) => t.required && t.status === "Missing")
    .map((t) => t.topic);

  let recommendation = scoreToRecommendation(overallScore, threshold);
  if (missingRequiredTopics.length > 0 && recommendation === "Approve") {
    recommendation = "Needs Review";
  }

  const fileNames = studentFiles?.map((f) => f.fileName).filter(Boolean);

  say("Finalizing report...");
  return {
    method: `Ollama AI (${chatModel})`,
    usedAI: true,
    overallScore,
    topicScore: Math.round(topicScoreEmbed),
    objectiveScore: Math.round(objectiveScoreEmbed),
    structuralScore: chatScore,
    recommendation,
    approveThreshold: threshold,
    topicSummary,
    objSummary,
    strengths,
    gaps,
    missingRequiredTopics,
    studentFileCount: fileNames?.length ?? 1,
    studentFileNames: fileNames,
    aiSummary,
    scheduleComparison,
    textbookComparison,
    assessmentComparison,
    aiNote,
    evaluatedAt: new Date().toISOString(),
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
