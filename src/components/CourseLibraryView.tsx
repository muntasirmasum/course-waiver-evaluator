import React, { useRef, useState } from "react";
import {
  BookOpen,
  Download,
  Edit3,
  FolderDown,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CourseEligibilityPolicy,
  OllamaStatus,
  ReferenceCourse,
} from "../types";
import {
  computeRubricHash,
  formatEligibilityPolicySummary,
  parseSyllabusToReference,
  priorityLabel,
  weightToPriority,
} from "../lib/nlpEngine";
import { extractReferenceCourseWithOllama, pickDefaultChatModel } from "../lib/ollamaEngine";
import { DEFAULT_EPI501_COURSE } from "../data/defaultCourses";
import { SyllabusDropzone } from "./SyllabusDropzone";
import { TopicWeightingEditor } from "./TopicWeightingModal";
import { EligibilityPolicyEditor } from "./EligibilityPolicyEditor";

interface CourseLibraryViewProps {
  courses: ReferenceCourse[];
  onSaveCourses: (courses: ReferenceCourse[]) => void;
  ollamaStatus: OllamaStatus;
  ollamaHost: string;
  preferredChatModel: string;
  defaultInstitution: string;
  defaultEligibilityPolicy: CourseEligibilityPolicy;
}

export const CourseLibraryView: React.FC<CourseLibraryViewProps> = ({
  courses,
  onSaveCourses,
  ollamaStatus,
  ollamaHost,
  preferredChatModel,
  defaultInstitution,
  defaultEligibilityPolicy,
}) => {
  const [selectedId, setSelectedId] = useState<string>(courses[0]?.id ?? "");
  const [editing, setEditing] = useState<ReferenceCourse | null>(null);
  const [importText, setImportText] = useState("");
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const selected = courses.find((c) => c.id === selectedId) ?? courses[0] ?? null;
  const canUseAi = ollamaStatus.running && ollamaStatus.hasChat;

  function startNewCourse() {
    setImportText("");
    setImportFileName(null);
    setStatusMsg(null);
    setEditing({
      id: `course-${Date.now()}`,
      courseCode: "",
      courseName: "",
      institution: defaultInstitution || "",
      credits: 3,
      textbook: "",
      eligibilityPolicy: { ...defaultEligibilityPolicy },
      topics: [{ topic: "", category: "Core", weight: 1.0, keywords: [] }],
      learningObjectives: [""],
      weeklySchedule: [],
      assessments: [],
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    });
  }

  async function handleAutoExtract(useAi: boolean) {
    if (!importText.trim()) return;
    setExtracting(true);
    setStatusMsg(null);
    try {
      let parsed: ReferenceCourse;
      if (useAi && canUseAi) {
        const model = pickDefaultChatModel(ollamaStatus.installedChat, preferredChatModel);
        parsed = await extractReferenceCourseWithOllama(
          importText,
          ollamaHost,
          model,
          defaultInstitution
        );
        setStatusMsg(`Extracted ${parsed.topics.length} topics and ${parsed.learningObjectives.length} objectives using ${model}.`);
      } else {
        parsed = parseSyllabusToReference(importText, {
          institution: defaultInstitution,
        });
        parsed.isAdHoc = false;
        setStatusMsg(`Extracted ${parsed.topics.length} topics and ${parsed.learningObjectives.length} objectives offline. Review and refine below.`);
      }
      setEditing((prev) => ({
        ...parsed,
        id: prev?.id ?? `course-${Date.now()}`,
        eligibilityPolicy: prev?.eligibilityPolicy ?? {
          ...defaultEligibilityPolicy,
          minCredits: parsed.credits || defaultEligibilityPolicy.minCredits,
        },
        isBuiltIn: false,
        isAdHoc: false,
      }));
    } catch (err) {
      setStatusMsg(
        `AI extraction failed (${err instanceof Error ? err.message : "error"}); using offline parser instead.`
      );
      const fallback = parseSyllabusToReference(importText, {
        institution: defaultInstitution,
      });
      fallback.isAdHoc = false;
      setEditing((prev) => ({ ...fallback, id: prev?.id ?? `course-${Date.now()}` }));
    } finally {
      setExtracting(false);
    }
  }

  function handleSaveEdit() {
    if (!editing || !editing.courseName.trim()) return;
    const cleaned: ReferenceCourse = {
      ...editing,
      courseCode: editing.courseCode.trim() || "COURSE",
      courseName: editing.courseName.trim(),
      institution: editing.institution.trim(),
      textbook: editing.textbook.trim(),
      topics: editing.topics
        .filter((t) => t.topic.trim())
        .map((t) => ({
          ...t,
          topic: t.topic.trim(),
          category: t.category.trim() || "Core",
          keywords: t.keywords.map((k) => k.trim()).filter(Boolean),
        })),
      learningObjectives: editing.learningObjectives
        .map((o) => o.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString(),
    };

    const exists = courses.some((c) => c.id === cleaned.id);
    const updated = exists
      ? courses.map((c) => (c.id === cleaned.id ? cleaned : c))
      : [...courses, cleaned];

    onSaveCourses(updated);
    setSelectedId(cleaned.id);
    setEditing(null);
    setStatusMsg(null);
  }

  function handleDelete(id: string) {
    const remaining = courses.filter((c) => c.id !== id);
    onSaveCourses(remaining);
    if (selectedId === id) setSelectedId(remaining[0]?.id ?? "");
  }

  function handleRestoreExample() {
    if (courses.some((c) => c.id === DEFAULT_EPI501_COURSE.id)) {
      setSelectedId(DEFAULT_EPI501_COURSE.id);
      return;
    }
    const updated = [DEFAULT_EPI501_COURSE, ...courses];
    onSaveCourses(updated);
    setSelectedId(DEFAULT_EPI501_COURSE.id);
  }

  function handleExportAllJson() {
    const blob = new Blob([JSON.stringify(courses, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `department_course_repository_${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportJson(course: ReferenceCourse) {
    const blob = new Blob([JSON.stringify(course, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${course.courseCode.replace(/[^A-Za-z0-9]+/g, "_") || "course"}_rubric.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(file: File) {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as ReferenceCourse | ReferenceCourse[];
      const incoming = Array.isArray(parsed) ? parsed : [parsed];
      const valid = incoming
        .filter((c) => c && typeof c.courseName === "string")
        .map((c) => ({
          ...c,
          id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          isBuiltIn: false,
          isAdHoc: false,
        }));
      if (valid.length === 0) return;
      const updated = [...courses, ...valid];
      onSaveCourses(updated);
      setSelectedId(valid[0].id);
    } catch {
      setStatusMsg("Could not import JSON file. Make sure it is a valid exported course rubric.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Reference Course Library
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save reusable rubrics for courses you evaluate every semester, or import/export JSON rubrics to share with colleagues.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportJson(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          {courses.length > 0 && (
            <button
              type="button"
              onClick={handleExportAllJson}
              title="Export all saved courses as one shareable departmental repository file"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FolderDown className="h-3.5 w-3.5" />
              Export Repository
            </button>
          )}
          {!courses.some((c) => c.id === DEFAULT_EPI501_COURSE.id) && (
            <button
              type="button"
              onClick={handleRestoreExample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore EPI 501 Example
            </button>
          )}
          <button
            type="button"
            onClick={startNewCourse}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-2xs hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Reference Course
          </button>
        </div>
      </div>

      {editing ? (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {courses.some((c) => c.id === editing.id)
                ? "Edit Reference Course"
                : "Create Reference Course"}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Optional Auto-Extract from Syllabus */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                Quick Start: Auto-extract rubric from your syllabus (optional)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!importText.trim() || extracting}
                  onClick={() => void handleAutoExtract(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Extract Offline
                </button>
                {canUseAi && (
                  <button
                    type="button"
                    disabled={!importText.trim() || extracting}
                    onClick={() => void handleAutoExtract(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    {extracting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Extract with Ollama AI
                  </button>
                )}
              </div>
            </div>
            <SyllabusDropzone
              label="Home Course Syllabus"
              text={importText}
              fileName={importFileName}
              onChange={(t, f) => {
                setImportText(t);
                setImportFileName(f);
              }}
              compact
            />
            {statusMsg && (
              <p className="mt-2 text-xs font-medium text-indigo-800 dark:text-indigo-300">
                {statusMsg}
              </p>
            )}
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Course Code
              </label>
              <input
                type="text"
                value={editing.courseCode}
                onChange={(e) => setEditing({ ...editing, courseCode: e.target.value })}
                placeholder="e.g., BIO 201"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Course Name *
              </label>
              <input
                type="text"
                value={editing.courseName}
                onChange={(e) => setEditing({ ...editing, courseName: e.target.value })}
                placeholder="e.g., BIO 201: Molecular Biology"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Credits
              </label>
              <input
                type="number"
                min={1}
                max={12}
                step={0.5}
                value={editing.credits}
                onChange={(e) =>
                  setEditing({ ...editing, credits: parseFloat(e.target.value) || 3 })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Institution / Department
              </label>
              <input
                type="text"
                value={editing.institution}
                onChange={(e) => setEditing({ ...editing, institution: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Primary Textbook
              </label>
              <input
                type="text"
                value={editing.textbook}
                onChange={(e) => setEditing({ ...editing, textbook: e.target.value })}
                placeholder="Author, Title, Edition"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Rubric Version / Multi-Section Standard
              </label>
              <input
                type="text"
                value={editing.rubricVersion ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, rubricVersion: e.target.value })
                }
                placeholder="e.g., Fall 2026 Dept Standard (All Sections)"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Approved / Maintained By
              </label>
              <input
                type="text"
                value={editing.rubricApprovedBy ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, rubricApprovedBy: e.target.value })
                }
                placeholder="e.g., Curriculum Committee / Course Lead"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Course Waiver Eligibility Policy */}
          <EligibilityPolicyEditor
            policy={editing.eligibilityPolicy}
            onChange={(nextPolicy) =>
              setEditing({ ...editing, eligibilityPolicy: nextPolicy })
            }
          />

          {/* Guided Topic Weighting & Required Competency Editor */}
          <TopicWeightingEditor
            topics={editing.topics}
            onChange={(nextTopics) => setEditing({ ...editing, topics: nextTopics })}
            showGuideDefault
          />

          {/* Learning Objectives Editor */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-800 uppercase dark:text-slate-200">
              Learning Objectives (one per line)
            </label>
            <textarea
              rows={5}
              value={editing.learningObjectives.join("\n")}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  learningObjectives: e.target.value.split("\n"),
                })
              }
              placeholder="Enter one learning objective per line..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!editing.courseName.trim()}
              onClick={handleSaveEdit}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              Save Course to Library
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Course List */}
          <div className="space-y-2 lg:col-span-4">
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  selected?.id === c.id
                    ? "border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/20 dark:bg-indigo-950/40"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {c.courseCode}
                  </span>
                  {c.isBuiltIn && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      Built-in Example
                    </span>
                  )}
                </div>
                <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {c.courseName}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {c.topics.length} topics &bull; {c.learningObjectives.length} objectives &bull;{" "}
                  {c.credits} cr.
                </div>
              </button>
            ))}
          </div>

          {/* Course Detail */}
          <div className="lg:col-span-8">
            {selected ? (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {selected.courseName}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {selected.credits} credits &bull;{" "}
                      {selected.textbook || "No textbook specified"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px]">
                      <span
                        title="Audit fingerprint — verify colleagues across sections share this exact ID"
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {computeRubricHash(selected)}
                      </span>
                      {selected.rubricVersion && (
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {selected.rubricVersion}
                        </span>
                      )}
                      {selected.rubricApprovedBy && (
                        <span className="text-slate-500 dark:text-slate-400">
                          Maintained by: {selected.rubricApprovedBy}
                        </span>
                      )}
                      {formatEligibilityPolicySummary(selected.eligibilityPolicy).length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          Policy:{" "}
                          {formatEligibilityPolicySummary(
                            selected.eligibilityPolicy
                          ).join(" • ")}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleExportJson(selected)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" /> Export
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing({ ...selected })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(selected.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-slate-700 uppercase dark:text-slate-300">
                    Topics ({selected.topics.length})
                  </h3>
                  <div className="overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:bg-slate-800/70 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Topic</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2 text-right">Priority</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {selected.topics.map((t, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                                <span>{t.topic}</span>
                                {t.required && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 uppercase dark:bg-amber-950/70 dark:text-amber-300">
                                    <ShieldCheck className="h-2.5 w-2.5" />
                                    Required
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                                {t.keywords.slice(0, 7).join(", ")}
                                {t.keywords.length > 7 ? ` +${t.keywords.length - 7}` : ""}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                              {t.category}
                            </td>
                            <td className="px-3 py-2 text-right text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {priorityLabel(weightToPriority(t.weight))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selected.learningObjectives.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-slate-700 uppercase dark:text-slate-300">
                      Learning Objectives ({selected.learningObjectives.length})
                    </h3>
                    <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-700 dark:text-slate-300">
                      {selected.learningObjectives.map((obj, i) => (
                        <li key={i}>{obj}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No saved reference courses yet. Click "Add Reference Course" to create one.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
