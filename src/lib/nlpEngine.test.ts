import { describe, expect, it } from "vitest";
import { DEFAULT_EPI501_COURSE } from "../data/defaultCourses";
import {
  combineStudentSyllabi,
  compareSyllabiLocal,
  computeRubricHash,
  computeSyllabusHash,
  evaluateEligibilityPolicy,
  extractStudentMetadata,
  findEvidenceSnippets,
  jaroWinklerDistance,
  parseSyllabusToReference,
  priorityToWeight,
  scoreToRecommendation,
  stemWord,
  weightToPriority,
} from "./nlpEngine";
import {
  buildDecisionEmailDraft,
  generateStandaloneReportHtml,
} from "./reportGenerator";
import { DEFAULT_SETTINGS } from "./storage";

describe("nlpEngine core utilities", () => {
  it("computes Jaro-Winkler distance accurately", () => {
    expect(jaroWinklerDistance("epidemiology", "epidemiology")).toBe(0);
    expect(jaroWinklerDistance("confounding", "confounders")).toBeLessThan(0.12);
    expect(jaroWinklerDistance("cohort", "xylophone")).toBeGreaterThan(0.3);
    expect(jaroWinklerDistance("cohort", "jazz")).toBe(1);
  });

  it("stems academic inflections consistently", () => {
    expect(stemWord("studies")).toBe("studi");
    expect(stemWord("confounding")).toBe("confound");
    expect(stemWord("epidemiologic")).toBe("epidemiolog");
  });

  it("maps scores to Approve / Needs Review / Deny based on threshold", () => {
    expect(scoreToRecommendation(80, 75)).toBe("Approve");
    expect(scoreToRecommendation(75, 75)).toBe("Approve");
    expect(scoreToRecommendation(65, 75)).toBe("Needs Review");
    expect(scoreToRecommendation(59, 75)).toBe("Deny");
  });
});

describe("compareSyllabiLocal (Structured Reference Course)", () => {
  it("recommends Approve for a strong matching epidemiology syllabus", () => {
    const strongSyllabus = `
      PH 500: Introduction to Epidemiology (3 credits)
      Textbook: Gordis Epidemiology, 6th ed.
      Course Objectives:
      - Explain the definition and objectives of epidemiology and its history (John Snow, cholera, public health surveillance).
      - Describe public health problems by magnitude, person, time, and place (epidemic curve, outbreak, descriptive epidemiology).
      - Explain the importance of epidemiology for scientific, ethical, economic, and political health issues.
      - Apply basic epidemiologic terminology and calculate measures of disease frequency: incidence rate, cumulative incidence, prevalence proportion, person-time, mortality rate, direct and indirect standardization.
      - Calculate and interpret measures of comparison and excess risk: relative risk, risk ratio, odds ratio, rate ratio, attributable risk, risk difference, population attributable risk, number needed to treat.
      - Compare study designs: cross-sectional survey, ecologic study, ecological fallacy, randomized controlled trial (RCT), blinding, randomization, prospective and retrospective cohort studies, loss to follow-up, case-control studies, matching.
      - Identify sources of bias: selection bias, information bias, recall bias, differential and nondifferential misclassification, healthy worker effect, internal and external validity.
      - Discuss confounding, stratification, Mantel-Haenszel adjustment, DAGs, directed acyclic graphs, and effect measure modification / interaction / subgroup analysis.
      - Evaluate random error, precision, confidence intervals, p-value, statistical power, sample size, hypothesis testing, null hypothesis, chi-square, t-test.
      - Assess causation using Bradford Hill criteria, temporal relationship, dose-response, biological plausibility, causal pie.
      - Evaluate public health screening programs: sensitivity, specificity, positive predictive value (PPV), negative predictive value (NPV), ROC curve, lead time bias, overdiagnosis.
      - Draw appropriate inferences from epidemiologic data and communicate findings to lay and professional audiences.
    `;

    const res = compareSyllabiLocal(strongSyllabus, DEFAULT_EPI501_COURSE, 75);
    expect(res.overallScore).toBeGreaterThanOrEqual(75);
    expect(res.recommendation).toBe("Approve");
    expect(res.gaps.length).toBe(0);
    expect(res.strengths.length).toBeGreaterThanOrEqual(12);
  });

  it("recommends Deny for an unrelated syllabus", () => {
    const unrelatedSyllabus = `
      ART 105: Introduction to Renaissance Painting
      Course Overview: Explores oil painting techniques in 15th century Florence and Venice.
      Weekly Schedule:
      Week 1: Perspective geometry and tempera pigments
      Week 2: Botticelli and Florentine patrons
      Week 3: Leonardo da Vinci sfumato brushwork
      Week 4: Michelangelo and the Sistine Chapel frescoes
      Week 5: Venetian colorism, Titian, and canvas preparation
      Assessment: Studio critiques (50%), Museum essay (50%).
    `;

    const res = compareSyllabiLocal(unrelatedSyllabus, DEFAULT_EPI501_COURSE, 75);
    expect(res.overallScore).toBeLessThan(30);
    expect(res.recommendation).toBe("Deny");
    expect(res.gaps.length).toBeGreaterThan(10);
  });
});

