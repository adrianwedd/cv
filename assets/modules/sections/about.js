/**
 * About / Professional Summary section renderer.
 *
 * Renders only curated content from base-cv.json, which must conform to
 * data/career-spine.json. Nothing generates prose for this section.
 */

/**
 * Initialize the about section with the professional summary.
 * @param {Object} cvData - The CV data object
 */
export function initializeAboutSection(cvData) {
    const summaryElement = document.getElementById('professional-summary');
    if (!summaryElement) return;

    const summary = cvData?.professional_summary || summaryElement.textContent;
    summaryElement.textContent = summary;
}
