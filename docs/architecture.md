# System Architecture

This section provides an overview of the CV system's architecture: its components, their roles, and how evidence and curated content reach the published site and PDFs.

## Overview

The system is a modular, data-driven application. It transforms curated CV data and measured GitHub activity into a multi-format CV asset. Content authority is `data/career-spine.json`: every public claim traces to a bounded, evidence-referenced spine entry, and curated prose is edited against it rather than generated.

At a high level, the system operates through a pipeline of separated stages, each with explicit outcome semantics (SUCCESS / SKIPPED / FAILED / RETIRED):

1.  **Evidence ingestion**: gathers real cross-repo GitHub activity and processes it into supporting professional metrics.
2.  **Proposal — RETIRED**: the AI proposal stage reports `RETIRED` and does nothing. Generated prose never reaches `base-cv.json`; see `docs/retired-ai-enhancement.md` for why the machinery was removed and what a revival would require.
3.  **Evidence intake**: candidate claims arrive from `adrianwedd/job-search` (`qa/spine-candidates/`), are promoted into `data/career-spine.json` with evidence, and are projected into `base-cv.json` by review.
4.  **Validation and generation**: runs the hard content-integrity gates, then compiles the curated data into the output formats (web, PDF).
5.  **Automation and deployment**: orchestrates the pipeline in GitHub Actions and publishes to GitHub Pages.

```mermaid
graph TD
    A[GitHub Activity] --> B(activity-collector.js)
    B --> C{github-activity.json / activity-summary.json}
    S[career-spine.json] --> D[base-cv.json - curated]
    D --> G(cv-generator.js)
    C --> G
    G --> H[Web CV .html]
    G --> I[PDF CV .pdf]
    K[GitHub Actions] --> B
    K --> G
    H --> L[GitHub Pages Deployment]
    I --> L
```

## Component Breakdown

### 1. Activity Collector (`.github/scripts/activity-collector.js`)