describe("parseSyllabusToReference & ad-hoc two-syllabus comparison", () => {
  const refSyllabus = `
    CS 310: Data Structures and Algorithms (3 credits)
    Required Textbook: Cormen et al., Introduction to Algorithms, 4th ed.

    Learning Objectives:
    1. Analyze time and space complexity using asymptotic Big-O notation.
    2. Implement linked lists, stacks, queues, hash tables, and balanced binary search trees.
    3. Design graph algorithms including breadth-first search, depth-first search, and Dijkstra shortest path.
    4. Apply dynamic programming and greedy algorithms to optimization problems.

    Weekly Schedule:
    Week 1: Asymptotic Analysis, Big-O Notation, Recurrences
    Week 2: Arrays, Linked Lists, Stacks, and Queues
    Week 3: Sorting Algorithms: Mergesort, Quicksort, Heapsort
    Week 4: Hash Tables and Collision Resolution
    Week 5: Binary Search Trees, AVL Trees, and Red-Black Trees
    Week 6: Graph Representation, BFS, DFS, Topological Sort
    Week 7: Shortest Paths (Dijkstra, Bellman-Ford) and Minimum Spanning Trees
    Week 8: Dynamic Programming and Memoization
    Week 9: Greedy Algorithms and NP-Completeness

    Grading:
    Homework Assignments - 40%
    Midterm Exam - 25%
    Final Exam - 35%
  `;

  it("parses course code, credits, objectives, weekly topics, and assessments", () => {
    const parsed = parseSyllabusToReference(refSyllabus);
    expect(parsed.courseCode).toBe("CS 310");
    expect(parsed.credits).toBe(3);
    expect(parsed.learningObjectives.length).toBe(4);
    expect(parsed.topics.length).toBeGreaterThanOrEqual(8);
    expect(parsed.assessments.length).toBe(3);
    expect(parsed.textbook).toContain("Cormen");
  });

  it("scores a matching student CS syllabus high in ad-hoc mode", () => {
    const ref = parseSyllabusToReference(refSyllabus);
    const matchingStudent = `
      COMP 240: Algorithms and Data Structures
      Covers asymptotic time and space complexity with Big-O notation and recurrences.
      Topics include linked lists, stacks, queues, mergesort, quicksort, heapsort, hash tables with collision resolution,
      binary search trees, AVL trees, Red-Black trees, graph traversal (BFS, DFS, topological sort),
      Dijkstra shortest path, Bellman-Ford, minimum spanning trees, dynamic programming, memoization,
      greedy algorithms, and NP-completeness.
    `;
    const res = compareSyllabiLocal(matchingStudent, ref, 75);
    expect(res.overallScore).toBeGreaterThanOrEqual(75);
    expect(res.recommendation).toBe("Approve");
  });
});

