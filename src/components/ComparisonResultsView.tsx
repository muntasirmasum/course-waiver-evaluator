import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Cpu,
  Download,
  FileSignature,
  Fingerprint,
  GraduationCap,
  Layers,
  ListChecks,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Quote,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";
import type {
  AppSettings,
  ComparisonResult,
  CoverageStatus,
  InstructorDecision,
  ReferenceCourse,
  StudentInfo,
  UserRoleMode,
} from "../types";
import { buildDecisionEmailDraft } from "../lib/reportGenerator";

interface ComparisonResultsViewProps {
  result: ComparisonResult;
  studentInfo: StudentInfo;
  reference: ReferenceCourse;
  settings: AppSettings;
  roleMode: UserRoleMode;
  instructorDecision: InstructorDecision;
  instructorNotes: string;
  onChangeDecision: (decision: InstructorDecision) => void;
  onChangeNotes: (notes: string) => void;
  inputsCollapsed: boolean;
  onToggleInputs: () => void;
  onNextStudent: () => void;
  onSaveHtml: () => void;
  onPrintPdf: () => void;
  savingReport: boolean;
}

function StatusPill({ status }: { status: CoverageStatus }) {
  const styles: Record<CoverageStatus, string> = {
    Covered:
      "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30",
    Partial:
      "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30",
    Missing:
      "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function ScoreGaugeRing({
  score,
  recommendation,
}: {
  score: number;
  recommendation: ComparisonResult["recommendation"];
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const size = 76;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    recommendation === "Approve"
      ? "#10b981"
      : recommendation === "Needs Review"
      ? "#f59e0b"
      : "#ef4444";

  const textColor =
    recommendation === "Approve"
      ? "text-emerald-700 dark:text-emerald-300"
      : recommendation === "Needs Review"
      ? "text-amber-700 dark:text-amber-300"
      : "text-rose-700 dark:text-rose-300";

  return (
    <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200/80 dark:text-slate-700/80"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.55s ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-lg font-bold tracking-tight ${textColor}`}>
          {clamped}%
        </span>
        <span className="text-[8.5px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
          Match
        </span>
      </div>
    </div>
  );
}

const DECISIONS: Array<{
  value: InstructorDecision;
  label: string;
  activeCls: string;
}> = [
  {
    value: "Pending",
    label: "Advisory Only",
    activeCls:
      "border-slate-400 bg-slate-800 text-white dark:border-slate-500 dark:bg-slate-200 dark:text-slate-900",
  },
  {
    value: "Approved",
    label: "Approve Waiver",
    activeCls:
      "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600",
  },
  {
    value: "Conditionally Approved",
    label: "Conditional",
    activeCls:
      "border-amber-500 bg-amber-500 text-white dark:border-amber-500 dark:bg-amber-600",
  },
  {
    value: "Denied",
    label: "Deny Waiver",
    activeCls:
      "border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600",
  },
];

export const ComparisonResultsView: React.FC<ComparisonResultsViewProps> = ({
  result,
  studentInfo,
  reference,
  settings,
  roleMode,
  instructorDecision,
  instructorNotes,
  onChangeDecision,
  onChangeNotes,
  inputsCollapsed,
  onToggleInputs,
  onNextStudent,
  onSaveHtml,
  onPrintPdf,
  savingReport,
}) => {
  const isStudentMode = roleMode === "student";
  const [topicFilter, setTopicFilter] = useState<"All" | CoverageStatus>("All");
  const [expandedTopics, setExpandedTopics] = useState<Set<number>>(new Set());
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Reset expanded snippets when a new comparison arrives
  useEffect(() => {
    setExpandedTopics(new Set());
    setTopicFilter("All");
  }, [result.evaluatedAt]);

  function openEmailModal() {
    const draft = buildDecisionEmailDraft(result, studentInfo, reference, settings, {
      decision: instructorDecision,
      notes: instructorNotes,
    });
    setEmailSubject(draft.subject);
    setEmailBody(draft.body);
    setCopiedEmail(false);
    setEmailOpen(true);
  }

  async function handleCopyEmail() {
    const full = `Subject: ${emailSubject}\n\n${emailBody}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // Fallback for older webviews
      const ta = document.createElement("textarea");
      ta.value = full;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2200);
    }
  }

  function toggleTopicRow(index: number) {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const missingRequired = result.missingRequiredTopics ?? [];
  const totalRequiredCount = result.topicSummary.filter((r) => r.required).length;
  const eligibility = result.eligibility;
  const failedEligibility = eligibility?.failedRules ?? [];
  const unverifiedEligibility = eligibility?.unverifiedRules ?? [];

  const recStyles = {
    Approve: {
      banner:
        "border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white dark:border-emerald-800/70 dark:from-emerald-950/40 dark:to-slate-900",
      badge: "bg-emerald-600 text-white",
      icon: CheckCircle2,
      headline: isStudentMode
        ? "Strong Candidate to Submit a Waiver Request"
        : "Recommended for Waiver Approval",
      label: isStudentMode ? "Strong Match" : "Approve",
    },
    "Needs Review": {
      banner:
        "border-amber-200 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-800/70 dark:from-amber-950/40 dark:to-slate-900",
      badge: "bg-amber-500 text-white",
      icon: AlertCircle,
      headline: isStudentMode
        ? "Borderline Match — Include Additional Course Materials if Available"
        : missingRequired.length > 0
        ? "Required Competency Gap — Instructor Review Required"
        : "Borderline Match — Instructor Review Recommended",
      label: isStudentMode ? "Borderline Fit" : "Needs Review",
    },
    Deny: {
      banner:
        "border-rose-200 bg-gradient-to-br from-rose-50/90 to-white dark:border-rose-800/70 dark:from-rose-950/40 dark:to-slate-900",
      badge: "bg-rose-600 text-white",
      icon: XCircle,
      headline:
        failedEligibility.length > 0
          ? isStudentMode
            ? "Does Not Meet Course Waiver Eligibility Policy"
            : "Eligibility Policy Not Met — Waiver Not Recommended"
          : isStudentMode
          ? "Low Overlap — Unlikely to Qualify for a Waiver Alone"
          : "Insufficient Overlap — Waiver Not Recommended",
      label:
        failedEligibility.length > 0
          ? isStudentMode
            ? "Ineligible"
            : "Deny (Policy)"
          : isStudentMode
          ? "Low Match"
          : "Deny",
    },
  }[result.recommendation];

  const RecIcon = recStyles.icon;

  const filteredTopics =
    topicFilter === "All"
      ? result.topicSummary
      : result.topicSummary.filter((r) => r.status === topicFilter);

  const counts = {
    Covered: result.topicSummary.filter((r) => r.status === "Covered").length,
    Partial: result.topicSummary.filter((r) => r.status === "Partial").length,
    Missing: result.topicSummary.filter((r) => r.status === "Missing").length,
  };
  const totalTopics = Math.max(1, result.topicSummary.length);

  return (
    <div className="space-y-4">
      {/* Student Self-Check Disclaimer Banner */}
      {isStudentMode && (
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3.5 py-2.5 text-xs text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200">
          <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <div>
            <span className="font-semibold">Unofficial Student Self-Check:</span>{" "}
            This preview estimates how closely your prior coursework matches{" "}
            <strong>{reference.courseName}</strong> before you submit a formal
            waiver request. If you covered missing topics in a second course, try
            uploading both syllabi together. Only course faculty can approve a waiver.
          </div>
        </div>
      )}

      {/* Header + Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleInputs}
            title={inputsCollapsed ? "Show input sidebar" : "Expand report full-width"}
            className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-2xs transition hover:bg-slate-50 lg:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            {inputsCollapsed ? (
              <>
                <PanelLeftOpen className="h-3.5 w-3.5" />
                Inputs
              </>
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isStudentMode ? "Self-Check Summary" : "Evaluation Report"}
              </h2>
              {(result.studentFileCount ?? 1) > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  <Layers className="h-3 w-3" />
                  {result.studentFileCount} syllabi combined
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {studentInfo.name.trim() || "Student"} &rarr; {reference.courseName} &bull;{" "}
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {result.method}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onNextStudent}
            title={
              isStudentMode
                ? "Clear uploaded syllabi and check another course"
                : "Keep reference course & clear student syllabus for the next request"
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isStudentMode ? "Start Over" : "Next Student"}
          </button>
          {!isStudentMode && (
            <button
              type="button"
              onClick={openEmailModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-medium text-indigo-700 shadow-2xs transition hover:bg-indigo-100/70 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
            >
              <Mail className="h-3.5 w-3.5" />
              Email Draft
            </button>
          )}
          <button
            type="button"
            onClick={onSaveHtml}
            disabled={savingReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            {savingReport
              ? "Saving..."
              : isStudentMode
              ? "Save Summary"
              : "Save HTML"}
          </button>
          <button
            type="button"
            onClick={onPrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Course Eligibility Policy Gate Alert (Grade, Recency, Credits, Level) */}
      {failedEligibility.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="space-y-1">
            <div className="font-semibold">
              Course Eligibility Policy Not Met ({failedEligibility.length}{" "}
              requirement{failedEligibility.length === 1 ? "" : "s"} failed)
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[11.5px]">
              {failedEligibility.map((f) => (
                <li key={f.rule}>
                  <strong>{f.label}:</strong> {f.message}
                </li>
              ))}
            </ul>
            <p className="text-[11px] opacity-85">
              Syllabus content overlap ({result.overallScore}%) is still shown
              below for transparency, but the recommendation is set to{" "}
              <strong>Deny</strong> unless a departmental policy exception is granted.
            </p>
          </div>
        </div>
      )}

      {/* Unverified Eligibility Reminder (Content-only score when grade/year/credits/level not entered yet) */}
      {failedEligibility.length === 0 && unverifiedEligibility.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <span className="font-semibold">
              Syllabus Content Scored Only — Transcript Check Pending:
            </span>{" "}
            {unverifiedEligibility
              .map((u) => `${u.label} (${u.requirement})`)
              .join(", ")}{" "}
            not entered yet.{" "}
            {isStudentMode
              ? "Enter your grade, year taken, credits, and course level on the left to verify full eligibility."
              : "Verify on the student's transcript (or enter on the left) before final approval."}
          </div>
        </div>
      )}

      {/* Required Competency Gate Alert (prevents percentage hiding critical CEPH/concentration gaps) */}
      {missingRequired.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <div className="font-semibold">
              Missing {missingRequired.length} Required Competenc
              {missingRequired.length === 1 ? "y" : "ies"}:{" "}
              {missingRequired.join(", ")}
            </div>
            <p className="mt-0.5 text-[11.5px] opacity-90">
              {isStudentMode
                ? "These topics are marked as required for this course. Before applying, check whether another prior course covered them (you can upload multiple syllabi together) or gather supporting assignments."
                : "Because non-negotiable course competencies are missing, automated approval is held at Needs Review regardless of overall match percentage."}
            </p>
          </div>
        </div>
      )}

      {/* Warning Note if AI degraded */}
      {result.aiNote && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-semibold">AI Analysis Note:</span> {result.aiNote}
          </div>
        </div>
      )}

      {/* Main Verdict, Circular Score Gauge & Overlap Breakdown Dashboard Bar */}
      <div className={`rounded-2xl border p-4 shadow-2xs ${recStyles.banner}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <ScoreGaugeRing
              score={result.overallScore}
              recommendation={result.recommendation}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${recStyles.badge}`}
                >
                  <RecIcon className="h-3.5 w-3.5" />
                  {recStyles.label}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Target: &ge;{result.approveThreshold}%
                </span>
                {totalRequiredCount > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      missingRequired.length === 0
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                    }`}
                  >
                    {missingRequired.length === 0 ? (
                      <>
                        <ShieldCheck className="h-3 w-3" />
                        All {totalRequiredCount} Required Met
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3 w-3" />
                        {missingRequired.length}/{totalRequiredCount} Required Missing
                      </>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {recStyles.headline}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isStudentMode
                  ? "Unofficial estimate based on syllabus overlap. Final decisions rest with course faculty."
                  : "Advisory score combining weighted topic coverage (60%) and learning objectives (40%)."}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-white/90 px-3.5 py-2 ring-1 ring-slate-200/70 dark:bg-slate-800/90 dark:ring-slate-700/80">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <ListChecks className="h-3.5 w-3.5 text-indigo-500" />
                Topics
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                {result.topicScore}%
              </div>
            </div>
            <div className="rounded-xl bg-white/90 px-3.5 py-2 ring-1 ring-slate-200/70 dark:bg-slate-800/90 dark:ring-slate-700/80">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Target className="h-3.5 w-3.5 text-indigo-500" />
                Objectives
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                {result.objectiveScore}%
              </div>
            </div>
            {result.structuralScore !== null && (
              <div className="rounded-xl bg-white/90 px-3.5 py-2 ring-1 ring-slate-200/70 dark:bg-slate-800/90 dark:ring-slate-700/80">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-violet-500" />
                  AI Structural
                </div>
                <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {result.structuralScore}%
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Overlap vs. Non-Overlap Proportional Dashboard Bar */}
        {result.topicSummary.length > 0 && (
          <div className="mt-4 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Topic Overlap vs. Non-Overlap Breakdown
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {counts.Covered} Covered
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  {counts.Partial} Partial
                </span>
                <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  {counts.Missing} Missing
                </span>
              </div>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800">
              {counts.Covered > 0 && (
                <div
                  style={{ width: `${(counts.Covered / totalTopics) * 100}%` }}
                  className="bg-emerald-500 transition-all"
                  title={`${counts.Covered} Covered`}
                />
              )}
              {counts.Partial > 0 && (
                <div
                  style={{ width: `${(counts.Partial / totalTopics) * 100}%` }}
                  className="bg-amber-400 transition-all"
                  title={`${counts.Partial} Partial`}
                />
              )}
              {counts.Missing > 0 && (
                <div
                  style={{ width: `${(counts.Missing / totalTopics) * 100}%` }}
                  className="bg-rose-500 transition-all"
                  title={`${counts.Missing} Missing`}
                />
              )}
            </div>
          </div>
        )}

        {/* Course Eligibility Policy Checklist Strip */}
        {eligibility && eligibility.checks.length > 0 && (
          <div className="mt-3 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Course Eligibility Policy Check
              </span>
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {failedEligibility.length > 0
                  ? `${failedEligibility.length} failed`
                  : unverifiedEligibility.length > 0
                  ? `${eligibility.checks.length - unverifiedEligibility.length}/${eligibility.checks.length} verified`
                  : "All requirements met"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {eligibility.checks.map((c) => {
                const style =
                  c.status === "pass"
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : c.status === "fail"
                    ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                    : "border-slate-200 bg-white/80 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300";
                return (
                  <div
                    key={c.rule}
                    title={c.message}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${style}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">{c.label}</span>
                      {c.status === "pass" ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : c.status === "fail" ? (
                        <XCircle className="h-3 w-3 shrink-0 text-rose-600 dark:text-rose-400" />
                      ) : (
                        <AlertCircle className="h-3 w-3 shrink-0 text-amber-500" />
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[10.5px] opacity-85">
                      {c.actual} &bull; Req: {c.requirement}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Faculty Final Decision & Notes Card (Faculty Mode only) */}
      {!isStudentMode && (
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
              <FileSignature className="h-3.5 w-3.5 text-indigo-500" />
              Faculty Decision &amp; Notes
              <span className="font-normal text-slate-400 normal-case dark:text-slate-500">
                (included in exported report &amp; email)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DECISIONS.map((d) => {
                const active = instructorDecision === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => onChangeDecision(d.value)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? d.activeCls
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>
          <textarea
            value={instructorNotes}
            onChange={(e) => onChangeNotes(e.target.value)}
            rows={2}
            placeholder="Optional instructor rationale, conditions (e.g., complete screening module), or registrar notes..."
            className="mt-2.5 w-full resize-y rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
          />
        </div>
      )}

      {/* AI Narrative Summary (Strictly Qualitative — Does Not Alter Score) */}
      {result.aiSummary && (
        <div className="rounded-xl border border-indigo-100 bg-white p-4 shadow-2xs dark:border-indigo-900/60 dark:bg-slate-900">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-indigo-700 uppercase dark:text-indigo-400">
              <Sparkles className="h-3.5 w-3.5" />
              Qualitative AI Review
            </div>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              Advisory commentary — does not alter deterministic score
            </span>
          </div>
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {result.aiSummary}
          </p>
        </div>
      )}

      {/* Strengths & Gaps */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Key Strengths ({result.strengths.length})
          </div>
          {result.strengths.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {result.strengths.map((s, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              No fully covered strengths highlighted.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-rose-700 uppercase dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5" />
            Key Gaps Identified ({result.gaps.length})
          </div>
          {result.gaps.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {result.gaps.map((g, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              No major topic gaps identified.
            </p>
          )}
        </div>
      </div>

      {/* Deep Structural Cards (Ollama) */}
      {(result.scheduleComparison ||
        result.textbookComparison ||
        result.assessmentComparison) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {result.scheduleComparison && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                Schedule &amp; Coverage
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {result.scheduleComparison}
              </p>
            </div>
          )}
          {result.textbookComparison && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                Textbook &amp; Readings
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {result.textbookComparison}
              </p>
            </div>
          )}
          {result.assessmentComparison && (
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <ClipboardCheck className="h-3.5 w-3.5 text-indigo-500" />
                Assessment Rigor
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {result.assessmentComparison}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Topic Coverage Table with Click-to-Verify Syllabus Snippets */}
      {result.topicSummary.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-slate-800 uppercase dark:text-slate-200">
                Topic Coverage ({result.topicSummary.length})
              </h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Click any matched row to inspect excerpts from the student&apos;s syllabus
              </p>
            </div>
            <div className="flex items-center gap-1 text-[11px]">
              {(["All", "Covered", "Partial", "Missing"] as const).map((tab) => {
                const count =
                  tab === "All" ? result.topicSummary.length : counts[tab];
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTopicFilter(tab)}
                    className={`rounded-md px-2 py-0.5 font-medium transition ${
                      topicFilter === tab
                        ? "bg-slate-900 text-white dark:bg-indigo-600"
                        : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {tab} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Topic</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="w-36 px-3 py-2.5">Match</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTopics.map((row, i) => {
                  const hasSnippets =
                    Array.isArray(row.evidenceSnippets) &&
                    row.evidenceSnippets.length > 0;
                  const isOpen = expandedTopics.has(i);

                  return (
                    <React.Fragment key={i}>
                      <tr
                        onClick={() => hasSnippets && toggleTopicRow(i)}
                        className={`transition ${
                          hasSnippets
                            ? "cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                            : "hover:bg-slate-50/40 dark:hover:bg-slate-800/30"
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-start gap-1.5">
                            {hasSnippets ? (
                              <span className="mt-0.5 text-slate-400">
                                {isOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </span>
                            ) : (
                              <span className="w-3.5 shrink-0" />
                            )}
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                                <span>{row.topic}</span>
                                {row.required && (
                                  <span
                                    title="Required Competency"
                                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-amber-800 uppercase dark:bg-amber-950/70 dark:text-amber-300"
                                  >
                                    <ShieldCheck className="h-2.5 w-2.5" />
                                    Required
                                  </span>
                                )}
                              </div>
                              {row.matchedKeywords &&
                                row.matchedKeywords.length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {row.matchedKeywords.slice(0, 6).map((kw, k) => (
                                      <span
                                        key={k}
                                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                      >
                                        {kw}
                                      </span>
                                    ))}
                                    {row.matchedKeywords.length > 6 && (
                                      <span className="text-[10px] text-slate-400">
                                        +{row.matchedKeywords.length - 6} more
                                      </span>
                                    )}
                                  </div>
                                )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                          {row.category}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  row.status === "Covered"
                                    ? "bg-emerald-500"
                                    : row.status === "Partial"
                                    ? "bg-amber-400"
                                    : "bg-rose-400"
                                }`}
                                style={{ width: `${Math.min(100, row.matchPct)}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-medium text-slate-700 dark:text-slate-300">
                              {row.matchPct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <StatusPill status={row.status} />
                        </td>
                      </tr>

                      {hasSnippets && isOpen && (
                        <tr className="bg-indigo-50/40 dark:bg-indigo-950/30">
                          <td colSpan={4} className="px-6 py-2.5">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-indigo-700 uppercase dark:text-indigo-300">
                                <Quote className="h-3 w-3" />
                                Matched Excerpts in Student Syllabus
                              </div>
                              {row.evidenceSnippets!.map((snip, sIdx) => (
                                <div
                                  key={sIdx}
                                  className="rounded-lg border border-indigo-100 bg-white px-3 py-1.5 text-[11.5px] leading-relaxed text-slate-700 dark:border-indigo-900/60 dark:bg-slate-900 dark:text-slate-300"
                                >
                                  &ldquo;{snip}&rdquo;
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Learning Objectives Table */}
      {result.objSummary.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <h3 className="text-xs font-semibold tracking-wide text-slate-800 uppercase dark:text-slate-200">
              Learning Objectives Alignment ({result.objSummary.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Learning Objective</th>
                  <th className="w-32 px-3 py-2.5">Match</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.objSummary.map((row, i) => (
                  <tr
                    key={i}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      {row.objective}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              row.status === "Covered"
                                ? "bg-emerald-500"
                                : row.status === "Partial"
                                ? "bg-amber-400"
                                : "bg-rose-400"
                            }`}
                            style={{ width: `${Math.min(100, row.matchPct)}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-medium text-slate-700 dark:text-slate-300">
                          {row.matchPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <StatusPill status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit & Reproducibility Verification Stamp */}
      {result.rubricHash && result.syllabusHash && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 px-4 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong className="text-slate-800 dark:text-slate-200">
                Audit-Proof Reproducible Score:
              </strong>{" "}
              Any computer running{" "}
              <code className="rounded bg-white px-1 py-0.5 font-mono text-[10.5px] ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
                {result.engineVersion}
              </code>{" "}
              with matching fingerprints yields the exact same {result.overallScore}% score.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
            <span
              title="Rubric fingerprint — changes if any topic, keyword, weight, or required flag is edited"
              className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
            >
              {result.rubricHash}
            </span>
            <span
              title="Normalized student syllabus content fingerprint"
              className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
            >
              {result.syllabusHash}
            </span>
          </div>
        </div>
      )}

      {/* Decision Email Draft Modal */}
      {emailOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
          onClick={() => setEmailOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Student Decision Email Draft
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEmailOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                  Subject
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                  Email Body (editable before copying)
                </label>
                <textarea
                  rows={12}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Paste directly into Outlook, Gmail, or Apple Mail.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEmailOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied to Clipboard!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Subject &amp; Body
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
