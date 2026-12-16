import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, MessageSquare, Send } from "lucide-react";
import type {
  ChatMessage,
  ComparisonResult,
  OllamaStatus,
  ReferenceCourse,
} from "../types";
import { askEvaluationFollowUp } from "../lib/ollamaEngine";

interface ChatDrawerProps {
  result: ComparisonResult;
  reference: ReferenceCourse;
  studentText: string;
  ollamaStatus: OllamaStatus;
  ollamaHost: string;
  chatModel: string;
}

const QUICK_PROMPTS = [
  "Which gaps are most critical for waiving this course?",
  "Does the assessment rigor look comparable?",
  "Draft a 3-sentence waiver decision email to the student.",
];

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  result,
  reference,
  studentText,
  ollamaStatus,
  ollamaHost,
  chatModel,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // Reset conversation when a new evaluation runs
  useEffect(() => {
    setMessages([]);
  }, [result.evaluatedAt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const canChat = ollamaStatus.running && ollamaStatus.hasChat;

  async function sendQuestion(question: string) {
    const trimmed = question.trim();
    if (!trimmed || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    if (!canChat) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            "Local Ollama is not currently reachable. Start Ollama (or configure your campus Ollama server in Settings) to ask follow-up questions about evaluations.",
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    setBusy(true);
    try {
      const reply = await askEvaluationFollowUp(
        trimmed,
        messages,
        result,
        reference,
        studentText,
        ollamaHost,
        chatModel
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: reply,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: `Could not reach Ollama (${
            err instanceof Error ? err.message : "unknown error"
          }).`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print fixed right-5 bottom-4 z-30 w-96 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between bg-slate-900 px-4 py-2.5 text-left text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
      >
        <span className="flex items-center gap-2">
          <MessageSquare className="h-3.5 w-3.5 text-indigo-300" />
          Ask AI About This Evaluation
          {!canChat && (
            <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-normal text-slate-300">
              Ollama offline
            </span>
          )}
        </span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>

      {open && (
        <div className="flex h-80 flex-col">
          <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/70 p-3 dark:bg-slate-950/60">
            {messages.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {canChat
                    ? `Connected to local model ${chatModel}. Ask anything about the match score, missing topics, or syllabus details:`
                    : "Start Ollama locally or enter a campus Ollama URL in Settings to chat privately about evaluations."}
                </p>
                {canChat && (
                  <div className="flex flex-col gap-1.5">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendQuestion(q)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))
            )}
            {busy && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking...
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                canChat ? "Ask about gaps, schedule, rigor..." : "Ollama offline"
              }
              disabled={busy}
              className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
