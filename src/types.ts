export type TopicPriority = "core" | "standard" | "supporting";

export type LetterGrade =
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "D+"
  | "D"
  | "F"
  | "P"
  | "S";

export type MinimumGradeOption = "" | "A" | "A-" | "B+" | "B" | "B-" | "C+" | "C";

export type CourseLevel = "graduate" | "undergraduate";

export type RequiredCourseLevel = "any" | "graduate";

export interface CourseEligibilityPolicy {
  /** Minimum earned letter grade (e.g. "B"). Empty/undefined disables check. */
  minGrade?: MinimumGradeOption;
  /** Maximum course age in years (e.g. 5 or 7). 0/undefined disables check. */
  maxAgeYears?: number;
  /** Minimum prior credit hours (e.g. 3). 0/undefined disables check. */
  minCredits?: number;
  /** Require prior course to be graduate-level ("graduate") or allow "any". */
  requiredLevel?: RequiredCourseLevel;
}

export type EligibilityCheckStatus = "pass" | "fail" | "unverified";

export interface EligibilityCheckItem {
  rule: "grade" | "recency" | "credits" | "level";
  label: string;
  requirement: string;
  actual: string;
  status: EligibilityCheckStatus;
  message: string;
}

export interface EligibilityEvaluation {
  checks: EligibilityCheckItem[];
  passed: boolean;
  hasUnverified: boolean;
  failedRules: EligibilityCheckItem[];
  unverifiedRules: EligibilityCheckItem[];
}

export interface TopicItem {
  topic: string;
  keywords: string[];
  weight: number;
  category: string;
  /** Non-negotiable CEPH / program / concentration competency that cannot be silently missed */
  required?: boolean;
}

export interface StudentSyllabusFile {
  id: string;
  fileName: string;
  text: string;
  pageCount?: number;
  warning?: string;
}

export type UserRoleMode = "faculty" | "student";

export interface WeeklyScheduleItem {
  week: number;
  topic: string;
  readings: string;
}

export interface AssessmentItem {
  type: string;
  weight: number;
  description: string;
}

export interface ReferenceCourse {
  id: string;
  courseCode: string;
  courseName: string;
  institution: string;
  credits: number;
  textbook: string;
  topics: TopicItem[];
  learningObjectives: string[];
  weeklySchedule: WeeklyScheduleItem[];
  assessments: AssessmentItem[];
  /** Optional departmental rubric metadata for multi-section consistency */
  rubricVersion?: string;
  rubricApprovedBy?: string;
  /** Optional departmental waiver eligibility policy (grade, recency, credits, level) */
  eligibilityPolicy?: CourseEligibilityPolicy;
  /** Original raw syllabus text if imported from a syllabus file or ad-hoc upload */
  rawText?: string;
  /** True for built-in example courses shipped with the app */
  isBuiltIn?: boolean;
  /** True when parsed on-the-fly from an ad-hoc uploaded reference syllabus */
  isAdHoc?: boolean;
  updatedAt?: string;
}

export type CoverageStatus = "Covered" | "Partial" | "Missing";

export type Recommendation = "Approve" | "Needs Review" | "Deny";

export type InstructorDecision =
  | "Pending"
  | "Approved"
  | "Conditionally Approved"
  | "Denied";

export type ThemePreference = "system" | "light" | "dark";

export interface TopicCoverageRow {
  topic: string;
  category: string;
  weight: number;
  required?: boolean;
  matchPct: number;
  status: CoverageStatus;
  matchedKeywords?: string[];
  evidenceSnippets?: string[];
}

export interface ObjectiveCoverageRow {
  objective: string;
  matchPct: number;
  status: CoverageStatus;
}

export interface ComparisonResult {
  method: string;
  usedAI: boolean;
  overallScore: number;
  topicScore: number;
  objectiveScore: number;
  structuralScore: number | null;
  recommendation: Recommendation;
  approveThreshold: number;
  topicSummary: TopicCoverageRow[];
  objSummary: ObjectiveCoverageRow[];
  strengths: string[];
  gaps: string[];
  /** Topics marked `required: true` that were Missing in the student syllabus(es) */
  missingRequiredTopics: string[];
  /** Deterministic course eligibility policy check (grade, recency, credits, level) */
  eligibility?: EligibilityEvaluation;
  /** Number of student syllabi combined in this evaluation */
  studentFileCount?: number;
  studentFileNames?: string[];
  /** Audit-proof deterministic hashes for multi-computer reproducibility verification */
  engineVersion: string;
  rubricHash: string;
  syllabusHash: string;
  aiSummary: string | null;
  scheduleComparison: string | null;
  textbookComparison: string | null;
  assessmentComparison: string | null;
  aiNote: string | null;
  evaluatedAt: string;
}

export interface StudentInfo {
  name: string;
  institution: string;
  courseName: string;
  semester?: string;
  gradeEarned?: LetterGrade | "";
  yearTaken?: number | "";
  creditsEarned?: number | "";
  courseLevel?: CourseLevel | "";
}

export interface AppSettings {
  institutionName: string;
  departmentName: string;
  evaluatorName: string;
  reportTitle: string;
  defaultApproveThreshold: number;
  defaultEligibilityPolicy: CourseEligibilityPolicy;
  ollamaHost: string;
  preferredChatModel: string;
  preferredEmbedModel: string;
  theme: ThemePreference;
}

export interface OllamaStatus {
  running: boolean;
  hasEmbed: boolean;
  hasChat: boolean;
  installedChat: string[];
  installedEmbed: string[];
  models: string[];
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface EvaluationRecord {
  id: string;
  createdAt: string;
  studentInfo: StudentInfo;
  referenceCourseName: string;
  referenceCourseId: string;
  isAdHoc: boolean;
  result: ComparisonResult;
  instructorDecision?: InstructorDecision;
  instructorNotes?: string;
}
