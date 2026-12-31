import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import type {
  AppSettings,
  ComparisonResult,
  InstructorDecision,
  ReferenceCourse,
  StudentInfo,
  UserRoleMode,
} from "../types";
import { isTauriRuntime } from "./ollamaEngine";

export interface InstructorReview {
  decision: InstructorDecision;
  notes: string;
  roleMode?: UserRoleMode;
}

export function buildDecisionEmailDraft(
  result: ComparisonResult,
  studentInfo: StudentInfo,
  reference: ReferenceCourse,
  settings: AppSettings,
  review?: InstructorReview
): { subject: string; body: string } {
  const studentName = studentInfo.name.trim() || "Student";
  const priorCourse = studentInfo.courseName.trim() || "your prior course";
  const priorInst = studentInfo.institution.trim()
    ? ` from ${studentInfo.institution.trim()}`
    : "";
  const refCourse = reference.courseName;
  const sender =
    settings.evaluatorName.trim() ||
    settings.departmentName.trim() ||
    "Course Instructor";

  const decision = review?.decision ?? "Pending";
  const effectiveOutcome =
    decision !== "Pending"
      ? decision
      : result.recommendation === "Approve"
      ? "Approved"
      : result.recommendation === "Deny"
      ? "Denied"
      : "Pending";

  const subjectPrefix =
    effectiveOutcome === "Approved"
      ? "Approved"
      : effectiveOutcome === "Conditionally Approved"
      ? "Conditionally Approved"
      : effectiveOutcome === "Denied"
      ? "Update"
      : "Follow-Up Needed";

  const subject = `Course Waiver Request (${refCourse}) — ${subjectPrefix}`;

  const gapsList =
    result.gaps.length > 0
      ? result.gaps
          .slice(0, 6)
          .map((g) => `  - ${g}`)
          .join("\n")
      : "";

  const failedPolicy = result.eligibility?.failedRules ?? [];
  const policyList =
    failedPolicy.length > 0
      ? failedPolicy.map((f) => `  - ${f.label}: ${f.message}`).join("\n")
      : "";

  const notesBlock = review?.notes?.trim()
    ? `\nAdditional Notes:\n${review.notes.trim()}\n`
    : "";

  let mainParagraph: string;
  if (effectiveOutcome === "Approved") {
    mainParagraph = `I have reviewed your course waiver request for ${refCourse} based on your syllabus for ${priorCourse}${priorInst}. Your prior coursework demonstrates strong alignment with our core topics and learning objectives (automated syllabus overlap: ${result.overallScore}%), and I am pleased to approve your waiver request.`;
  } else if (effectiveOutcome === "Conditionally Approved") {
    mainParagraph = `I have reviewed your course waiver request for ${refCourse} based on your syllabus for ${priorCourse}${priorInst} (automated syllabus overlap: ${result.overallScore}%). Your request is conditionally approved pending the item(s) noted below.${
      gapsList ? `\n\nTopics with limited coverage in the submitted syllabus:\n${gapsList}` : ""
    }`;
  } else if (effectiveOutcome === "Denied") {
    if (failedPolicy.length > 0 && result.overallScore >= result.approveThreshold) {
      mainParagraph = `Thank you for submitting your syllabus for ${priorCourse}${priorInst} to request a waiver for ${refCourse}. Although the syllabus content overlap is ${result.overallScore}%, I am unable to approve the waiver because the prior course does not meet our departmental waiver eligibility policy:\n${policyList}\n\nPlease plan to enroll in ${refCourse}, or reply if you believe any of the course details above were recorded incorrectly.`;
    } else {
      mainParagraph = `Thank you for submitting your syllabus for ${priorCourse}${priorInst} to request a waiver for ${refCourse}. After reviewing the submission (automated syllabus overlap: ${result.overallScore}%), I am unable to approve the waiver.${
        policyList ? `\n\nEligibility policy requirement(s) not met:\n${policyList}` : ""
      }${
        gapsList ? `\n\nKey syllabus areas not sufficiently covered:\n${gapsList}` : ""
      }\n\nPlease plan to enroll in ${refCourse}, or reply if you have additional course documentation (such as detailed weekly readings or exams) that clarifies coverage of the topics above.`;
    }
  } else {
    mainParagraph = `Thank you for submitting your syllabus for ${priorCourse}${priorInst} for a ${refCourse} waiver request. Initial syllabus review shows partial alignment (${result.overallScore}%), and I would like to clarify coverage of a few topics before making a final decision.${
      gapsList ? `\n\nTopics I would like to clarify:\n${gapsList}` : ""
    }\n\nCould you share a brief note or any additional course materials (such as lecture outlines or assignments) indicating whether these topics were covered?`;
  }

  const body = `Dear ${studentName},\n\n${mainParagraph}\n${notesBlock}\nBest regards,\n${sender}${
    settings.departmentName.trim() && settings.evaluatorName.trim()
      ? `\n${settings.departmentName.trim()}`
      : ""
  }${settings.institutionName.trim() ? `\n${settings.institutionName.trim()}` : ""}`;

  return { subject, body };
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function recColor(rec: ComparisonResult["recommendation"]): string {
  switch (rec) {
    case "Approve":
      return "#15803d";
    case "Needs Review":
      return "#b45309";
    case "Deny":
      return "#b91c1c";
  }
}

function statusClass(status: string): string {
  switch (status) {
    case "Covered":
      return "status-covered";
    case "Partial":
      return "status-partial";
    default:
      return "status-missing";
  }
}

export function buildReportBodyHtml(
  result: ComparisonResult,
  studentInfo: StudentInfo,
  reference: ReferenceCourse,
  settings: AppSettings,
  review?: InstructorReview
): string {
  const dateStr = new Date(result.evaluatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const isStudentMode = review?.roleMode === "student";
  const institution = settings.institutionName.trim();
  const department = settings.departmentName.trim();
  const reportTitle = isStudentMode
    ? "Unofficial Student Self-Check Summary"
    : settings.reportTitle.trim() || "Course Waiver Evaluation Report";

  const studentName = studentInfo.name.trim() || "Not provided";
  const studentInst = studentInfo.institution.trim() || "Not provided";
  const studentCourse = studentInfo.courseName.trim() || "Not provided";
  const credentialsParts: string[] = [];
  if (studentInfo.gradeEarned) credentialsParts.push(`Grade: ${studentInfo.gradeEarned}`);
  if (studentInfo.yearTaken) credentialsParts.push(`Year: ${studentInfo.yearTaken}`);
  if (studentInfo.creditsEarned) credentialsParts.push(`Credits: ${studentInfo.creditsEarned}`);
  if (studentInfo.courseLevel) {
    credentialsParts.push(
      `Level: ${studentInfo.courseLevel === "graduate" ? "Graduate" : "Undergraduate"}`
    );
  }
  const credentialsLine = credentialsParts.join(" • ");
  const eligibility = result.eligibility;
  const eligibilityRows =
    eligibility && eligibility.checks.length > 0
      ? eligibility.checks
          .map((c) => {
            const cls =
              c.status === "pass"
                ? "status-covered"
                : c.status === "fail"
                ? "status-missing"
                : "status-partial";
            const label =
              c.status === "pass"
                ? "Pass"
                : c.status === "fail"
                ? "Failed"
                : "Not Verified";
            return `<tr>
              <td><strong>${esc(c.label)}</strong></td>
              <td>${esc(c.requirement)}</td>
              <td>${esc(c.actual)}</td>
              <td><span class="badge ${cls}">${label}</span></td>
            </tr>`;
          })
          .join("")
      : "";
  const targetCourse = `${reference.courseName}${
    reference.credits ? ` (${reference.credits} cr.)` : ""
  }`;
  const submittedFilesLine =
    result.studentFileNames && result.studentFileNames.length > 0
      ? result.studentFileNames.join(", ")
      : "";
  const missingReq = result.missingRequiredTopics ?? [];

  const topicRows = result.topicSummary
    .map(
      (r) => `
      <tr>
        <td>${esc(r.topic)}${
        r.required ? ` <span class="req-tag">Required</span>` : ""
      }</td>
        <td>${esc(r.category)}</td>
        <td class="num">${r.matchPct}%</td>
        <td><span class="badge ${statusClass(r.status)}">${esc(r.status)}</span></td>
      </tr>`
    )
    .join("");

  const objRows = result.objSummary
    .map(
      (r) => `
      <tr>
        <td>${esc(r.objective)}</td>
        <td class="num">${r.matchPct}%</td>
        <td><span class="badge ${statusClass(r.status)}">${esc(r.status)}</span></td>
      </tr>`
    )
    .join("");

  const deepSections = [
    result.scheduleComparison
      ? `<h3>Schedule Comparison</h3><p>${esc(result.scheduleComparison)}</p>`
      : "",
    result.textbookComparison
      ? `<h3>Textbook &amp; Readings Comparison</h3><p>${esc(result.textbookComparison)}</p>`
      : "",
    result.assessmentComparison
      ? `<h3>Assessment Structure Comparison</h3><p>${esc(result.assessmentComparison)}</p>`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const strengthsHtml =
    result.strengths.length > 0
      ? `<h3>Strengths of Student's Course</h3><ul>${result.strengths
          .map((s) => `<li>${esc(s)}</li>`)
          .join("")}</ul>`
      : "";

  const gapsHtml =
    result.gaps.length > 0
      ? `<ul>${result.gaps.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>`
      : `<p>No significant gaps identified.</p>`;

  return `
  <div class="rpt-root">
    <header class="rpt-header">
      ${institution ? `<div class="rpt-inst">${esc(institution)}</div>` : ""}
      ${department ? `<div class="rpt-dept">${esc(department)}</div>` : ""}
      <h1>${esc(reportTitle)}</h1>
      <div class="rpt-date">Evaluation Date: ${esc(dateStr)}${
        studentInfo.semester ? ` &bull; Term: ${esc(studentInfo.semester)}` : ""
      }</div>
    </header>

    ${
      isStudentMode
        ? `<div class="student-banner">
            <strong>UNOFFICIAL SELF-CHECK:</strong> Generated by a student for pre-submission preparation.
            This document is not a waiver approval. Final course waiver decisions rest exclusively with academic faculty.
          </div>`
        : ""
    }

    <hr class="rpt-rule" />

    <section>
      <h2>Request Summary</h2>
      <table class="meta-table">
        <tbody>
          <tr><th>Student Name</th><td>${esc(studentName)}</td></tr>
          <tr><th>Prior Institution</th><td>${esc(studentInst)}</td></tr>
          <tr><th>Prior Course Taken</th><td>${esc(studentCourse)}</td></tr>
          ${
            credentialsLine
              ? `<tr><th>Prior Course Credentials</th><td>${esc(credentialsLine)}</td></tr>`
              : ""
          }
          ${
            submittedFilesLine
              ? `<tr><th>Submitted Syllabus File(s)</th><td>${esc(submittedFilesLine)}</td></tr>`
              : ""
          }
          <tr><th>Target Course to Waive</th><td>${esc(targetCourse)}</td></tr>
          ${
            reference.rubricVersion
              ? `<tr><th>Course Rubric Version</th><td>${esc(reference.rubricVersion)}${
                  reference.rubricApprovedBy
                    ? ` (${esc(reference.rubricApprovedBy)})`
                    : ""
                }</td></tr>`
              : ""
          }
          ${
            !isStudentMode && settings.evaluatorName.trim()
              ? `<tr><th>Evaluating Faculty</th><td>${esc(settings.evaluatorName.trim())}</td></tr>`
              : ""
          }
        </tbody>
      </table>
    </section>

    ${
      eligibility && eligibility.failedRules.length > 0
        ? `<div class="req-alert">
            <strong>Course Eligibility Policy Not Met:</strong>
            ${esc(
              eligibility.failedRules
                .map((f) => `${f.label} — ${f.message}`)
                .join(" | ")
            )}
          </div>`
        : eligibility && eligibility.unverifiedRules.length > 0
        ? `<div class="student-banner" style="background:#fffbeb;border-color:#fcd34d;color:#92400e;">
            <strong>Transcript Verification Pending:</strong>
            ${esc(
              eligibility.unverifiedRules
                .map((u) => `${u.label} (${u.requirement})`)
                .join(", ")
            )} not entered yet. Verify on official transcript before final approval.
          </div>`
        : ""
    }

    ${
      missingReq.length > 0
        ? `<div class="req-alert">
            <strong>Missing Required Competenc${missingReq.length === 1 ? "y" : "ies"}:</strong>
            ${esc(missingReq.join(", "))}. Automated recommendation is held at Needs Review until verified by faculty.
          </div>`
        : ""
    }

    <section class="score-banner">
      <div class="score-metric">
        <div class="score-label">Overall Match Score</div>
        <div class="score-value">${result.overallScore}%</div>
      </div>
      <div class="score-metric">
        <div class="score-label">Advisory Recommendation</div>
        <div class="score-rec" style="color:${recColor(result.recommendation)}">${esc(
          result.recommendation
        )}</div>
        <div class="score-sub">Approval threshold: &ge;${result.approveThreshold}%</div>
      </div>
      <div class="score-metric">
        <div class="score-label">Component Breakdown</div>
        <div class="score-sub">Topics: <strong>${result.topicScore}%</strong></div>
        <div class="score-sub">Objectives: <strong>${result.objectiveScore}%</strong></div>
        ${
          result.structuralScore !== null
            ? `<div class="score-sub">AI Structural: <strong>${result.structuralScore}%</strong></div>`
            : ""
        }
      </div>
    </section>

    ${
      eligibilityRows
        ? `<section>
            <h2>Course Eligibility Policy Check</h2>
            <table class="data-table">
              <thead><tr><th>Policy Rule</th><th>Requirement</th><th>Submitted</th><th>Status</th></tr></thead>
              <tbody>${eligibilityRows}</tbody>
            </table>
          </section>`
        : ""
    }

    ${
      result.aiSummary
        ? `<section><h2>AI Assessment</h2><p class="lead">${esc(result.aiSummary)}</p></section>`
        : ""
    }

    ${
      result.topicSummary.length > 0
        ? `<section>
            <h2>Topic Coverage</h2>
            <table class="data-table">
              <thead><tr><th>Topic</th><th>Category</th><th class="num">Match</th><th>Status</th></tr></thead>
              <tbody>${topicRows}</tbody>
            </table>
          </section>`
        : ""
    }

    ${
      result.objSummary.length > 0
        ? `<section>
            <h2>Learning Objectives Alignment</h2>
            <table class="data-table">
              <thead><tr><th>Learning Objective</th><th class="num">Match</th><th>Status</th></tr></thead>
              <tbody>${objRows}</tbody>
            </table>
          </section>`
        : ""
    }

    ${deepSections ? `<section>${deepSections}</section>` : ""}
    ${strengthsHtml ? `<section>${strengthsHtml}</section>` : ""}

    <section>
      <h3>Key Gaps Identified</h3>
      ${gapsHtml}
    </section>

    ${
      !isStudentMode && review && (review.decision !== "Pending" || review.notes.trim())
        ? `<section class="decision-box">
            <h2>Faculty Final Decision &amp; Notes</h2>
            ${
              review.decision !== "Pending"
                ? `<p><strong>Final Decision:</strong> <span class="decision-pill">${esc(
                    review.decision
                  )}</span></p>`
                : ""
            }
            ${
              review.notes.trim()
                ? `<p style="white-space:pre-wrap;margin-top:6px;">${esc(
                    review.notes.trim()
                  )}</p>`
                : ""
            }
          </section>`
        : ""
    }

    <hr class="rpt-rule" />
    <div class="audit-stamp">
      <strong>Audit &amp; Reproducibility Verification:</strong>
      Engine: <code>${esc(result.engineVersion || "Deterministic NLP v1.2")}</code> &bull;
      Rubric Fingerprint: <code>${esc(result.rubricHash || "N/A")}</code> &bull;
      Syllabus Fingerprint: <code>${esc(result.syllabusHash || "N/A")}</code> &bull;
      Method: ${esc(result.method)}
    </div>

    ${
      isStudentMode
        ? `<p class="footer-note">
            Unofficial Student Self-Check generated locally by Course Waiver Evaluator.
            Submit your official prior syllabus(es) to your department for formal faculty review.
          </p>`
        : `<div class="sig-row">
            <div class="sig-block">
              <div class="sig-line"></div>
              <div>Faculty Signature &amp; Final Decision (Approve / Deny)</div>
            </div>
            <div class="sig-block">
              <div class="sig-line"></div>
              <div>Date</div>
            </div>
          </div>

          <p class="footer-note">
            Generated locally by Course Waiver Evaluator. Automated match scores are advisory;
            final course waiver and transfer credit decisions rest with the course instructor or department chair.
          </p>`
    }
  </div>`;
}

export const REPORT_STYLES = `
  .rpt-root { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; max-width: 820px; margin: 0 auto; line-height: 1.5; font-size: 13.5px; }
  .rpt-header { text-align: center; margin-bottom: 14px; }
  .rpt-inst { font-size: 16px; font-weight: 700; color: #0f172a; }
  .rpt-dept { font-size: 13.5px; font-weight: 600; color: #475569; margin-top: 2px; }
  .rpt-header h1 { font-size: 20px; margin: 8px 0 4px; color: #1e293b; }
  .rpt-date { font-size: 12px; color: #64748b; }
  .student-banner { background: #eff6ff; border: 1px solid #93c5fd; color: #1e3a8a; border-radius: 8px; padding: 10px 14px; font-size: 12px; margin: 12px 0; }
  .req-alert { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; border-radius: 8px; padding: 10px 14px; font-size: 12px; margin: 12px 0; }
  .req-tag { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #fef3c7; color: #92400e; font-size: 10px; font-weight: 700; text-transform: uppercase; }
  .rpt-rule { border: 0; border-top: 1px solid #cbd5e1; margin: 16px 0; }
  .rpt-root h2 { font-size: 15px; color: #0f172a; margin: 18px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .rpt-root h3 { font-size: 13.5px; color: #1e293b; margin: 14px 0 6px; }
  .meta-table, .data-table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 12.5px; }
  .meta-table th, .meta-table td, .data-table th, .data-table td { border: 1px solid #cbd5e1; padding: 6px 9px; text-align: left; vertical-align: top; }
  .meta-table th { width: 28%; background: #f8fafc; font-weight: 600; color: #334155; }
  .data-table th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .num { text-align: right; white-space: nowrap; }
  .score-banner { display: flex; justify-content: space-between; gap: 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 16px 0; }
  .score-metric { flex: 1; }
  .score-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; font-weight: 600; }
  .score-value { font-size: 28px; font-weight: 700; color: #0f172a; margin-top: 2px; }
  .score-rec { font-size: 20px; font-weight: 700; margin-top: 4px; }
  .score-sub { font-size: 12px; color: #475569; margin-top: 2px; }
  .lead { background: #f8fafc; border-left: 3px solid #4f46e5; padding: 10px 12px; border-radius: 0 6px 6px 0; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 600; font-size: 11px; }
  .status-covered { background: #dcfce7; color: #166534; }
  .status-partial { background: #fef3c7; color: #92400e; }
  .status-missing { background: #fee2e2; color: #991b1b; }
  .rpt-root ul { margin: 6px 0 12px; padding-left: 20px; }
  .rpt-root li { margin-bottom: 3px; }
  .meta-line { font-size: 12px; color: #475569; }
  .audit-stamp { font-size: 11px; color: #334155; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin: 10px 0 14px; }
  .audit-stamp code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 4px; padding: 1px 4px; font-size: 10.5px; }
  .sig-row { display: flex; gap: 36px; margin-top: 42px; page-break-inside: avoid; break-inside: avoid; }
  .sig-block { flex: 1; font-size: 12px; color: #475569; }
  .sig-line { border-top: 1px solid #334155; margin-bottom: 5px; }
  .score-banner, .decision-box, .audit-stamp, .data-table tr { page-break-inside: avoid; break-inside: avoid; }
  .decision-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin-top: 16px; }
  .decision-pill { display: inline-block; padding: 2px 10px; border-radius: 999px; background: #e0e7ff; color: #3730a3; font-weight: 700; font-size: 12px; }
  .footer-note { margin-top: 18px; font-size: 11px; font-style: italic; color: #64748b; }
`;

export function generateStandaloneReportHtml(
  result: ComparisonResult,
  studentInfo: StudentInfo,
  reference: ReferenceCourse,
  settings: AppSettings,
  review?: InstructorReview
): string {
  const body = buildReportBodyHtml(result, studentInfo, reference, settings, review);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(settings.reportTitle || "Course Waiver Evaluation Report")}</title>
  <style>
    body { margin: 28px 20px; background: #fff; }
    ${REPORT_STYLES}
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export async function saveHtmlReport(
  result: ComparisonResult,
  studentInfo: StudentInfo,
  reference: ReferenceCourse,
  settings: AppSettings,
  review?: InstructorReview
): Promise<string | null> {
  const html = generateStandaloneReportHtml(
    result,
    studentInfo,
    reference,
    settings,
    review
  );
  const safeName = (studentInfo.name.trim() || "student").replace(/[^A-Za-z0-9]+/g, "_");
  const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const defaultFileName = `Waiver_Report_${safeName}_${dateStamp}.html`;

  if (isTauriRuntime()) {
    const filePath = await save({
      defaultPath: defaultFileName,
      filters: [{ name: "HTML Report", extensions: ["html"] }],
    });
    if (!filePath) return null;
    await writeTextFile(filePath, html);
    return filePath;
  }

  // Standalone Web App download fallback
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return defaultFileName;
}
