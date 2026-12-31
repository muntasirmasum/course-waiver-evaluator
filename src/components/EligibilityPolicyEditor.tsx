import React from "react";
import { ShieldCheck } from "lucide-react";
import type {
  CourseEligibilityPolicy,
  MinimumGradeOption,
  RequiredCourseLevel,
} from "../types";
import { MIN_GRADE_OPTIONS } from "../lib/nlpEngine";

interface EligibilityPolicyEditorProps {
  policy: CourseEligibilityPolicy | undefined;
  onChange: (next: CourseEligibilityPolicy) => void;
  title?: string;
  description?: string;
  compact?: boolean;
}

const RECENCY_OPTIONS = [
  { value: 0, label: "No recency limit" },
  { value: 3, label: "Within 3 years" },
  { value: 5, label: "Within 5 years" },
  { value: 7, label: "Within 7 years" },
  { value: 10, label: "Within 10 years" },
];

export const EligibilityPolicyEditor: React.FC<EligibilityPolicyEditorProps> = ({
  policy,
  onChange,
  title = "Waiver Eligibility Policy (Optional Gates)",
  description = "Entered student values that fall below these requirements will automatically flag the request as ineligible. Leave blank during review to score syllabus content only with a verification reminder.",
  compact = false,
}) => {
  const current: CourseEligibilityPolicy = {
    minGrade: policy?.minGrade ?? "",
    maxAgeYears: policy?.maxAgeYears ?? 0,
    minCredits: policy?.minCredits ?? 0,
    requiredLevel: policy?.requiredLevel ?? "any",
  };

  function update(patch: Partial<CourseEligibilityPolicy>) {
    onChange({ ...current, ...patch });
  }

  return (
    <div
      className={`rounded-xl border border-slate-200/90 bg-slate-50/70 dark:border-slate-700/80 dark:bg-slate-800/40 ${
        compact ? "p-3" : "p-3.5"
      }`}
    >
      <div className="mb-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          {title}
        </div>
        {description && (
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {description}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[10.5px] font-semibold text-slate-600 uppercase dark:text-slate-400">
            Minimum Grade
          </label>
          <select
            value={current.minGrade ?? ""}
            onChange={(e) =>
              update({ minGrade: e.target.value as MinimumGradeOption })
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {MIN_GRADE_OPTIONS.map((opt) => (
              <option key={opt.value || "none"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[10.5px] font-semibold text-slate-600 uppercase dark:text-slate-400">
            Max Course Age
          </label>
          <select
            value={current.maxAgeYears ?? 0}
            onChange={(e) =>
              update({ maxAgeYears: parseInt(e.target.value, 10) || 0 })
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {RECENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[10.5px] font-semibold text-slate-600 uppercase dark:text-slate-400">
            Minimum Credits
          </label>
          <input
            type="number"
            min={0}
            max={12}
            step={0.5}
            value={current.minCredits || ""}
            placeholder="0 (No limit)"
            onChange={(e) =>
              update({
                minCredits: e.target.value ? Math.max(0, parseFloat(e.target.value) || 0) : 0,
              })
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-[10.5px] font-semibold text-slate-600 uppercase dark:text-slate-400">
            Course Level
          </label>
          <select
            value={current.requiredLevel ?? "any"}
            onChange={(e) =>
              update({ requiredLevel: e.target.value as RequiredCourseLevel })
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="any">Any Level (Grad or Undergrad)</option>
            <option value="graduate">Graduate Level Required</option>
          </select>
        </div>
      </div>
    </div>
  );
};