describe("generateStandaloneReportHtml & buildDecisionEmailDraft", () => {
  it("renders institution branding, faculty decision/notes, scores, and escapes HTML", () => {
    const res = compareSyllabiLocal(
      "Epidemiology incidence prevalence cohort case-control bias confounding screening sensitivity specificity",
      DEFAULT_EPI501_COURSE,
      75
    );
    const html = generateStandaloneReportHtml(
      res,
      {
        name: "Alex <Test>",
        institution: "State University",
        courseName: "EPI 101",
      },
      DEFAULT_EPI501_COURSE,
      {
        ...DEFAULT_SETTINGS,
        institutionName: "University at Albany",
        departmentName: "CIHS",
      },
      {
        decision: "Conditionally Approved",
        notes: "Complete screening module assignment.",
      }
    );

    expect(html).toContain("University at Albany");
    expect(html).toContain("CIHS");
    expect(html).toContain("Alex &lt;Test&gt;");
    expect(html).toContain(`${res.overallScore}%`);
    expect(html).toContain("Conditionally Approved");
    expect(html).toContain("Complete screening module assignment.");
    expect(html).toContain("Faculty Signature");
  });

  it("extracts syllabus evidence snippets and student metadata", () => {
    const sampleText = `State University School of Public Health
PH 502: Fundamentals of Epidemiologic Methods (3 credits)
Week 10: Selection bias, recall bias, and differential misclassification.
Week 11: Confounding and Mantel-Haenszel stratified analysis.`;

    const meta = extractStudentMetadata(sampleText, "PH502.pdf");
    expect(meta.institution).toContain("State University");
    expect(meta.courseName).toContain("PH 502");

    const snippets = findEvidenceSnippets(sampleText, ["recall bias", "confounding"], 2);
    expect(snippets.length).toBe(2);
    expect(snippets[0]).toContain("recall bias");
  });

  it("builds a decision email draft reflecting faculty decision and gaps", () => {
    const res = compareSyllabiLocal(
      "Basic epidemiology overview covering history and descriptive epidemiology.",
      DEFAULT_EPI501_COURSE,
      75
    );
    const email = buildDecisionEmailDraft(
      res,
      { name: "Sam Lee", institution: "Metro College", courseName: "PUBH 200" },
      DEFAULT_EPI501_COURSE,
      { ...DEFAULT_SETTINGS, evaluatorName: "Dr. Smith" },
      { decision: "Denied", notes: "Please consider enrolling in Fall." }
    );

    expect(email.subject).toContain("Update");
    expect(email.body).toContain("Dear Sam Lee");
    expect(email.body).toContain("Please consider enrolling in Fall.");
    expect(email.body).toContain("Dr. Smith");
  });

  it("holds recommendation at Needs Review when a required competency is missing", () => {
    const refWithRequired = {
      ...DEFAULT_EPI501_COURSE,
      topics: DEFAULT_EPI501_COURSE.topics.map((t) =>
        t.topic === "Public Health Screening" ? { ...t, required: true } : t
      ),
    };

    // Covers almost everything in EPI 501 EXCEPT Public Health Screening
    const syllabusMissingScreening = `
      PH 500: Epidemiology Core
      History of epidemiology, John Snow, cholera, public health surveillance, natural history of disease.
      Measures of disease frequency: incidence rate, cumulative incidence, prevalence proportion, person-time, mortality rate, direct standardization.
      Measures of comparison: relative risk, risk ratio, odds ratio, rate ratio, attributable risk, risk difference, population attributable risk, number needed to treat.
      Descriptive epidemiology: person, place, time, epidemic curve, outbreak, endemic, pandemic.
      Cross-sectional survey, ecologic study, ecological fallacy.
      Randomized controlled trial (RCT), clinical trial, blinding, randomization, placebo, intention to treat.
      Prospective cohort study, retrospective cohort, follow-up, person-years, loss to follow-up.
      Case-control study, cases, controls, matching, nested case-control.
      Selection bias, information bias, recall bias, misclassification, healthy worker effect, internal validity.
      Confounding, confounder, stratification, Mantel-Haenszel adjustment, DAG, directed acyclic graph.
      Random error, precision, confidence interval, p-value, sample size, power.
      Hypothesis testing, null hypothesis, chi-square, t-test.
      Effect measure modification, interaction, stratified analysis, subgroup analysis.
      Causation, causal inference, Bradford Hill criteria, dose-response, temporal relationship, causal pie.
    `;

    const res = compareSyllabiLocal(syllabusMissingScreening, refWithRequired, 75);
    expect(res.missingRequiredTopics).toContain("Public Health Screening");
    expect(res.recommendation).toBe("Needs Review");
  });

  it("combines multiple student syllabi and attributes evidence snippets by filename", () => {
    const files = [
      {
        id: "f1",
        fileName: "EPI_301_Design.pdf",
        text: "Covers cohort study, prospective follow-up, case-control study, matching, odds ratio, selection bias, and recall bias.",
      },
      {
        id: "f2",
        fileName: "STAT_405_Methods.pdf",
        text: "Covers confounding, Mantel-Haenszel stratification, DAGs, confidence intervals, p-value, chi-square, and public health screening sensitivity specificity PPV NPV.",
      },
    ];
    const combined = combineStudentSyllabi(files);
    expect(combined).toContain("EPI_301_Design.pdf");
    expect(combined).toContain("STAT_405_Methods.pdf");

    const res = compareSyllabiLocal(combined, DEFAULT_EPI501_COURSE, 75, files);
    expect(res.studentFileCount).toBe(2);
    const screeningRow = res.topicSummary.find(
      (r) => r.topic === "Public Health Screening"
    );
    expect(screeningRow?.evidenceSnippets?.[0]).toContain("[STAT_405_Methods.pdf]");

    expect(priorityToWeight("core")).toBe(1.0);
    expect(weightToPriority(0.7)).toBe("standard");
  });

  it("renders Student Self-Check HTML without a faculty signature line", () => {
    const res = compareSyllabiLocal(
      "Epidemiology incidence prevalence cohort case-control bias confounding",
      DEFAULT_EPI501_COURSE,
      75
    );
    const html = generateStandaloneReportHtml(
      res,
      { name: "Taylor", institution: "College X", courseName: "PUBH 301" },
      DEFAULT_EPI501_COURSE,
      DEFAULT_SETTINGS,
      { decision: "Pending", notes: "", roleMode: "student" }
    );
    expect(html).toContain("UNOFFICIAL SELF-CHECK");
    expect(html).not.toContain("Faculty Signature");
  });

  it("produces strictly identical scores and audit hashes across repeated runs and detects rubric drift", () => {
    const sample =
      "Epidemiology incidence prevalence cohort case-control bias confounding screening sensitivity specificity";
    const run1 = compareSyllabiLocal(sample, DEFAULT_EPI501_COURSE, 75);
    const run2 = compareSyllabiLocal(
      sample.replace(/ /g, "   "), // extra whitespace should normalize to identical syllabus hash
      JSON.parse(JSON.stringify(DEFAULT_EPI501_COURSE)),
      75
    );

    expect(run1.overallScore).toBe(run2.overallScore);
    expect(run1.topicScore).toBe(run2.topicScore);
    expect(run1.objectiveScore).toBe(run2.objectiveScore);
    expect(run1.rubricHash).toBe(run2.rubricHash);
    expect(run1.syllabusHash).toBe(run2.syllabusHash);
    expect(run1.rubricHash).toMatch(/^RUBRIC-[0-9A-F]{8}$/);
    expect(run1.syllabusHash).toMatch(/^SYLL-[0-9A-F]{8}$/);

    // Modifying a single topic weight must immediately change the rubric fingerprint
    const modifiedRef = {
      ...DEFAULT_EPI501_COURSE,
      topics: DEFAULT_EPI501_COURSE.topics.map((t, i) =>
        i === 0 ? { ...t, weight: 0.9 } : t
      ),
    };
    expect(computeRubricHash(modifiedRef)).not.toBe(computeRubricHash(DEFAULT_EPI501_COURSE));
    expect(computeSyllabusHash(sample)).toBe(run1.syllabusHash);

    const html = generateStandaloneReportHtml(
      run1,
      { name: "Audit Student", institution: "U", courseName: "EPI" },
      DEFAULT_EPI501_COURSE,
      DEFAULT_SETTINGS
    );
    expect(html).toContain(run1.rubricHash);
    expect(html).toContain(run1.syllabusHash);
  });

  it("evaluates grade, recency, credits, and course level policies deterministically", () => {
    const policy = DEFAULT_EPI501_COURSE.eligibilityPolicy!;

    // 1. All fields unentered -> passed=true (no failures), hasUnverified=true (content-only reminder)
    const unverified = evaluateEligibilityPolicy(policy, {}, 2026);
    expect(unverified.passed).toBe(true);
    expect(unverified.hasUnverified).toBe(true);
    expect(unverified.unverifiedRules.length).toBe(4);

    // 2. Passing student (B, 2023, 3 credits, graduate)
    const passing = evaluateEligibilityPolicy(
      policy,
      { gradeEarned: "B", yearTaken: 2023, creditsEarned: 3, courseLevel: "graduate" },
      2026
    );
    expect(passing.passed).toBe(true);
    expect(passing.hasUnverified).toBe(false);
    expect(passing.failedRules.length).toBe(0);

    // 3. Pass/Satisfactory grade is flagged as unverified rather than hard-failed
    const passGrade = evaluateEligibilityPolicy(
      policy,
      { gradeEarned: "P", yearTaken: 2025, creditsEarned: 3, courseLevel: "graduate" },
      2026
    );
    expect(passGrade.passed).toBe(true);
    expect(passGrade.unverifiedRules.map((u) => u.rule)).toEqual(["grade"]);

    // 4. Failing student (B- grade, 2018 -> 8 yrs old, 2 credits, undergraduate)
    const failing = evaluateEligibilityPolicy(
      policy,
      { gradeEarned: "B-", yearTaken: 2018, creditsEarned: 2, courseLevel: "undergraduate" },
      2026
    );
    expect(failing.passed).toBe(false);
    expect(failing.failedRules.map((f) => f.rule)).toEqual([
      "grade",
      "recency",
      "credits",
      "level",
    ]);

    // 5. High syllabus match + failing grade -> preserves content score, overrides recommendation to Deny
    const strongSyllabus = `
      PH 500: Introduction to Epidemiology (3 credits)
      History of epidemiology, John Snow, cholera, public health surveillance.
      Measures of disease frequency: incidence rate, cumulative incidence, prevalence proportion, person-time, mortality rate, direct standardization.
      Measures of comparison: relative risk, risk ratio, odds ratio, rate ratio, attributable risk, risk difference, population attributable risk, number needed to treat.
      Descriptive epidemiology: person, place, time, epidemic curve, outbreak, endemic, pandemic.
      Cross-sectional survey, ecologic study, ecological fallacy, randomized controlled trial (RCT), blinding, randomization.
      Cohort studies, prospective, retrospective, follow-up, loss to follow-up, case-control studies, matching.
      Bias: selection bias, information bias, recall bias, misclassification, healthy worker effect, internal validity.
      Confounding, stratification, Mantel-Haenszel adjustment, DAG, directed acyclic graph.
      Random error, precision, confidence interval, p-value, sample size, power, hypothesis testing, chi-square, t-test.
      Effect measure modification, interaction, stratified analysis, subgroup analysis.
      Causation, Bradford Hill criteria, dose-response, temporal relationship, causal pie.
      Public health screening: sensitivity, specificity, PPV, NPV, ROC curve, lead time, overdiagnosis.
      Draw appropriate inferences from epidemiologic data and communicate findings to lay and professional audiences.
    `;

    const contentOnly = compareSyllabiLocal(strongSyllabus, DEFAULT_EPI501_COURSE, 75, undefined, {}, 2026);
    expect(contentOnly.overallScore).toBeGreaterThanOrEqual(75);
    expect(contentOnly.recommendation).toBe("Approve");
    expect(contentOnly.eligibility?.hasUnverified).toBe(true);

    const lowGradeRes = compareSyllabiLocal(
      strongSyllabus,
      DEFAULT_EPI501_COURSE,
      75,
      undefined,
      { gradeEarned: "C+", yearTaken: 2024, creditsEarned: 3, courseLevel: "graduate" },
      2026
    );
    expect(lowGradeRes.overallScore).toBe(contentOnly.overallScore);
    expect(lowGradeRes.recommendation).toBe("Deny");
    expect(lowGradeRes.eligibility?.failedRules.map((f) => f.rule)).toEqual(["grade"]);

    // 6. Report HTML and Email Draft reflect policy failure clearly
    const html = generateStandaloneReportHtml(
      lowGradeRes,
      {
        name: "Casey Kim",
        institution: "State U",
        courseName: "PH 500",
        gradeEarned: "C+",
        yearTaken: 2024,
        creditsEarned: 3,
        courseLevel: "graduate",
      },
      DEFAULT_EPI501_COURSE,
      DEFAULT_SETTINGS
    );
    expect(html).toContain("Course Eligibility Policy Not Met");
    expect(html).toContain("C+ (2.3)");

    const email = buildDecisionEmailDraft(
      lowGradeRes,
      { name: "Casey Kim", institution: "State U", courseName: "PH 500" },
      DEFAULT_EPI501_COURSE,
      DEFAULT_SETTINGS
    );
    expect(email.body).toContain("departmental waiver eligibility policy");
    expect(email.body).toContain("Minimum Grade");

    // 7. Changing eligibilityPolicy changes the audit rubricHash
    const stricterRef = {
      ...DEFAULT_EPI501_COURSE,
      eligibilityPolicy: { ...policy, minGrade: "A-" as const },
    };
    expect(computeRubricHash(stricterRef)).not.toBe(
      computeRubricHash(DEFAULT_EPI501_COURSE)
    );
  });
});
