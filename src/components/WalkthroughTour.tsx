import React, { useEffect, useLayoutEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  target?: string; // matches data-tour="..."
  preferredSide?: "right" | "left" | "bottom" | "top";
  icon: React.ElementType;
  requiresTab?: "evaluate" | "courses" | "history" | "settings";
}

export const WALKTHROUGH_STEPS: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to Course Waiver Evaluator",
    description:
      "Compare a student's prior course syllabus against your department's course syllabus to measure content overlap and generate a signed advisory waiver report in seconds.",
    tip: "Everything runs 100% locally on your computer (or your own campus Ollama server). Student syllabi are never uploaded to any cloud service.",
    icon: GraduationCap,
    requiresTab: "evaluate",
  },
  {
    id: "reference",
    title: "1. Pick or Upload the Reference Course",
    description:
      "Choose a saved course from your library (EPI 501 is pre-loaded), or toggle to 'Upload Syllabus' to drop any reference syllabus PDF, Word (.docx), or text file — a Guided Weighting Wizard automatically walks you through setting Low/Standard/Core weights and marking non-negotiable Required Competencies.",
    tip: "Save weighted rubrics to the Courses tab and export a shared JSON repository so multiple sections stay consistent.",
    target: "reference-section",
    preferredSide: "right",
    icon: BookOpen,
    requiresTab: "evaluate",
  },
  {
    id: "student",
    title: "2. Drop One or Multiple Student Syllabi",
    description:
      "Enter the student's details (prior course title and institution are auto-detected), then drop one or multiple prior syllabi (PDF, Word, or TXT) to evaluate whether 1 or 2+ prior courses together cover your course.",
    tip: "When multiple syllabi are combined, matched evidence excerpts tag which file covered each topic. Students can also switch to Student mode in the sidebar for an unofficial self-check.",
    target: "student-section",
    preferredSide: "right",
    icon: FileText,
    requiresTab: "evaluate",
  },
  {
    id: "engine",
    title: "3. Choose Engine & Approval Threshold",
    description:
      "Local NLP works instantly offline with zero setup. If Ollama is running locally (or on a campus server), you can select Ollama AI for semantic matching, schedule/textbook/assessment analysis, and follow-up Q&A.",
    tip: "Adjust the approval slider anytime (default: ≥75% Approve, 60–74% Needs Review, <60% Deny).",
    target: "engine-section",
    preferredSide: "right",
    icon: Sparkles,
    requiresTab: "evaluate",
  },
  {
    id: "results",
    title: "4. Review & Export the Waiver Report",
    description:
      "After clicking 'Compare Syllabi', this workspace displays the overall match score, advisory recommendation, covered vs. missing topics, and learning objective alignment. Export as a standalone HTML file or Print / Save as PDF with a faculty signature line.",
    target: "results-workspace",
    preferredSide: "left",
    icon: CheckCircle2,
    requiresTab: "evaluate",
  },
  {
    id: "courses",
    title: "5. Build a Reusable Course Library",
    description:
      "In the Courses tab, you can create saved rubrics for courses you review every fall and spring—even auto-extracting topics and objectives from your syllabus PDF—and export/import JSON rubrics to share with colleagues.",
    target: "nav-courses",
    preferredSide: "right",
    icon: BookOpen,
    requiresTab: "evaluate",
  },
  {
    id: "settings",
    title: "6. Personalize Branding & Optional Ollama AI",
    description:
      "Open Settings to add your University, Department, and Faculty name to exported reports, set your default approval threshold, or point to an on-premise Ollama server. You can replay this tour anytime from 'Quick Tour' in the sidebar.",
    target: "nav-settings",
    preferredSide: "right",
    icon: Settings,
    requiresTab: "evaluate",
  },
];

