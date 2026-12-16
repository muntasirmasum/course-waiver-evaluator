import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Upload,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { extractSyllabusFile, isUsableText } from "../lib/extractors";

interface SyllabusDropzoneProps {
  label: string;
  subtitle?: string;
  text: string;
  fileName: string | null;
  onChange: (text: string, fileName: string | null) => void;
  compact?: boolean;
}

export const SyllabusDropzone: React.FC<SyllabusDropzoneProps> = ({
  label,
  subtitle,
  text,
  fileName,
  onChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [pageCount, setPageCount] = useState<number | undefined>(undefined);

  async function handleFile(file: File) {
    setError(null);
    setWarning(null);
    setLoading(true);
    try {
      const doc = await extractSyllabusFile(file);
      setPageCount(doc.pageCount);
      if (doc.warning) setWarning(doc.warning);
      onChange(doc.text, doc.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract text from file.");
    } finally {
      setLoading(false);
    }
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setDragging(true);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      setMode("upload");
      void handleFile(file);
    }
  }

  function clearFile() {
    onChange("", null);
    setError(null);
    setWarning(null);
    setPageCount(undefined);
    setShowPreview(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  const usable = isUsableText(text);

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-xl border bg-white shadow-2xs transition dark:bg-slate-900 ${
        dragging
          ? "border-indigo-500 ring-2 ring-indigo-500/20"
          : "border-slate-200/90 dark:border-slate-800"
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
        <div>
          <div className="text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
            {label}
          </div>
          {subtitle && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              mode === "upload"
                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Upload className="h-3 w-3" />
            File
          </button>
          <button
            type="button"
            onClick={() => setMode("paste")}
            className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
              mode === "paste"
                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <ClipboardPaste className="h-3 w-3" />
            Paste
          </button>
        </div>
      </div>

      <div className="p-3">
        {mode === "upload" ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
            {!fileName && !text ? (
              <div
                onClick={() => inputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed text-center transition ${
                  compact ? "px-3 py-5" : "px-4 py-7"
                } ${
                  dragging
                    ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                }`}
              >
                <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400">
                  <Upload className="h-4 w-4" />
                </div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {loading
                    ? "Extracting text..."
                    : dragging
                    ? "Release to drop syllabus"
                    : "Drop syllabus here or click to browse"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                  Supports PDF, Word (.docx), or TXT — processed 100% locally
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        usable
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300"
                      }`}
                    >
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {fileName || "Pasted syllabus text"}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {usable && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Ready
                          </span>
                        )}
                        {pageCount && <span>{pageCount} pages</span>}
                        <span>{text.length.toLocaleString()} chars</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      className="rounded-md px-2 py-1 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={clearFile}
                      title="Remove syllabus"
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="mt-2 flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {showPreview ? (
                    <>
                      <ChevronUp className="h-3 w-3" /> Hide extracted preview
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3 w-3" /> Preview extracted text
                    </>
                  )}
                </button>

                {showPreview && (
                  <pre className="mt-2 max-h-40 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {text.slice(0, 3000)}
                    {text.length > 3000 ? "\n\n... (truncated preview)" : ""}
                  </pre>
                )}
              </div>
            )}
          </>
        ) : (
          <div>
            <textarea
              value={text}
              onChange={(e) => {
                setError(null);
                setWarning(null);
                onChange(e.target.value, null);
              }}
              placeholder="Paste the full syllabus text here (course description, weekly topics, learning objectives, textbook, assessments)..."
              rows={compact ? 5 : 7}
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100 focus:outline-none dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-indigo-900/40"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{text.length.toLocaleString()} characters</span>
              {text && (
                <button
                  type="button"
                  onClick={clearFile}
                  className="text-slate-400 hover:text-rose-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {warning && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{warning}</span>
          </div>
        )}
        {error && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
};
