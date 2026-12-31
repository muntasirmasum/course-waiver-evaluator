import React, { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  ShieldCheck,
  Sun,
  XCircle,
} from "lucide-react";
import type { AppSettings, OllamaStatus, ThemePreference } from "../types";
import { isTauriRuntime } from "../lib/ollamaEngine";
import { EligibilityPolicyEditor } from "./EligibilityPolicyEditor";

interface SettingsViewProps {
  settings: AppSettings;
  ollamaStatus: OllamaStatus;
  onSave: (next: AppSettings) => void;
  onRefreshOllama: (host: string) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  ollamaStatus,
  onSave,
  onRefreshOllama,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    onSave(draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  }

  async function handleTestOllama() {
    setTesting(true);
    try {
      await onRefreshOllama(draft.ollamaHost);
    } finally {
      setTesting(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Customize appearance, institution branding for printed reports, and your local or campus Ollama AI server.
          </p>
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
        >
          <Save className="h-3.5 w-3.5" />
          {savedToast ? "Saved!" : "Save Settings"}
        </button>
      </div>

      {/* Appearance Theme */}
      <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
          Appearance
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { value: "system", label: "Match System", icon: Monitor },
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
            ] as Array<{ value: ThemePreference; label: string; icon: React.ElementType }>
          ).map((opt) => {
            const Icon = opt.icon;
            const active = draft.theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  const next = { ...draft, theme: opt.value };
                  setDraft(next);
                  onSave(next);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Report Branding */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
          Institution &amp; Report Branding
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Institution / University Name
            </label>
            <input
              type="text"
              value={draft.institutionName}
              onChange={(e) =>
                setDraft({ ...draft, institutionName: e.target.value })
              }
              placeholder="e.g., University at Albany (SUNY)"
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Department / College / School
            </label>
            <input
              type="text"
              value={draft.departmentName}
              onChange={(e) =>
                setDraft({ ...draft, departmentName: e.target.value })
              }
              placeholder="e.g., College of Integrated Health Sciences"
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Evaluating Faculty Name (optional)
            </label>
            <input
              type="text"
              value={draft.evaluatorName}
              onChange={(e) =>
                setDraft({ ...draft, evaluatorName: e.target.value })
              }
              placeholder="Shown on exported waiver reports & email drafts"
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Report Header Title
            </label>
            <input
              type="text"
              value={draft.reportTitle}
              onChange={(e) =>
                setDraft({ ...draft, reportTitle: e.target.value })
              }
              placeholder="Course Waiver Evaluation Report"
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="pt-1">
          <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Default Waiver Approval Threshold</span>
            <span className="font-bold text-indigo-700 dark:text-indigo-400">
              {draft.defaultApproveThreshold}%
            </span>
          </label>
          <input
            type="range"
            min={50}
            max={95}
            step={5}
            value={draft.defaultApproveThreshold}
            onChange={(e) =>
              setDraft({
                ...draft,
                defaultApproveThreshold: parseInt(e.target.value, 10),
              })
            }
            className="w-full accent-indigo-600"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Approve &ge;{draft.defaultApproveThreshold}%, Needs Review{" "}
            {Math.max(0, draft.defaultApproveThreshold - 15)}–
            {draft.defaultApproveThreshold - 1}%, Deny &lt;
            {Math.max(0, draft.defaultApproveThreshold - 15)}%.
          </p>
        </div>

        <div className="pt-2">
          <EligibilityPolicyEditor
            policy={draft.defaultEligibilityPolicy}
            onChange={(nextPolicy) =>
              setDraft({ ...draft, defaultEligibilityPolicy: nextPolicy })
            }
            title="Default Departmental Waiver Eligibility Policy"
            description="Applied automatically to newly created or ad-hoc uploaded reference courses. Each saved course in the Course Library can override these rules individually."
            compact
          />
        </div>
      </section>

      {/* Local / Campus Ollama */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
              Local / On-Premise Ollama AI
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              ollamaStatus.running
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            {ollamaStatus.running ? (
              <>
                <CheckCircle2 className="h-3 w-3" /> Connected
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3" /> Not Detected
              </>
            )}
          </span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Ollama Server URL
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={draft.ollamaHost}
              onChange={(e) => setDraft({ ...draft, ollamaHost: e.target.value })}
              placeholder="http://localhost:11434"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => void handleTestOllama()}
              disabled={testing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
              Test Connection
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Defaults to <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">http://localhost:11434</code>. You can also point this to an internal campus/department Ollama server.
            {!isTauriRuntime() && (
              <>
                {" "}
                <strong>Web App note:</strong> Browsers require{" "}
                <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">
                  OLLAMA_ORIGINS=*
                </code>{" "}
                on Ollama for browser access (or use the desktop app for zero-config local AI).
              </>
            )}
          </p>
        </div>

        {ollamaStatus.running ? (
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Preferred Chat Model
              </label>
              <select
                value={draft.preferredChatModel}
                onChange={(e) =>
                  setDraft({ ...draft, preferredChatModel: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {ollamaStatus.installedChat.length === 0 ? (
                  <option value={draft.preferredChatModel}>No chat models found</option>
                ) : (
                  ollamaStatus.installedChat.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Preferred Embedding Model
              </label>
              <select
                value={draft.preferredEmbedModel}
                onChange={(e) =>
                  setDraft({ ...draft, preferredEmbedModel: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {ollamaStatus.installedEmbed.length === 0 ? (
                  <option value="">None installed (will use Local NLP for topics)</option>
                ) : (
                  ollamaStatus.installedEmbed.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <div className="font-semibold text-slate-700 dark:text-slate-100">
              Optional: Enable Local AI Evaluation
            </div>
            <p className="mt-1">
              The app works completely offline with <strong>Local NLP</strong>. For deeper semantic comparison of differently worded syllabi, install Ollama and pull:
            </p>
            <pre className="mt-2 rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-slate-100 dark:bg-slate-950">
{`ollama pull nomic-embed-text
ollama pull gemma3:12b   # or gemma3:27b`}
            </pre>
          </div>
        )}
      </section>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div>
          <div className="font-semibold">FERPA-Friendly Local Processing</div>
          <p className="mt-0.5 text-emerald-800/90 dark:text-emerald-300/90">
            All PDF/DOCX extraction, NLP scoring, saved course rubrics, and history stay strictly on your device (or your own on-premise Ollama server). Zero cloud APIs or external telemetry are used.
          </p>
        </div>
      </div>
    </form>
  );
};