interface WalkthroughTourProps {
  open: boolean;
  onClose: () => void;
  onEnsureTab: (tab: "evaluate" | "courses" | "history" | "settings") => void;
  onLoadSampleDemo: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const WalkthroughTour: React.FC<WalkthroughTourProps> = ({
  open,
  onClose,
  onEnsureTab,
  onLoadSampleDemo,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);

  const step = WALKTHROUGH_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === WALKTHROUGH_STEPS.length - 1;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  // Ensure the right tab is visible for the active step
  useEffect(() => {
    if (!open || !step?.requiresTab) return;
    onEnsureTab(step.requiresTab);
  }, [open, step, onEnsureTab]);

  // Keyboard navigation (Esc, Left, Right)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        if (stepIndex < WALKTHROUGH_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          onClose();
        }
      } else if (e.key === "ArrowLeft" && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stepIndex, onClose]);

  // Track highlighted element geometry
  useLayoutEffect(() => {
    if (!open) return;

    function measure() {
      if (!step?.target) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!el) {
        setTargetRect(null);
        return;
      }
      el.scrollIntoView({ behavior: "auto", block: "nearest" });
      const r = el.getBoundingClientRect();
      const pad = 6;
      setTargetRect({
        top: Math.max(8, r.top - pad),
        left: Math.max(8, r.left - pad),
        width: Math.min(window.innerWidth - 16, r.width + pad * 2),
        height: Math.min(window.innerHeight - 16, r.height + pad * 2),
      });
    }

    const timer1 = window.setTimeout(measure, 40);
    const timer2 = window.setTimeout(measure, 220);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step]);

  if (!open || !step) return null;

  const Icon = step.icon;

  // Compute safe popover position next to spotlight rect
  const cardWidth = 370;
  const cardHeightEst = 265;
  let cardStyle: React.CSSProperties;

  if (!targetRect) {
    cardStyle = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: "min(460px, calc(100vw - 2rem))",
    };
  } else {
    const gap = 16;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = targetRect.left + targetRect.width + gap;
    let top = targetRect.top;

    if (step.preferredSide === "left" || left + cardWidth > vw - 16) {
      const tryLeft = targetRect.left - cardWidth - gap;
      if (tryLeft >= 16) {
        left = tryLeft;
      } else {
        // Fallback: center horizontally near top/bottom of spotlight
        left = Math.max(16, Math.min(vw - cardWidth - 16, targetRect.left));
        top =
          targetRect.top + targetRect.height + gap + cardHeightEst < vh
            ? targetRect.top + targetRect.height + gap
            : Math.max(16, targetRect.top - cardHeightEst - gap);
      }
    }

    // Clamp vertically inside viewport
    top = Math.max(16, Math.min(vh - cardHeightEst - 16, top));

    cardStyle = {
      top: `${top}px`,
      left: `${left}px`,
      width: `${cardWidth}px`,
    };
  }

  return (
    <div className="no-print fixed inset-0 z-50">
      {/* Backdrop or Spotlight Cutout */}
      {targetRect ? (
        <>
          {/* Clickable dim capture behind spotlight */}
          <div
            className="fixed inset-0"
            onClick={onClose}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none fixed rounded-xl ring-2 ring-indigo-400 transition-all duration-200 ease-out"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.56)",
            }}
          />
        </>
      ) : (
        <div
          className="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}

      {/* Walkthrough Popover Card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        style={cardStyle}
        className="fixed z-10 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl transition-all duration-200 dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Top Accent Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-white px-5 py-3.5 dark:border-slate-800 dark:from-indigo-950/60 dark:to-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
                <Compass className="h-3 w-3" />
                Quick Tour &bull; Step {stepIndex + 1} of {WALKTHROUGH_STEPS.length}
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Close tour (Esc)"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3 px-5 py-4">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {step.description}
          </p>

          {step.tip && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>{step.tip}</span>
            </div>
          )}

          {/* Optional Try Sample button on Welcome or Final Step */}
          {(isFirst || isLast) && (
            <div className="pt-0.5">
              <button
                type="button"
                onClick={() => {
                  onLoadSampleDemo();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100/70 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample Student Syllabus to Try Now
              </button>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          {/* Progress Dots */}
          <div className="flex items-center gap-1.5">
            {WALKTHROUGH_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? "w-5 bg-indigo-600"
                    : idx < stepIndex
                    ? "w-1.5 bg-indigo-300 dark:bg-indigo-500"
                    : "w-1.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {isFirst ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                Skip
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ArrowLeft className="h-3 w-3" />
                Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
              >
                Get Started
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(WALKTHROUGH_STEPS.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
              >
                {isFirst ? "Start Tour" : "Next"}
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
