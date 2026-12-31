import React, { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Cpu,
  FileDiff,
  GraduationCap,
  Loader2,
  Monitor,
  Moon,
  RotateCcw,
  Scale,
  Settings as SettingsIcon,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UserCheck,
  Zap,
} from "lucide-react";
import type {
  AppSettings,
  ComparisonResult,
  CourseLevel,
  EvaluationRecord,
  InstructorDecision,
  LetterGrade,
  OllamaStatus,
  ReferenceCourse,
  StudentInfo,
  StudentSyllabusFile,
  ThemePreference,
  UserRoleMode,
} from "./types";
import {
  combineStudentSyllabi,
  compareSyllabiLocal,
  extractStudentMetadata,
  formatEligibilityPolicySummary,
  LETTER_GRADE_OPTIONS,
  parseSyllabusToReference,
} from "./lib/nlpEngine";
import {
  checkOllamaStatus,
  compareSyllabiOllama,
  isTauriRuntime,
  pickDefaultChatModel,
  pickDefaultEmbedModel,
} from "./lib/ollamaEngine";
import {
  buildReportBodyHtml,
  REPORT_STYLES,
  saveHtmlReport,
} from "./lib/reportGenerator";
import {
  hasSeenWalkthrough,
  loadCourses,
  loadHistory,
  loadSettings,
  markWalkthroughSeen,
  saveCourses,
  saveHistory,
  saveSettings,
} from "./lib/storage";
import { DEFAULT_EPI501_COURSE } from "./data/defaultCourses";
import { isUsableText } from "./lib/extractors";
import { SyllabusDropzone } from "./components/SyllabusDropzone";
import { MultiSyllabusDropzone } from "./components/MultiSyllabusDropzone";
import { TopicWeightingModal } from "./components/TopicWeightingModal";
import { ComparisonResultsView } from "./components/ComparisonResultsView";
import { ChatDrawer } from "./components/ChatDrawer";
import { CourseLibraryView } from "./components/CourseLibraryView";
import { HistoryView } from "./components/HistoryView";
import { SettingsView } from "./components/SettingsView";
import { WalkthroughTour } from "./components/WalkthroughTour";

const SAMPLE_STUDENT_SYLLABUS = `PH 502: Fundamentals of Epidemiologic Methods (3 Credits)
Department of Public Health, Sample State University
Required Text: Gordis Epidemiology, 6th Edition

Course Description:
Introduces graduate students to the principles and methods of epidemiology, including measures of disease frequency, measures of association, observational and experimental study designs, sources of bias and confounding, and causal inference in population health.

Learning Objectives:
1. Explain the definition, history, and core objectives of epidemiology in public health.
2. Describe public health problems by person, place, and time using descriptive epidemiology and surveillance data.
3. Calculate and interpret measures of disease frequency including incidence rate, cumulative incidence, prevalence proportion, mortality rate, and direct standardization.
4. Calculate and interpret measures of association and excess risk including relative risk, odds ratio, risk difference, and attributable risk.
5. Compare cross-sectional, ecologic, cohort, case-control, and randomized controlled trial (RCT) study designs.
6. Identify and mitigate selection bias, information bias, recall bias, misclassification, and confounding through stratification and adjustment.
7. Draw appropriate inferences from epidemiologic data using confidence intervals, p-values, and Bradford Hill criteria for causation.

Weekly Schedule:
Week 1: History of Epidemiology (John Snow, cholera) and Natural History of Disease
Week 2: Measures of Disease Frequency (Incidence, Prevalence, Person-Time)
Week 3: Direct and Indirect Standardization; Mortality and Morbidity Rates
Week 4: Descriptive Epidemiology (Person, Place, Time, Epidemic Curves, Outbreaks)
Week 5: Cross-Sectional Surveys and Ecologic Studies (Ecological Fallacy)
Week 6: Experimental Studies and Randomized Controlled Trials (Randomization, Blinding)
Week 7: Prospective and Retrospective Cohort Studies; Loss to Follow-Up
Week 8: Case-Control Studies, Control Selection, Matching, and Odds Ratios
Week 9: Measures of Comparison (Relative Risk, Rate Ratio, Attributable Fraction)
Week 10: Selection Bias, Information Bias, Recall Bias, and Misclassification
Week 11: Confounding, Stratification, Mantel-Haenszel Adjustment, and DAGs
Week 12: Random Error, Precision, Confidence Intervals, and Hypothesis Testing
Week 13: Causal Inference and Bradford Hill Criteria
Week 14: Critical Appraisal of Published Epidemiologic Studies

Assessments:
- Weekly Problem Sets & Calculations (30%)
- Midterm Examination (25%)
- Research Critique Paper (20%)
- Comprehensive Final Exam (25%)`;

type NavTab = "evaluate" | "courses" | "history" | "settings";
type ReferenceMode = "library" | "adhoc";
type ComparisonMethod = "nlp" | "ollama";

const EMPTY_OLLAMA: OllamaStatus = {
  running: false,
  hasEmbed: false,
  hasChat: false,
  installedChat: [],
  installedEmbed: [],
  models: [],
};

function detectInitialRoleMode(): UserRoleMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode")?.toLowerCase() === "student") return "student";
  } catch {
    // ignore
  }
  return "faculty";
}

