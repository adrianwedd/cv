# Adrian Wedd - CV

A professional CV website driven by curated content and a canonical career spine, with real GitHub activity as supporting evidence. Runs on GitHub Actions and deploys to GitHub Pages.

**Live site**: [cv.adrianwedd.com](https://cv.adrianwedd.com)

## How It Works

1. **Activity Tracker** (`activity-tracker.yml`) runs daily, collecting cross-repo GitHub activity evidence via `activity-collector.js`. It commits only on material change, and then triggers the CV pipeline via `repository_dispatch`
2. **CV Pipeline** (`cv-enhancement.yml`) runs weekly (Mondays 21:00 UTC), on evidence dispatch, or manually. Stages: ingest → propose (RETIRED: no generated prose reaches `base-cv.json`) → validate → render (`cv-generator.js`) → publish
3. **Validation gate** blocks deployment if the content detector or content guardian finds issues
4. **Content authority** is `data/career-spine.json`: every public claim traces to a bounded, evidence-referenced spine entry. See `docs/retired-ai-enhancement.md` for why the AI proposal stage was removed.

## Project Structure

```
cv/
├── index.html                    # Main CV webpage
├── watch-me-work.html            # Redirect stub → adrianwedd.com/activity/ (dashboard migrated)
├── assets/
│   ├── styles.css                # CSS with dark/light themes
│   └── script.js                 # Interactive features
├── data/
│   ├── base-cv.json              # Core CV data (curated)
│   └── career-spine.json         # Canonical claims: status + evidence refs
├── .github/
│   ├── workflows/
│   │   ├── cv-enhancement.yml    # AI enhancement pipeline
│   │   └── activity-tracker.yml  # GitHub activity collection
│   └── scripts/
│       ├── activity-collector.js # Cross-repo GitHub evidence collection
│       ├── cv-generator.js       # Website generator
│       ├── ai-hallucination-detector.js  # Content validation
│       └── content-guardian.js   # Prevents fabricated claims
└── package.json
```

## Local Development

```bash
# Serve locally
python3 -m http.server 8000
# or
npx serve .

# Validate JSON data
npm run validate:json

# Run pipeline scripts
cd .github/scripts && npm install
node activity-collector.js # requires GITHUB_TOKEN
node cv-generator.js
```

## Configuration

GitHub secrets:
- `PERSONAL_ACCESS_TOKEN` - lets the activity tracker's `repository_dispatch` start the CV workflow
- `GITHUB_TOKEN` - provided automatically by GitHub Actions

No AI provider key is required. The site builds entirely from curated content.

## Content Integrity

The system includes safeguards against unsupported claims:
- **Career spine** (`data/career-spine.json`) records each canonical claim with a status and evidence refs; `tests/career-spine.test.js` enforces it
- **Content detector** (`ai-hallucination-detector.js`) flags generic language, impossible claims and meta-commentary leakage
- **Content guardian** maintains a registry of verified claims and blocks fabricated or retired ones
- The detector and guardian run as gates in the CI pipeline - failures block deployment

Consent: the CV shares one analytics consent cookie with adrianwedd.com and loads
no third-party script before consent. See `docs/consent.md`.

## License

MIT
