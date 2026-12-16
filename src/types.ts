export interface TopicItem {
  topic: string;
  keywords: string[];
  weight: number;
  category: string;
}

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
}

export interface AppSettings {
  institutionName: string;
  departmentName: string;
  evaluatorName: string;
  reportTitle: string;
  defaultApproveThreshold: number;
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