export function App() {
  const [roleMode, setRoleMode] = useState<UserRoleMode>(detectInitialRoleMode);
  const [activeTab, setActiveTab] = useState<NavTab>("evaluate");
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [courses, setCourses] = useState<ReferenceCourse[]>(() => loadCourses());
  const [history, setHistory] = useState<EvaluationRecord[]>(() => loadHistory());

  // Reference source state
  const [refMode, setRefMode] = useState<ReferenceMode>("library");
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => loadCourses()[0]?.id ?? ""
  );
  const [adHocRefName, setAdHocRefName] = useState("");
  const [adHocRefText, setAdHocRefText] = useState("");
  const [adHocRefFile, setAdHocRefFile] = useState<string | null>(null);
  const [adHocParsedRef, setAdHocParsedRef] = useState<ReferenceCourse | null>(null);
  const [weightingModalOpen, setWeightingModalOpen] = useState(false);

  // Student syllabus (supports 1 or multiple uploaded syllabi!) & metadata state
  const [studentInfo, setStudentInfo] = useState<StudentInfo>({
    name: "",
    institution: "",
    courseName: "",
    gradeEarned: "",
    yearTaken: "",
    creditsEarned: "",
    courseLevel: "",
  });
  const [studentFiles, setStudentFiles] = useState<StudentSyllabusFile[]>([]);
  const [studentPastedText, setStudentPastedText] = useState("");
  const [autoDetectedHint, setAutoDetectedHint] = useState(false);

  // Engine & threshold state
  const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus>(EMPTY_OLLAMA);
  const [method, setMethod] = useState<ComparisonMethod>("nlp");
  const [chatModel, setChatModel] = useState<string>(settings.preferredChatModel);
  const [threshold, setThreshold] = useState<number>(settings.defaultApproveThreshold);

  // Run & faculty decision state
  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string>("");
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [evaluatedRef, setEvaluatedRef] = useState<ReferenceCourse | null>(null);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [instructorDecision, setInstructorDecision] =
    useState<InstructorDecision>("Pending");
  const [instructorNotes, setInstructorNotes] = useState<string>("");
  const [inputsCollapsed, setInputsCollapsed] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState<boolean>(
    () => !hasSeenWalkthrough() && detectInitialRoleMode() === "faculty"
  );

  const isStudentMode = roleMode === "student";

  // Effective combined student syllabus text
  const combinedStudentText = useMemo(() => {
    if (studentFiles.length > 0) return combineStudentSyllabi(studentFiles);
    return studentPastedText;
  }, [studentFiles, studentPastedText]);

  // Apply Light / Dark / System theme to <html>
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);

  const refreshOllama = useCallback(
    async (host: string) => {
      const status = await checkOllamaStatus(host);
      setOllamaStatus(status);
      if (status.running && status.hasChat) {
        const picked = pickDefaultChatModel(
          status.installedChat,
          settings.preferredChatModel
        );
        setChatModel(picked);
      } else {
        setMethod("nlp");
      }
    },
    [settings.preferredChatModel]
  );

  useEffect(() => {
    void refreshOllama(settings.ollamaHost);
    const id = window.setInterval(() => {
      void checkOllamaStatus(settings.ollamaHost).then(setOllamaStatus);
    }, 60000);
    return () => window.clearInterval(id);
  }, [settings.ollamaHost, refreshOllama]);

  // Prevent WebView from navigating to dropped files outside a dropzone
  useEffect(() => {
    const preventNav = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener("dragover", preventNav);
    window.addEventListener("drop", preventNav);
    return () => {
      window.removeEventListener("dragover", preventNav);
      window.removeEventListener("drop", preventNav);
    };
  }, []);

  // Keep selectedCourseId valid if courses list changes
  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  const selectedLibraryCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null,
    [courses, selectedCourseId]
  );

  const canRun = useMemo(() => {
    if (!isUsableText(combinedStudentText, 30)) return false;
    if (refMode === "library") return selectedLibraryCourse !== null;
    return isUsableText(adHocRefText, 30);
  }, [combinedStudentText, refMode, selectedLibraryCourse, adHocRefText]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  function handleSwitchRole(nextRole: UserRoleMode) {
    setRoleMode(nextRole);
    if (nextRole === "student") {
      setActiveTab("evaluate");
      setThreshold(settings.defaultApproveThreshold);
    }
  }

  function handleUpdateSettings(next: AppSettings) {
    setSettings(next);
    saveSettings(next);
    setThreshold(next.defaultApproveThreshold);
    if (next.preferredChatModel) setChatModel(next.preferredChatModel);
    if (next.ollamaHost !== settings.ollamaHost) {
      void refreshOllama(next.ollamaHost);
    }
  }

  function cycleTheme() {
    const order: ThemePreference[] = ["system", "light", "dark"];
    const nextTheme = order[(order.indexOf(settings.theme) + 1) % order.length];
    const next = { ...settings, theme: nextTheme };
    setSettings(next);
    saveSettings(next);
  }

  function handleUpdateCourses(next: ReferenceCourse[]) {
    setCourses(next);
    saveCourses(next);
  }

  // Handle uploading an ad-hoc reference syllabus: parse topics and automatically
  // launch the Guided Topic Weighting Wizard for faculty!
  function handleAdHocRefChange(text: string, fileName: string | null) {
    setAdHocRefText(text);
    setAdHocRefFile(fileName);
    if (!isUsableText(text, 30)) {
      setAdHocParsedRef(null);
      return;
    }
    const parsed = parseSyllabusToReference(text, {
      courseName:
        adHocRefName.trim() || fileName?.replace(/\.[^.]+$/, "") || undefined,
      institution: settings.institutionName || undefined,
    });
    parsed.eligibilityPolicy = {
      ...settings.defaultEligibilityPolicy,
      minCredits: parsed.credits || settings.defaultEligibilityPolicy.minCredits,
    };
    setAdHocParsedRef(parsed);
    if (!adHocRefName.trim() && parsed.courseName) {
      setAdHocRefName(parsed.courseName);
    }
    // Automatically walk faculty through topic weighting when a file is uploaded
    if (!isStudentMode && fileName) {
      setWeightingModalOpen(true);
    }
  }

  // Auto-detect student's prior course title, institution, credits, year & level
  function handleStudentFilesChange(nextFiles: StudentSyllabusFile[]) {
    setStudentFiles(nextFiles);
    if (nextFiles.length === 0) {
      setAutoDetectedHint(false);
      return;
    }
    const detectedTitles: string[] = [];
    let detectedInst: string | undefined;
    let totalCredits = 0;
    let hasCredits = false;
    let oldestYear: number | undefined;
    let detectedLevel: CourseLevel | undefined;

    for (const f of nextFiles) {
      const d = extractStudentMetadata(f.text, f.fileName);
      if (d.courseName) detectedTitles.push(d.courseName);
      if (!detectedInst && d.institution) detectedInst = d.institution;
      if (d.creditsEarned) {
        totalCredits += d.creditsEarned;
        hasCredits = true;
      }
      if (d.yearTaken && (oldestYear === undefined || d.yearTaken < oldestYear)) {
        oldestYear = d.yearTaken;
      }
      if (d.courseLevel === "undergraduate") {
        detectedLevel = "undergraduate";
      } else if (d.courseLevel === "graduate" && !detectedLevel) {
        detectedLevel = "graduate";
      }
    }

    if (
      detectedTitles.length > 0 ||
      detectedInst ||
      hasCredits ||
      oldestYear ||
      detectedLevel
    ) {
      setStudentInfo((prev) => ({
        ...prev,
        courseName: prev.courseName.trim()
          ? prev.courseName
          : detectedTitles.join(" + "),
        institution: prev.institution.trim()
          ? prev.institution
          : detectedInst ?? "",
        creditsEarned:
          prev.creditsEarned !== "" && prev.creditsEarned !== undefined
            ? prev.creditsEarned
            : hasCredits
            ? totalCredits
            : "",
        yearTaken:
          prev.yearTaken !== "" && prev.yearTaken !== undefined
            ? prev.yearTaken
            : oldestYear ?? "",
        courseLevel: prev.courseLevel || detectedLevel || "",
      }));
      setAutoDetectedHint(true);
    }
  }

  function handleNextStudent() {
    setStudentInfo({
      name: "",
      institution: "",
      courseName: "",
      gradeEarned: "",
      yearTaken: "",
      creditsEarned: "",
      courseLevel: "",
    });
    setStudentFiles([]);
    setStudentPastedText("");
    setAutoDetectedHint(false);
    setResult(null);
    setEvaluatedRef(null);
    setActiveRecordId(null);
    setInstructorDecision("Pending");
    setInstructorNotes("");
    setRunError(null);
    setInputsCollapsed(false);
    showToast(
      isStudentMode
        ? "Cleared — ready to check another course."
        : "Ready for next student syllabus."
    );
  }

  function persistDecisionToHistory(
    decision: InstructorDecision,
    notes: string,
    recordId: string | null
  ) {
    if (!recordId) return;
    setHistory((prev) => {
      const next = prev.map((r) =>
        r.id === recordId
          ? { ...r, instructorDecision: decision, instructorNotes: notes }
          : r
      );
      saveHistory(next);
      return next;
    });
  }

  function handleChangeDecision(decision: InstructorDecision) {
    setInstructorDecision(decision);
    persistDecisionToHistory(decision, instructorNotes, activeRecordId);
  }

  function handleChangeNotes(notes: string) {
    setInstructorNotes(notes);
    persistDecisionToHistory(instructorDecision, notes, activeRecordId);
  }

  async function handleRunComparison() {
    if (!canRun || running) return;
    setRunning(true);
    setRunError(null);
    setProgressMsg("Preparing syllabi...");

    try {
      const refCourse: ReferenceCourse =
        refMode === "library" && selectedLibraryCourse
          ? selectedLibraryCourse
          : adHocParsedRef
          ? {
              ...adHocParsedRef,
              courseName: adHocRefName.trim() || adHocParsedRef.courseName,
            }
          : {
              ...parseSyllabusToReference(adHocRefText, {
                courseName:
                  adHocRefName.trim() ||
                  adHocRefFile?.replace(/\.[^.]+$/, "") ||
                  undefined,
                institution: settings.institutionName || undefined,
              }),
              eligibilityPolicy: { ...settings.defaultEligibilityPolicy },
            };

      const effectiveThreshold = isStudentMode
        ? settings.defaultApproveThreshold
        : threshold;
      const activeFiles = studentFiles.length > 0 ? studentFiles : undefined;

      let compResult: ComparisonResult;
      const ollamaReady = ollamaStatus.running && ollamaStatus.hasChat;

      if (method === "ollama" && ollamaReady) {
        try {
          const embedModel = pickDefaultEmbedModel(
            ollamaStatus.installedEmbed,
            settings.preferredEmbedModel
          );
          compResult = await compareSyllabiOllama(combinedStudentText, refCourse, {
            host: settings.ollamaHost,
            chatModel: chatModel || pickDefaultChatModel(ollamaStatus.installedChat),
            embedModel,
            useEmbeddings: ollamaStatus.hasEmbed,
            useChat: true,
            threshold: effectiveThreshold,
            studentFiles: activeFiles,
            studentInfo,
            onProgress: (m) => setProgressMsg(m),
          });
        } catch (err) {
          compResult = compareSyllabiLocal(
            combinedStudentText,
            refCourse,
            effectiveThreshold,
            activeFiles,
            studentInfo
          );
          compResult.aiNote = `Ollama analysis failed (${
            err instanceof Error ? err.message : "connection error"
          }); fell back to Local NLP.`;
        }
      } else {
        setProgressMsg("Analyzing topics and learning objectives locally...");
        compResult = compareSyllabiLocal(
          combinedStudentText,
          refCourse,
          effectiveThreshold,
          activeFiles,
          studentInfo
        );
      }

      const recordId = `eval-${Date.now()}`;
      setEvaluatedRef(refCourse);
      setResult(compResult);
      setActiveRecordId(isStudentMode ? null : recordId);
      setInstructorDecision("Pending");
      setInstructorNotes("");

      if (!isStudentMode) {
        const record: EvaluationRecord = {
          id: recordId,
          createdAt: compResult.evaluatedAt,
          studentInfo: { ...studentInfo },
          referenceCourseName: refCourse.courseName,
          referenceCourseId: refCourse.id,
          isAdHoc: Boolean(refCourse.isAdHoc),
          result: compResult,
          instructorDecision: "Pending",
          instructorNotes: "",
        };
        const nextHistory = [record, ...history].slice(0, 50);
        setHistory(nextHistory);
        saveHistory(nextHistory);
      }
    } catch (err) {
      setRunError(
        err instanceof Error ? err.message : "Comparison failed unexpectedly."
      );
    } finally {
      setRunning(false);
      setProgressMsg("");
    }
  }

  async function handleSaveHtmlReport() {
    if (!result || !evaluatedRef) return;
    setSavingReport(true);
    try {
      const saved = await saveHtmlReport(result, studentInfo, evaluatedRef, settings, {
        decision: instructorDecision,
        notes: instructorNotes,
        roleMode,
      });
      if (saved) showToast(`Saved: ${saved.split(/[\\/]/).pop()}`);
    } catch (err) {
      showToast(
        `Could not save report: ${err instanceof Error ? err.message : "error"}`
      );
    } finally {
      setSavingReport(false);
    }
  }

  async function handlePrintPdf() {
    if (!result || !evaluatedRef) return;
    if (isTauriRuntime()) {
      try {
        await invoke("print_current_window");
        return;
      } catch (err) {
        showToast(
          `Could not open print dialog: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }
    }
    window.print();
  }

  function handleCloseTour() {
    markWalkthroughSeen(true);
    setTourOpen(false);
  }

  function handleLoadSampleDemo() {
    const sampleRef =
      courses.find((c) => c.id === DEFAULT_EPI501_COURSE.id) ??
      courses[0] ??
      DEFAULT_EPI501_COURSE;

    const sampleStudent: StudentInfo = {
      name: "Jordan Rivera (Sample)",
      institution: "Sample State University",
      courseName: "PH 502: Fundamentals of Epidemiologic Methods",
      gradeEarned: "A-",
      yearTaken: new Date().getFullYear() - 1,
      creditsEarned: 3,
      courseLevel: "graduate",
    };

    const sampleFile: StudentSyllabusFile = {
      id: "sample-ph502",
      fileName: "Sample_PH502_Syllabus.txt",
      text: SAMPLE_STUDENT_SYLLABUS,
    };

    setActiveTab("evaluate");
    setInputsCollapsed(false);
    setRefMode("library");
    setSelectedCourseId(sampleRef.id);
    setStudentInfo(sampleStudent);
    setStudentFiles([sampleFile]);
    setStudentPastedText("");
    setAutoDetectedHint(false);

    const demoResult = compareSyllabiLocal(
      SAMPLE_STUDENT_SYLLABUS,
      sampleRef,
      isStudentMode ? settings.defaultApproveThreshold : threshold,
      [sampleFile],
      sampleStudent
    );
    setEvaluatedRef(sampleRef);
    setResult(demoResult);
    setActiveRecordId(null);
    setInstructorDecision("Pending");
    setInstructorNotes("");
    showToast("Loaded sample syllabus & generated demo report.");
  }

  function handleOpenHistoryRecord(rec: EvaluationRecord) {
    setRoleMode("faculty");
    setStudentInfo(rec.studentInfo);
    setResult(rec.result);
    setActiveRecordId(rec.id);
    setInstructorDecision(rec.instructorDecision ?? "Pending");
    setInstructorNotes(rec.instructorNotes ?? "");
    const matchingCourse = courses.find((c) => c.id === rec.referenceCourseId);
    setEvaluatedRef(
      matchingCourse ?? {
        id: rec.referenceCourseId,
        courseCode: "REF",
        courseName: rec.referenceCourseName,
        institution: settings.institutionName || "Home Institution",
        credits: 3,
        textbook: "",
        topics: [],
        learningObjectives: [],
        weeklySchedule: [],
        assessments: [],
        isAdHoc: rec.isAdHoc,
      }
    );
    setActiveTab("evaluate");
  }

  const printableHtml = useMemo(() => {
    if (!result || !evaluatedRef) return "";
    return buildReportBodyHtml(result, studentInfo, evaluatedRef, settings, {
      decision: instructorDecision,
      notes: instructorNotes,
      roleMode,
    });
  }, [
    result,
    evaluatedRef,
    studentInfo,
    settings,
    instructorDecision,
    instructorNotes,
    roleMode,
  ]);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }> = isStudentMode
    ? [{ id: "evaluate", label: "Self-Check", icon: GraduationCap }]
    : [
        { id: "evaluate", label: "Evaluate", icon: Scale },
        { id: "courses", label: "Courses", icon: BookOpen, badge: courses.length },
        { id: "history", label: "History", icon: Clock, badge: history.length || undefined },
        { id: "settings", label: "Settings", icon: SettingsIcon },
      ];

  const ThemeIcon =
    settings.theme === "dark" ? Moon : settings.theme === "light" ? Sun : Monitor;
  const themeLabel =
    settings.theme === "dark"
      ? "Dark"
      : settings.theme === "light"
      ? "Light"
      : "System";

  const adHocReqCount =
    adHocParsedRef?.topics.filter((t) => t.required).length ?? 0;

  return (
    <>
      <div className="no-print flex h-screen w-screen overflow-hidden bg-[#f6f7f9] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {/* Compact macOS/Windows Left Navigation Rail */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-slate-200/90 bg-[#eceff4]/70 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-2.5 border-b border-slate-200/80 px-4 py-3.5 dark:border-slate-800">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Course Waiver
              </div>
              <div className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {settings.departmentName ||
                  settings.institutionName ||
                  "Syllabus Evaluator"}
              </div>
            </div>
          </div>

          {/* Role Mode Switch: Faculty Review vs Student Self-Check */}
          <div className="border-b border-slate-200/80 p-2.5 dark:border-slate-800">
            <div className="grid grid-cols-2 rounded-lg bg-slate-200/75 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
              <button
                type="button"
                onClick={() => handleSwitchRole("faculty")}
                className={`flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
                  !isStudentMode
                    ? "bg-white text-indigo-700 shadow-2xs dark:bg-slate-700 dark:text-indigo-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <UserCheck className="h-3 w-3" />
                Faculty
              </button>
              <button
                type="button"
                onClick={() => handleSwitchRole("student")}
                className={`flex items-center justify-center gap-1 rounded-md py-1.5 transition ${
                  isStudentMode
                    ? "bg-white text-sky-700 shadow-2xs dark:bg-slate-700 dark:text-sky-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <GraduationCap className="h-3 w-3" />
                Student
              </button>
            </div>
          </div>

          <nav className="flex-1 space-y-1 p-2.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-white text-indigo-700 shadow-2xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-indigo-300 dark:ring-slate-700"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                          : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            {isStudentMode && (
              <div className="mt-3 rounded-xl border border-sky-200/80 bg-sky-50/70 p-2.5 text-[11px] leading-relaxed text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
                <div className="font-semibold">Student Self-Check</div>
                <p className="mt-0.5 opacity-90">
                  Check how closely your prior course(s) align before submitting an official waiver request.
                </p>
              </div>
            )}
          </nav>

          {/* Quick Tour, Theme Switcher & Engine Status Footer */}
          <div className="space-y-1.5 border-t border-slate-200/80 p-3 dark:border-slate-800">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setRoleMode("faculty");
                  setActiveTab("evaluate");
                  setInputsCollapsed(false);
                  setTourOpen(true);
                }}
                className="flex flex-1 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-600 transition hover:bg-white/80 hover:text-indigo-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
              >
                <Compass className="h-3.5 w-3.5 text-indigo-500" />
                Quick Tour
              </button>
              <button
                type="button"
                onClick={cycleTheme}
                title={`Theme: ${themeLabel} (click to switch)`}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 transition hover:bg-white/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ThemeIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => !isStudentMode && setActiveTab("settings")}
              className="flex w-full items-center gap-2 rounded-lg bg-white/80 px-2.5 py-2 text-left ring-1 ring-slate-200/70 transition hover:bg-white dark:bg-slate-800/80 dark:ring-slate-700 dark:hover:bg-slate-800"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  ollamaStatus.running && ollamaStatus.hasChat
                    ? "bg-emerald-500"
                    : "bg-slate-400"
                }`}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {ollamaStatus.running && ollamaStatus.hasChat
                    ? "Ollama AI Ready"
                    : "Local NLP Mode"}
                </div>
                <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {ollamaStatus.running && ollamaStatus.hasChat
                    ? chatModel
                    : "100% offline • No cloud"}
                </div>
              </div>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 overflow-hidden">
          {activeTab === "evaluate" && (
            <div className="flex h-full flex-col lg:flex-row">
              {/* Left Input Panel (collapsible once a report is open) */}
              {(!inputsCollapsed || !result) && (
                <div className="w-full shrink-0 overflow-y-auto border-b border-slate-200/90 bg-[#f8f9fb] p-4 lg:w-[410px] lg:border-r lg:border-b-0 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="space-y-4">
                    {/* Step 1: Reference Course */}
                    <div className="space-y-2" data-tour="reference-section">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                          1. Course to Waive (Reference)
                        </span>
                        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-medium dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => setRefMode("library")}
                            className={`rounded-md px-2 py-0.5 transition ${
                              refMode === "library"
                                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                            }`}
                          >
                            Saved Course
                          </button>
                          <button
                            type="button"
                            onClick={() => setRefMode("adhoc")}
                            className={`rounded-md px-2 py-0.5 transition ${
                              refMode === "adhoc"
                                ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                            }`}
                          >
                            Upload Syllabus
                          </button>
                        </div>
                      </div>

                      {refMode === "library" ? (
                        <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                          <select
                            value={selectedCourseId}
                            onChange={(e) => setSelectedCourseId(e.target.value)}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            {courses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.courseName}
                              </option>
                            ))}
                          </select>
                          {selectedLibraryCourse && (
                            <div className="mt-2 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span>
                                  {selectedLibraryCourse.topics.length} topics &bull;{" "}
                                  {
                                    selectedLibraryCourse.topics.filter(
                                      (t) => t.required
                                    ).length
                                  }{" "}
                                  required
                                </span>
                                {!isStudentMode && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab("courses")}
                                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                                  >
                                    Edit weights / policy
                                  </button>
                                )}
                              </div>
                              {formatEligibilityPolicySummary(
                                selectedLibraryCourse.eligibilityPolicy
                              ).length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                                  <span className="font-semibold text-slate-400 uppercase dark:text-slate-500">
                                    Policy:
                                  </span>
                                  {formatEligibilityPolicySummary(
                                    selectedLibraryCourse.eligibilityPolicy
                                  ).map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={adHocRefName}
                            onChange={(e) => setAdHocRefName(e.target.value)}
                            placeholder="Target course name (optional, auto-detected)"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                          />
                          <SyllabusDropzone
                            label="Reference Course Syllabus"
                            subtitle="Department syllabus for the course to waive"
                            text={adHocRefText}
                            fileName={adHocRefFile}
                            onChange={handleAdHocRefChange}
                            compact
                          />
                          {!isStudentMode && adHocParsedRef && (
                            <button
                              type="button"
                              onClick={() => setWeightingModalOpen(true)}
                              className="flex w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100/80 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                            >
                              <span className="flex items-center gap-1.5">
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Review &amp; Weight Topics (
                                {adHocParsedRef.topics.length})
                              </span>
                              <span className="text-[10.5px] font-medium opacity-80">
                                {adHocReqCount > 0
                                  ? `${adHocReqCount} required`
                                  : "Set priorities"}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Step 2: Student Details & Multi-Syllabus Dropzone */}
                    <div className="space-y-2" data-tour="student-section">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                          {isStudentMode
                            ? "2. Your Prior Coursework"
                            : "2. Student Waiver Request"}
                        </span>
                        {(combinedStudentText ||
                          studentInfo.name ||
                          studentInfo.courseName) && (
                          <button
                            type="button"
                            onClick={handleNextStudent}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <RotateCcw className="h-3 w-3" />
                            {isStudentMode ? "Clear" : "Next Student"}
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                        <input
                          type="text"
                          value={studentInfo.name}
                          onChange={(e) =>
                            setStudentInfo({ ...studentInfo, name: e.target.value })
                          }
                          placeholder={
                            isStudentMode
                              ? "Your Name (optional)"
                              : "Student Name (e.g., Jane Doe)"
                          }
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={studentInfo.institution}
                            onChange={(e) => {
                              setAutoDetectedHint(false);
                              setStudentInfo({
                                ...studentInfo,
                                institution: e.target.value,
                              });
                            }}
                            placeholder="Prior Institution"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                          />
                          <input
                            type="text"
                            value={studentInfo.courseName}
                            onChange={(e) => {
                              setAutoDetectedHint(false);
                              setStudentInfo({
                                ...studentInfo,
                                courseName: e.target.value,
                              });
                            }}
                            placeholder="Prior Course Title(s)"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                          />
                        </div>
                        {/* Optional Transcript / Eligibility Policy Fields */}
                        <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                            <span>Prior Course Eligibility (Optional)</span>
                            {studentFiles.length > 1 && (
                              <span className="font-normal normal-case">
                                Combined cr. / lowest grade
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label="Grade Earned"
                              value={studentInfo.gradeEarned ?? ""}
                              onChange={(e) =>
                                setStudentInfo({
                                  ...studentInfo,
                                  gradeEarned: e.target.value as LetterGrade | "",
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            >
                              <option value="">Grade Earned...</option>
                              {LETTER_GRADE_OPTIONS.map((g) => (
                                <option key={g.value} value={g.value}>
                                  Grade: {g.label}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label="Course Level"
                              value={studentInfo.courseLevel ?? ""}
                              onChange={(e) =>
                                setStudentInfo({
                                  ...studentInfo,
                                  courseLevel: e.target.value as CourseLevel | "",
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            >
                              <option value="">Course Level...</option>
                              <option value="graduate">Level: Graduate</option>
                              <option value="undergraduate">
                                Level: Undergraduate
                              </option>
                            </select>

                            <input
                              type="number"
                              min={1990}
                              max={new Date().getFullYear() + 1}
                              value={studentInfo.yearTaken ?? ""}
                              onChange={(e) =>
                                setStudentInfo({
                                  ...studentInfo,
                                  yearTaken: e.target.value
                                    ? parseInt(e.target.value, 10)
                                    : "",
                                })
                              }
                              placeholder="Year Taken (e.g., 2024)"
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                            />

                            <input
                              type="number"
                              min={0.5}
                              max={18}
                              step={0.5}
                              value={studentInfo.creditsEarned ?? ""}
                              onChange={(e) =>
                                setStudentInfo({
                                  ...studentInfo,
                                  creditsEarned: e.target.value
                                    ? parseFloat(e.target.value)
                                    : "",
                                })
                              }
                              placeholder="Credits (e.g., 3)"
                              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-1.5 text-xs focus:border-indigo-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                            />
                          </div>
                        </div>

                        {autoDetectedHint && (
                          <div className="text-[10.5px] text-indigo-600 dark:text-indigo-400">
                            Auto-filled course details from syllabus header — enter grade &amp; verify if needed.
                          </div>
                        )}
                      </div>

                      <MultiSyllabusDropzone
                        label={
                          isStudentMode
                            ? "Your Prior Syllabus File(s)"
                            : "Student's Prior Syllabus File(s)"
                        }
                        subtitle="Upload 1 or combine multiple prior courses"
                        files={studentFiles}
                        pastedText={studentPastedText}
                        onChangeFiles={handleStudentFilesChange}
                        onChangePastedText={setStudentPastedText}
                      />
                    </div>

                    {/* Step 3: Method & Threshold */}
                    <div
                      className="space-y-2.5 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                      data-tour="engine-section"
                    >
                      <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                        {isStudentMode
                          ? "3. Run Self-Check"
                          : "3. Comparison Engine & Threshold"}
                      </div>

                      {!isStudentMode && (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setMethod("nlp")}
                              className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                                method === "nlp"
                                  ? "border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/20 dark:bg-indigo-950/50"
                                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                <Zap className="h-3.5 w-3.5 text-amber-500" />
                                Deterministic
                              </div>
                              <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                100% Reproducible
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={!ollamaStatus.running || !ollamaStatus.hasChat}
                              onClick={() => setMethod("ollama")}
                              className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                                method === "ollama"
                                  ? "border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/20 dark:bg-indigo-950/50"
                                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                              } disabled:cursor-not-allowed disabled:opacity-45`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                <Cpu className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                + AI Notes
                              </div>
                              <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                {ollamaStatus.running && ollamaStatus.hasChat
                                  ? "Same Score + Review"
                                  : "Ollama offline"}
                              </span>
                            </button>
                          </div>

                          {method === "ollama" &&
                            ollamaStatus.installedChat.length > 0 && (
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                                  Ollama Chat Model
                                </label>
                                <select
                                  value={chatModel}
                                  onChange={(e) => setChatModel(e.target.value)}
                                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                >
                                  {ollamaStatus.installedChat.map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                          <div>
                            <div className="mb-1 flex items-center justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-400">
                                Approval Threshold
                              </span>
                              <span className="font-bold text-indigo-700 dark:text-indigo-400">
                                {threshold}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={50}
                              max={95}
                              step={5}
                              value={threshold}
                              onChange={(e) =>
                                setThreshold(parseInt(e.target.value, 10))
                              }
                              className="w-full accent-indigo-600"
                            />
                            <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500">
                              <span>Deny &lt;{Math.max(0, threshold - 15)}%</span>
                              <span>
                                Review {Math.max(0, threshold - 15)}–{threshold - 1}%
                              </span>
                              <span>Approve &ge;{threshold}%</span>
                            </div>
                          </div>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={!canRun || running}
                        onClick={() => void handleRunComparison()}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {running ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {progressMsg || "Comparing Syllabi..."}
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" />
                            {isStudentMode
                              ? "Check My Eligibility Estimate"
                              : "Compare Syllabi"}
                          </>
                        )}
                      </button>

                      {runError && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                          {runError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Right Results Workspace */}
              <div
                className="flex-1 overflow-y-auto p-6 pb-20"
                data-tour="results-workspace"
              >
                {result && evaluatedRef ? (
                  <div
                    className={`mx-auto ${
                      inputsCollapsed ? "max-w-5xl" : "max-w-4xl"
                    }`}
                  >
                    <ComparisonResultsView
                      result={result}
                      studentInfo={studentInfo}
                      reference={evaluatedRef}
                      settings={settings}
                      roleMode={roleMode}
                      instructorDecision={instructorDecision}
                      instructorNotes={instructorNotes}
                      onChangeDecision={handleChangeDecision}
                      onChangeNotes={handleChangeNotes}
                      inputsCollapsed={inputsCollapsed}
                      onToggleInputs={() => setInputsCollapsed((c) => !c)}
                      onNextStudent={handleNextStudent}
                      onSaveHtml={() => void handleSaveHtmlReport()}
                      onPrintPdf={() => void handlePrintPdf()}
                      savingReport={savingReport}
                    />
                  </div>
                ) : (
                  <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-400 dark:ring-indigo-900">
                      {isStudentMode ? (
                        <GraduationCap className="h-7 w-7" />
                      ) : (
                        <FileDiff className="h-7 w-7" />
                      )}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {isStudentMode
                        ? "Check Course Waiver Fit Before You Apply"
                        : "Compare Course Syllabi in Seconds"}
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {isStudentMode ? (
                        <>
                          Select the course you want to waive, drop one or more of
                          your prior course syllabi, and click{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            Check My Eligibility Estimate
                          </strong>{" "}
                          to see which topics overlap and which gaps to address before
                          submitting your request.
                        </>
                      ) : (
                        <>
                          Choose a saved reference course (or upload any reference
                          syllabus to configure topic weights &amp; required
                          competencies), drop one or more student syllabi, and click{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            Compare Syllabi
                          </strong>
                          .
                        </>
                      )}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {!isStudentMode && (
                        <button
                          type="button"
                          onClick={() => setTourOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Compass className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                          Take Quick Tour
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleLoadSampleDemo}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Try with Sample Syllabus
                      </button>
                    </div>
                    <div className="mt-6 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-3">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                        <ClipboardList className="mb-1.5 h-4 w-4 text-indigo-500" />
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Weighted &amp; Required Topics
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Flag non-negotiable competencies and combine 2+ prior syllabi against 1 course.
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                        <ShieldCheck className="mb-1.5 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          Strictly Local &amp; Private
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Runs 100% locally in your browser or desktop app. Zero cloud uploads.
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                        <CheckCircle2 className="mb-1.5 h-4 w-4 text-amber-500" />
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {isStudentMode
                            ? "Prepare Stronger Requests"
                            : "Reports & Decision Emails"}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {isStudentMode
                            ? "Spot missing topics early and export an unofficial pre-check summary."
                            : "Record faculty notes, copy a student email draft, and export signed HTML/PDF reports."}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsible Ollama Q&A Chat Drawer (Faculty Mode only) */}
              {!isStudentMode && result && evaluatedRef && (
                <ChatDrawer
                  result={result}
                  reference={evaluatedRef}
                  studentText={combinedStudentText}
                  ollamaStatus={ollamaStatus}
                  ollamaHost={settings.ollamaHost}
                  chatModel={chatModel}
                />
              )}
            </div>
          )}

          {activeTab === "courses" && !isStudentMode && (
            <div className="h-full overflow-y-auto p-6">
              <CourseLibraryView
                courses={courses}
                onSaveCourses={handleUpdateCourses}
                ollamaStatus={ollamaStatus}
                ollamaHost={settings.ollamaHost}
                preferredChatModel={settings.preferredChatModel}
                defaultInstitution={
                  settings.institutionName || settings.departmentName
                }
                defaultEligibilityPolicy={settings.defaultEligibilityPolicy}
              />
            </div>
          )}

          {activeTab === "history" && !isStudentMode && (
            <div className="h-full overflow-y-auto p-6">
              <HistoryView
                history={history}
                onOpenRecord={handleOpenHistoryRecord}
                onDeleteRecord={(id) => {
                  const next = history.filter((h) => h.id !== id);
                  setHistory(next);
                  saveHistory(next);
                }}
                onClearAll={() => {
                  setHistory([]);
                  saveHistory([]);
                }}
              />
            </div>
          )}

          {activeTab === "settings" && !isStudentMode && (
            <div className="h-full overflow-y-auto p-6">
              <SettingsView
                settings={settings}
                ollamaStatus={ollamaStatus}
                onSave={handleUpdateSettings}
                onRefreshOllama={refreshOllama}
              />
            </div>
          )}
        </main>

        {/* Floating Toast Notification */}
        {toast && (
          <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
            {toast}
          </div>
        )}

        {/* Guided Topic Weighting Modal for newly uploaded ad-hoc reference syllabi */}
        {adHocParsedRef && (
          <TopicWeightingModal
            open={weightingModalOpen}
            course={adHocParsedRef}
            onClose={() => setWeightingModalOpen(false)}
            onApply={(updated) => {
              setAdHocParsedRef(updated);
              setAdHocRefName(updated.courseName);
              setWeightingModalOpen(false);
              showToast(
                `Applied weights (${updated.topics.length} topics, ${
                  updated.topics.filter((t) => t.required).length
                } required).`
              );
            }}
            onSaveToLibrary={(savedCourse) => {
              const updatedList = [...courses, savedCourse];
              handleUpdateCourses(updatedList);
              setSelectedCourseId(savedCourse.id);
              setRefMode("library");
              setWeightingModalOpen(false);
              showToast(`Saved "${savedCourse.courseName}" to Course Library.`);
            }}
          />
        )}

        {/* Interactive First-Run Walkthrough Tour */}
        <WalkthroughTour
          open={tourOpen}
          onClose={handleCloseTour}
          onEnsureTab={setActiveTab}
          onLoadSampleDemo={handleLoadSampleDemo}
        />
      </div>

      {/* Dedicated Print / Save as PDF Layer */}
      {result && evaluatedRef && (
        <div className="print-only">
          <style>{REPORT_STYLES}</style>
          <div dangerouslySetInnerHTML={{ __html: printableHtml }} />
        </div>
      )}
    </>
  );
}

export default App;
