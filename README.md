# Course Waiver Evaluator

**A lightweight, privacy-first macOS, Windows, and Web app that helps academic faculty compare course syllabi for course waiver and transfer-credit requests.**

**[Launch the Web App (No Install Required) →](https://muntasirmasum.github.io/course-waiver-evaluator/)** | **[Download macOS & Windows Installers →](https://github.com/muntasirmasum/course-waiver-evaluator/releases)**

![Course Waiver Evaluator — Evaluation Report showing circular match gauge, faculty decision notes, strengths, and gaps](./docs/screenshot-evaluation.png)

Every fall and spring, faculty receive waiver requests from students asking to substitute a prior course taken elsewhere. **Course Waiver Evaluator** compares a student's syllabus against your department's syllabus, scores topic coverage and learning objective alignment, highlights matched excerpts and gaps, drafts a student decision email, and exports a signed HTML or PDF report — **100% locally on your device with zero cloud uploads.**

---

## Key Features

- **Compare Single or Multiple Syllabi:**
  - **Multiple Student Syllabi Combined:** Drop 1 or combine 2+ prior student syllabi (`.pdf`, `.docx`, `.txt`) against a single target course; matched evidence excerpts automatically tag which uploaded file covered each topic.
  - **Guided Topic Weighting & Required Competencies:** Uploading a new reference syllabus launches a **Guided Rubric Setup** wizard with clear `Low / Standard / Core` priority tiers, live `% share` indicators, and a **Required Competency** gate (if a non-negotiable CEPH or concentration competency is missing, the verdict is held at *Needs Review* even above 75%).
  - **Shared Departmental Course Repository:** Save reusable rubrics with version & section metadata and export/import an entire department course repository as a single JSON file so multiple sections stay consistent.
- **Faculty Review & Student Self-Check Modes:**
  - **Faculty Review Mode (Default):** Full evaluation dashboard (overlap vs. non-overlap bar, circular match gauge, clickable evidence snippets), Faculty Decision & Notes, One-Click Student Email Draft, History, and signed HTML/PDF reports.
  - **Student Self-Check Mode:** Students can check how closely their prior coursework aligns *before* submitting a formal request (link directly via [`?mode=student`](https://muntasirmasum.github.io/course-waiver-evaluator/?mode=student)). Locks departmental thresholds and exports an unmistakable *"Unofficial Self-Check"* summary with no faculty signature line.
- **Strictly Reproducible, Audit-Proof Scoring (100% Local & FERPA-Friendly):**
  - **Deterministic Scoring Authority:** Every match score, topic breakdown, objective score, and recommendation is computed by the deterministic Local NLP rubric engine—guaranteeing the **exact same score on every Mac, Windows PC, and browser**.
  - **Audit Verification Fingerprints:** Every course rubric and exported HTML/PDF report includes a deterministic **Rubric Fingerprint (`RUBRIC-XXXXXXXX`)** and **Syllabus Fingerprint (`SYLL-XXXXXXXX`)** so multi-section teams and accreditation reviewers can verify identical parameters were used.
  - **Optional Qualitative Ollama AI:** Connect to [Ollama](https://ollama.com) on your computer (`http://localhost:11434`) or an on-premise campus server to layer qualitative narrative comparisons (schedule, textbook, assessment rigor) and follow-up Q&A chat on top of the evaluation **without ever altering the reproducible numeric score**.
- **Built for Advising Season:**
  - **Click-to-Verify Evidence Snippets:** Click any matched topic row to inspect exact excerpts from the student's syllabus.
  - **Auto-Detected Course Details:** Automatically pre-fills the student's prior course title and institution from the syllabus header.
  - **Faculty Decision & Notes:** Record *Approved / Conditionally Approved / Denied* + rationale directly in the report.
  - **One-Click Student Email Draft:** Generates an editable decision email (Subject + Body) ready to paste into Outlook, Gmail, or Apple Mail.
  - **Next Student Reset & Local History:** Review a stack of requests quickly while keeping your reference course selected.
  - **Signed HTML & Print-to-PDF Reports:** Customizable University, Department, and Faculty branding in **Settings**, plus a faculty signature line.
  - **Built-In Quick Tour & Theme Support:** Interactive 7-step first-run walkthrough (with a 1-click sample syllabus demo) and Light / Dark / System theme support.

---

## Installation & Getting Started

Choose whichever option works best for you — all three run syllabus parsing and Local NLP **100% locally on your computer**.

### Option 1: Use the Web App (No Installation Required)
> Best for quick access or university-managed computers where installing apps requires IT permission.

1. Open the hosted **Web App**: [https://muntasirmasum.github.io/course-waiver-evaluator/](https://muntasirmasum.github.io/course-waiver-evaluator/)
2. Drag and drop your reference syllabus (or pick a saved course) and the student's syllabus.
3. Click **Compare Syllabi**. Everything runs inside your browser — student files are never uploaded to any server.

---

### Option 2: Install on macOS (`.dmg`, ~3.2 MB)
1. Go to the [**Releases**](../../releases) page and download:
   - **Apple Silicon Macs (M1 / M2 / M3 / M4):** `Course Waiver Evaluator_*_aarch64.dmg`
   - **Intel Macs:** `Course Waiver Evaluator_*_x64.dmg`
2. Double-click the `.dmg` file and drag **Course Waiver Evaluator** into your **Applications** folder.
3. Open **Course Waiver Evaluator** from **Applications**.
   - *First-launch note:* Because this is an unsigned open-source release, macOS may say the developer cannot be verified. Right-click (or Control-click) the app -> click **Open** -> confirm **Open** (or allow it under **System Settings -> Privacy & Security -> Open Anyway**). You only need to do this once.

---

### Option 3: Install on Windows (`.exe` / `.msi`, ~2.4 MB)
1. Go to the [**Releases**](../../releases) page and download `Course Waiver Evaluator_*_x64-setup.exe` (recommended) or `Course Waiver Evaluator_*_x64_en-US.msi`.
2. Double-click the installer to install for your user account (no administrator rights required; uses WebView2 built into Windows 10/11).
   - *First-launch note:* If **Windows Defender SmartScreen** says *"Windows protected your PC"*, click **More info** -> **Run anyway**.
3. Launch **Course Waiver Evaluator** from the Start Menu. The interactive **Quick Tour** will open on first launch.

---

## Optional: Enable Local / Campus Ollama AI

Local NLP works immediately offline. If you want deeper semantic AI analysis and follow-up Q&A chat without sending student syllabi to external cloud APIs:

1. Install [Ollama](https://ollama.com) on your computer (or use a shared department Ollama server).
2. Pull an embedding model and a chat model:
   ```bash
   ollama pull nomic-embed-text
   ollama pull gemma3:12b   # or gemma3:27b on a workstation with a GPU
   ```
3. Open **Settings -> Local / On-Premise Ollama AI** inside the app, enter your Ollama URL (default `http://localhost:11434`), and click **Test Connection**.
   - *Web App note:* If connecting the browser Web App to a local Ollama server, start Ollama with `OLLAMA_ORIGINS=*`. Desktop apps connect with zero extra configuration.

---

## Building from Source (Developers)

Prerequisites: **Node.js** (>= 20) and **Rust** (`cargo`) for desktop installers.

```bash
npm install

# Run unit tests
npm test

# Run Web App locally
npm run dev

# Build static Web App (outputs to dist/)
npm run build

# Run Desktop App in dev mode
npm run tauri:dev

# Build Desktop installer for your current OS (macOS .dmg or Windows .exe/.msi)
npm run tauri:build
```

---

## Automated Releases & GitHub Pages

Included workflows in `.github/workflows/`:
- **`deploy-web.yml`** — Automatically builds and publishes the static Web App to **GitHub Pages** on every push to `main`.
- **`release.yml`** — Automatically builds native **Windows** (`.exe` + `.msi`), **macOS Apple Silicon** (`.dmg`), and **macOS Intel** (`.dmg`) installers and attaches them to a **GitHub Release** whenever a version tag (`v*`) is pushed (or triggered manually in the **Actions** tab).

---

## Disclaimer

Automated match scores and recommendations are advisory tools designed to support faculty review. Final course waiver and transfer-credit decisions rest with the course instructor or academic department.

## License

MIT — see [LICENSE](./LICENSE).
