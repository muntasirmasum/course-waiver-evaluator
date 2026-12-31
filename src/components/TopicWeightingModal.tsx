import React, { useMemo, useState } from "react";
import {
  BookmarkPlus,
  Check,
  HelpCircle,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { ReferenceCourse, TopicItem, TopicPriority } from "../types";
import { priorityToWeight, weightToPriority } from "../lib/nlpEngine";
import { EligibilityPolicyEditor } from "./EligibilityPolicyEditor";

interface TopicWeightingEditorProps {
  topics: TopicItem[];
  onChange: (topics: TopicItem[]) => void;
  showGuideDefault?: boolean;
}

const PRIORITY_OPTIONS: Array<{
  value: TopicPriority;
  label: string;
  weight: number;
  hint: string;
  activeCls: string;
}> = [
  {
    value: "supporting",
    label: "Low",
    weight: 0.4,
    hint: "Introductory / brief topic (0.4×)",
    activeCls:
      "bg-slate-700 text-white border-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200",
  },
  {
    value: "standard",
    label: "Standard",
    weight: 0.7,
    hint: "Regular weekly topic (0.7×)",
    activeCls:
      "bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500",
  },
  {
    value: "core",
    label: "Core",
    weight: 1.0,
    hint: "Essential / multi-week foundation (1.0×)",
    activeCls:
      "bg-purple-700 text-white border-purple-700 dark:bg-purple-600 dark:border-purple-600",
  },
];

/**
 * Reusable interactive Topic Weighting & Required Competency editor.
 * Used both in the Guided Weighting Wizard (when uploading a new reference syllabus)
 * and inside the Course Library editor.
 */
export const TopicWeightingEditor: React.FC<TopicWeightingEditorProps> = ({
  topics,
  onChange,
  showGuideDefault = true,
}) => {
  const [showGuide, setShowGuide] = useState(showGuideDefault);

  const totalWeight = useMemo(
    () => topics.reduce((sum, t) => sum + (t.weight || 0), 0),
    [topics]
  );

  const requiredCount = useMemo(
    () => topics.filter((t) => t.required).length,
    [topics]
  );

  function updateTopic(idx: number, patch: Partial<TopicItem>) {
    onChange(topics.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }

  function applyPreset(preset: "equal" | "core" | "clearRequired") {
    if (preset === "equal") {
      onChange(topics.map((t) => ({ ...t, weight: priorityToWeight("standard") })));
    } else if (preset === "core") {
      onChange(topics.map((t) => ({ ...t, weight: priorityToWeight("core") })));
    } else {
      onChange(topics.map((t) => ({ ...t, required: false })));
    }
  }

  return (
    <div className="space-y-3">
      {/* Header + Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-800 uppercase dark:text-slate-200">
            Topics, Weights &amp; Required Competencies ({topics.length})
          </span>
          {requiredCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              <ShieldAlert className="h-3 w-3" />
              {requiredCount} Required
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            {showGuide ? "Hide Guide" : "How to weight?"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => applyPreset("equal")}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            Equal Weights
          </button>
          <button
            type="button"
            onClick={() => applyPreset("core")}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            All Core
          </button>
          <button
            type="button"
            onClick={() =>
              onChange([
                ...topics,
                {
                  topic: "",
                  category: "Core",
                  weight: priorityToWeight("standard"),
                  keywords: [],
                  required: false,
                },
              ])
            }
            className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Plus className="h-3 w-3" /> Add Topic
          </button>
        </div>
      </div>

      {/* Plain-English Faculty Weighting Guide */}
      {showGuide && (
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3 text-[11.5px] leading-relaxed text-slate-700 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-slate-300">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200">
            <Scale className="h-3.5 w-3.5" />
            How Topic Weighting Works (Faculty Guide)
          </div>
          <p>
            Weights control how heavily each topic counts toward the{" "}
            <strong>Topic Coverage</strong> score (which is 60% of the overall score; Learning Objectives are 40%). You do not need weights to sum to 100 — the app automatically normalizes them and shows each topic&apos;s exact{" "}
            <strong>% share</strong> below:
          </p>
          <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
            <li>
              <strong className="text-purple-800 dark:text-purple-300">Core (1.0×):</strong>{" "}
              Essential multi-week pillars of the course.
            </li>
            <li>
              <strong className="text-indigo-700 dark:text-indigo-300">Standard (0.7×):</strong>{" "}
              Regular weekly topics (good default).
            </li>
            <li>
              <strong className="text-slate-700 dark:text-slate-200">Low (0.4×):</strong>{" "}
              Brief intro, review, or supplemental topics.
            </li>
            <li>
              <strong className="text-amber-700 dark:text-amber-300">Required (Shield):</strong>{" "}
              Must-cover CEPH / concentration competency — if missing, the app flags a Competency Alert and holds the verdict at <em>Needs Review</em> even above 75%.
            </li>
          </ul>
        </div>
      )}

      {/* Topics List */}
      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {topics.map((t, idx) => {
          const priority = weightToPriority(t.weight);
          const sharePct =
            totalWeight > 0 ? Math.round((t.weight / totalWeight) * 100) : 0;

          return (
            <div
              key={idx}
              className={`rounded-xl border p-2.5 transition ${
                t.required
                  ? "border-amber-300 bg-amber-50/40 dark:border-amber-800/70 dark:bg-amber-950/20"
                  : "border-slate-200/90 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/50"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={t.topic}
                  onChange={(e) => updateTopic(idx, { topic: e.target.value })}
                  placeholder="Topic name"
                  className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />

                {/* 3-Tier Priority Selector */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                  {PRIORITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.hint}
                      onClick={() =>
                        updateTopic(idx, { weight: opt.weight })
                      }
                      className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                        priority === opt.value
                          ? opt.activeCls
                          : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Live % Share Pill */}
                <span
                  title="Percentage of Topic Coverage score"
                  className="w-11 text-right font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  {sharePct}%
                </span>

                {/* Required Competency Toggle */}
                <button
                  type="button"
                  onClick={() => updateTopic(idx, { required: !t.required })}
                  title={
                    t.required
                      ? "Required Competency (click to unmark)"
                      : "Mark as non-negotiable Required Competency (CEPH / concentration)"
                  }
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition ${
                    t.required
                      ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-900/50 dark:text-amber-200"
                      : "border-slate-200 bg-white text-slate-400 hover:border-amber-300 hover:text-amber-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
                  }`}
                >
                  {t.required ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : (
                    <ShieldAlert className="h-3 w-3" />
                  )}
                  Req
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChange(topics.filter((_, i) => i !== idx))
                  }
                  title="Remove topic"
                  className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Keywords + Category Row */}
              <div className="mt-1.5 grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={t.keywords.join(", ")}
                  onChange={(e) =>
                    updateTopic(idx, {
                      keywords: e.target.value
                        .split(",")
                        .map((k) => k.trim()),
                    })
                  }
                  placeholder="Matching keywords / synonyms (comma-separated)"
                  className="col-span-9 rounded-md border border-slate-200/80 bg-white px-2 py-1 text-[11px] text-slate-600 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                />
                <input
                  type="text"
                  value={t.category}
                  onChange={(e) => updateTopic(idx, { category: e.target.value })}
                  placeholder="Category"
                  className="col-span-3 rounded-md border border-slate-200/80 bg-white px-2 py-1 text-[11px] text-slate-600 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface TopicWeightingModalProps {
  open: boolean;
  course: ReferenceCourse;
  onClose: () => void;
  onApply: (updated: ReferenceCourse) => void;
  onSaveToLibrary: (updated: ReferenceCourse) => void;
}

/**
 * Guided Weighting Walkthrough Modal that appears automatically when faculty
 * upload a new ad-hoc reference syllabus (or click "Review & Weight Topics").
 */
export const TopicWeightingModal: React.FC<TopicWeightingModalProps> = ({
  open,
  course,
  onClose,
  onApply,
  onSaveToLibrary,
}) => {
  const [draft, setDraft] = useState<ReferenceCourse>(course);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync draft when modal opens for a newly parsed syllabus
  React.useEffect(() => {
    if (open) {
      setDraft(course);
      setSavedNotice(false);
    }
  }, [open, course]);

  if (!open) return null;

  function cleanCourse(c: ReferenceCourse): ReferenceCourse {
    return {
      ...c,
      courseName: c.courseName.trim() || "Reference Course",
      topics: c.topics
        .filter((t) => t.topic.trim())
        .map((t) => ({
          ...t,
          topic: t.topic.trim(),
          category: t.category.trim() || "Core",
          keywords: t.keywords.map((k) => k.trim()).filter(Boolean),
        })),
      updatedAt: new Date().toISOString(),
    };
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-white px-5 py-4 dark:border-slate-800 dark:from-indigo-950/50 dark:to-slate-900">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
              <Scale className="h-3.5 w-3.5" />
              Guided Rubric Setup
            </div>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
              Review &amp; Weight Extracted Course Topics
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              We extracted {draft.topics.length} topics and{" "}
              {draft.learningObjectives.length} objectives from your uploaded syllabus.
              Assign topic importance and mark any non-negotiable competencies before comparing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Reference Course Name
              </label>
              <input
                type="text"
                value={draft.courseName}
                onChange={(e) =>
                  setDraft({ ...draft, courseName: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 uppercase dark:text-slate-400">
                Rubric Version / Section Note
              </label>
              <input
                type="text"
                value={draft.rubricVersion ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, rubricVersion: e.target.value })
                }
                placeholder="e.g., Dept Standard v1"
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <EligibilityPolicyEditor
            policy={draft.eligibilityPolicy}
            onChange={(nextPolicy) =>
              setDraft({ ...draft, eligibilityPolicy: nextPolicy })
            }
            compact
          />

          <TopicWeightingEditor
            topics={draft.topics}
            onChange={(nextTopics) => setDraft({ ...draft, topics: nextTopics })}
            showGuideDefault
          />
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => {
              const cleaned = cleanCourse({
                ...draft,
                id: `course-${Date.now()}`,
                isAdHoc: false,
                isBuiltIn: false,
              });
              onSaveToLibrary(cleaned);
              setSavedNotice(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Saved to Course Library!
              </>
            ) : (
              <>
                <BookmarkPlus className="h-3.5 w-3.5" />
                Save as Reusable Course Rubric
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              Use Default Weights
            </button>
            <button
              type="button"
              onClick={() => onApply(cleanCourse(draft))}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
            >
              Apply Weights &amp; Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