*   **Role**: The quantitative engine of the CV. It measures the whole GitHub account (not this repo's git log, which is dominated by automation commits) via the GraphQL contribution calendar plus REST repository, event, and commit-search data.
*   **Inputs**: GitHub API data (contribution calendar, repositories, public events, commit search).
*   **Outputs**: `github-activity.json` (full evidence snapshot: summary, heatmap, commit timeline, languages, active repositories) and `activity-summary.json` (compact website summary).
*   **Key Functionalities**:
    *   Cross-repo commit counts, active days, and active-repository inventory over a configurable lookback window.
    *   Weekly contribution heatmap and per-repo commit timeline for the frontend activity panels.
    *   Language mix by repository size.

### 2. Career Spine (`data/career-spine.json`)

*   **Role**: The canonical, machine-readable registry of career claims. Each claim carries an id, a status (VERIFIED / QUALIFIED / RETIRED / UNRESOLVED), evidence references and a last-verified date.
*   **Inputs**: reviewed candidate evidence (primarily `adrianwedd/job-search` `qa/spine-candidates/`) plus primary records.
*   **Outputs**: the authority that `base-cv.json`, `content-guardian.js` and `tests/career-spine.test.js` are checked against.
*   **Retired**: the AI proposal stage (`enhance.js`, `verify-proposals.js`, `ai/client.js`) was removed on 2026-12-07; nothing generates prose. See `docs/retired-ai-enhancement.md`.

### 3. CV Generator (`.github/scripts/cv-generator.js`)

*   **Role**: The presentation layer orchestrator. It compiles the verified data sources into the consumable CV formats.
*   **Inputs**: `base-cv.json`, `activity-summary.json`, `github-activity.json`.
*   **Outputs**:
    *   `dist/index.html`: The interactive web-based CV.
    *   `dist/assets/adrian-wedd-cv.pdf`: A high-quality full PDF version of the CV (Puppeteer).
    *   `dist/assets/adrian-wedd-cv-short.pdf`: An ATS-optimized short PDF rendered from `ats-template.html`.
*   **Key Functionalities**:
    *   HTML templating and dynamic content injection.
    *   Asset copying (CSS, JavaScript, data files).
    *   Sitemap, robots.txt, and web manifest generation.
    *   PDF generation using Puppeteer.

### 4. Frontend (Web UI) (`assets/script.js`, `index.html`, `assets/styles.css`)

*   **Role**: The interactive digital storefront of the CV. It provides a responsive and engaging user experience.
*   **Technologies**: HTML5, CSS3, JavaScript (ES6+).
*   **Key Functionalities**:
    *   Dynamic loading of CV content from `base-cv.json` (inlined as `window.__CV_DATA__` in production builds) — the frontend does not call `api.github.com` and reads no generated content.
    *   Activity panels rendered by `assets/activity-viz.js` from `github-activity.json`.
    *   Smooth navigation between sections.
    *   Dark/light theme switching.

### 5. GitHub Actions (`.github/workflows/`)

*   **Role**: The automated project manager. These workflows orchestrate the entire CI/CD pipeline, ensuring continuous integration, analysis, enhancement, and deployment.
*   **Key Workflows**:
    *   `cv-enhancement.yml`: main pipeline for validation, generation and publication (weekly Mondays 21:00 UTC, on evidence dispatch, or manual).
    *   `activity-tracker.yml`: daily GitHub activity evidence collection; commits only on material change and triggers the CV pipeline via `repository_dispatch`.
*   **Key Functionalities**:
    *   Scheduled and manual triggering of processes.
    *   Dependency management and caching.
    *   Environment variable and secret handling.
    *   Automated testing (unit tests, linting, validation).
    *   Deployment to GitHub Pages.
    *   Commit of updated data back to the repository.

## Data Flow

Data flows through the system in a well-defined pipeline, ensuring that each stage builds upon the output of the previous one. The central data hub is the `data/` directory within the repository, where intermediate and final data assets are stored.

1.  **GitHub Activity -> Activity Collector**: Raw cross-repo GitHub activity is pulled by `activity-collector.js`.
2.  **Activity Collector -> Evidence**: The collector outputs `github-activity.json` (full evidence snapshot) and `activity-summary.json` (compact summary).
3.  **Curated content -> Career Spine -> Base CV Data**: reviewed claims are recorded in `career-spine.json` with evidence, then projected into `base-cv.json` by human edit.
4.  **Base CV Data + Evidence -> CV Generator -> Output Formats**: `cv-generator.js` produces the final CV assets: `index.html`, `adrian-wedd-cv.pdf`, and `adrian-wedd-cv-short.pdf`.
5.  **Output Formats -> GitHub Pages Deployment**: The generated assets are committed back to `main`, which GitHub Pages serves.
6.  **GitHub Actions**: Orchestrates all these steps, from data collection to deployment, and commits updated data back to the repository, closing the loop for continuous integration.

### 7. Python Utilities (`src/python/`)

This set of Python modules is **experimental and not yet integrated** into the running system: no GitHub Actions workflow, JavaScript script, `package.json`, or `index.html` references `src/python`. The live CI pipeline (`activity-tracker.yml`, `cv-enhancement.yml`) runs only Node.js scripts from `.github/scripts/`. The modules below are provided as foundational utilities pending integration.

*   **`utils/logging_utils.py`** (`src/python/utils/logging_utils.py`): Provides advanced logging and metrics collection capabilities, allowing for structured logging and performance monitoring.
*   **`api_wrappers/external_apis.py`**: Contains wrappers for external APIs (e.g., firmographics, funding data), abstracting API interactions and handling authentication and error management.
*   **`config_manager/config_manager.py`**: Implements a flexible configuration management system that can load settings from `.ini` files and environment variables, with environment variables taking precedence.
*   **`data_validation/data_validator.py`**: Offers a suite of data validation functions for common tasks such as type checking, range validation, and format validation (e.g., email, URL).

## Technology Stack

*   **Primary Languages**: JavaScript (Node.js), Shell Scripting (Bash). (Python exists under `src/python/` but is experimental and not wired into the running system.)
*   **No AI at runtime**: this repository makes no model calls. The former provider-neutral client and proposal stage were removed on 2026-12-07 (`docs/retired-ai-enhancement.md`).
*   **Web Technologies**: HTML5, CSS3.
*   **Frontend Frameworks/Libraries**: None (Vanilla JavaScript, ES modules).
*   **Build/Automation**: npm, GitHub Actions.
*   **PDF Generation**: Puppeteer.
*   **Data Processing**: `jq` (JSON processor in CI), plus Node.js scripts.
*   **Testing**: Node.js native test runner (active CI gate). The `src/python/` `unittest`/`pytest` suite is standalone/manual and not run in CI.
