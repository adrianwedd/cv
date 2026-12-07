#!/usr/bin/env node

/**
 * CV Content Detection & Validation Engine
 *
 * Guards the curated CV record against language and claims it cannot support:
 *
 * - Generic language detection (signs of generated, unspecific prose)
 * - Impossible claim detection (physics/logic violations)
 * - Meta-commentary leakage (prompt/template text reaching the page)
 * - Curated-record integrity (structure, required sections, forbidden figures)
 *
 * The AI-proposal stages this originally validated were retired on 2026-12-07;
 * the canonical evidence path is data/career-spine.json plus content-guardian.
 * See docs/retired-ai-enhancement.md.
 *
 * Part of the CV pipeline's quality assurance layer.
 *
 * @author Adrian Wedd
 * @version 3.0.0
 */

const fs = require('fs').promises;
const path = require('path');
const _crypto = require('crypto');

/**
 * CV content detection system
 *
 * Validates the curated CV record for factual accuracy, specificity and
 * professional credibility.
 */
class AIHallucinationDetector {
    constructor() {
        // Determine the correct data directory path
        const currentDir = process.cwd();
        if (currentDir.includes('.github/scripts')) {
            this.dataDir = path.join(currentDir, '../../data');
        } else {
            this.dataDir = path.join(currentDir, 'data');
        }
        this.cacheDir = path.join(this.dataDir, 'validation-cache');
        this.detectionResults = {
            overall_confidence: 0,
            validation_timestamp: new Date().toISOString(),
            detection_layers: {
                quantitative_validation: { passed: 0, failed: 0, warnings: [] },
                timeline_coherence: { passed: 0, failed: 0, warnings: [] },
                generic_language: { score: 0, flags: [] },
                impossible_claims: { detected: [], severity: 'none' },
                consistency_check: { coherent: true, conflicts: [] }
            },
            flagged_content: [],
            recommendations: [],
            urgent_reviews: []
        };

        // AI hallucination patterns and thresholds
        this.hallucinationPatterns = {
            // Impossible technical claims
            impossible_performance: [
                /(\d+)00%\s+(?:improvement|increase|boost)/gi,  // >1000% improvements
                /(\d{4,})\s*x\s+(?:faster|quicker|speedier)/gi, // Implausible speed increases
                /reduced.*from\s+hours?\s+to\s+seconds?/gi,      // Impossible time reductions
                /(\d+)\s*billion\s+(?:users?|requests?)/gi      // Impossible scale claims
            ],

            // Generic AI language patterns
            generic_ai_phrases: [
                /leveraging\s+(?:cutting-edge|state-of-the-art|advanced)/gi,
                /innovative\s+solutions?\s+that\s+deliver/gi,
                /robust\s+and\s+scalable\s+(?:architecture|system)/gi,
                /seamlessly\s+integrat(?:ed?|ing)/gi,
                /comprehensive\s+(?:framework|solution|approach)/gi,
                /end-to-end\s+(?:solution|implementation)/gi
            ],

            // Timeline impossibilities
            timeline_violations: [
                /within\s+(\d+)\s+(?:day|week)s?\s+.*(?:complete|built|developed)/gi,
                /single\s+day.*(?:architected|designed|built)/gi,
                /overnight.*(?:transformation|migration|rebuild)/gi
            ],

            // Quantitative exaggerations
            suspicious_metrics: [
                /(\d+)%\s+(?:reduction|decrease).*(?:latency|time|cost)/gi,
                /saved\s+\$?(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:million|billion)?/gi,
                /increased.*by\s+(\d+)%/gi,
                /(\d+)x\s+(?:more\s+)?(?:efficient|faster|better)/gi
            ],

            // AI meta-commentary patterns (leaked prompt artifacts)
            meta_commentary: [
                /\bAI[- ]enhanced\b/gi,
                /\boptimized\s+for\b/gi,
                /\benhanced\s+by\s+AI\b/gi,
                /\bleveraging\s+AI\b/gi,
                /\[NOTE:/gi,
                /\[TODO:/gi,
                /\bTODO:/gi,
                /\bNOTE:/gi,
                /\[AI\b/gi,
                /\bgenerated\s+by\s+(?:AI|Claude|GPT|LLM)/gi,
                /\boptimized\s+by\s+(?:AI|Claude|GPT|LLM)/gi,
                /\bas\s+an\s+AI\s+(?:language\s+)?model\b/gi,
                /\bI(?:'m| am)\s+an?\s+AI\b/gi,
                // NOTE: "prompt engineering" is a legitimate skill on this CV,
                // not meta-commentary — only flag instruction/template leakage.
                /\bprompt\s+(?:instructions?|template)\b/gi,
                /\bhere(?:'s| is)\s+(?:a|an|the)\s+(?:revised|updated|improved|enhanced)\s+version\b/gi,
                /\bI've\s+(?:revised|updated|improved|enhanced|rewritten)\b/gi,
                /\bplease\s+(?:review|note|see)\s+(?:the\s+)?(?:following|below|above)\b/gi
            ]
        };

        // Credibility scoring weights
        this.scoringWeights = {
            quantitative_accuracy: 0.35,
            timeline_coherence: 0.25,
            consistency: 0.40,
            generic_language_penalty: 0.15,
            impossible_claims_penalty: 0.25
        };
    }

    /**
     * Main hallucination detection pipeline
     */
    async detectHallucinations() {
        console.log('🛡️ **CV CONTENT DETECTION INITIATED**');
        console.log('🔍 Validating curated CV content against evidence...');
        console.log('');

        try {
            // Ensure cache directory exists
            await this.ensureCacheDirectory();

            const cvData = await this.loadCVData();

            if (!cvData || Object.keys(cvData).length === 0) {
                console.log('⚠️ No base CV data found — nothing to validate');
                return this.generateEmptyReport();
            }

            console.log('📊 **DETECTION LAYERS ANALYSIS (base CV)**');

            // Layer: generic language detection
            await this.detectGenericLanguage(cvData);

            // Layer: impossible claims detection
            await this.detectImpossibleClaims(cvData);

            // Layer: meta-commentary detection
            await this.detectMetaCommentary(cvData);

            // Layer: curated-record integrity
            await this.validateBaseCVIntegrity(cvData);

            // Calculate overall confidence score
            this.calculateOverallConfidenceForBaseCVOnly();

            // Generate recommendations
            await this.generateRecommendations();

            // Save results
            await this.saveDetectionResults();

            // Display summary
            this.displayValidationSummary();

            return this.detectionResults;

        } catch (error) {
            console.error('❌ Content detection failed:', error.message);
            throw error;
        }
    }

    async detectGenericLanguage(content) {
        console.log('3️⃣ Detecting generic AI language patterns...');

        const textContent = this.extractAllText(content);
        let genericScore = 0;
        const detectedPatterns = [];

        // Check generic AI patterns
        const genericPatterns = this.hallucinationPatterns.generic_ai_phrases || [];
        for (const pattern of genericPatterns) {
            const matches = textContent.match(pattern) || [];
            if (matches.length > 0) {
                genericScore += matches.length * 10; // Each match adds 10 to generic score
                detectedPatterns.push({
                    pattern: pattern.source,
                    matches: matches.length,
                    examples: matches.slice(0, 3)
                });
            }
        }

        this.detectionResults.detection_layers.generic_language = {
            score: genericScore,
            threshold: 50, // Above 50 is concerning
            flags: detectedPatterns
        };

        console.log(`   🤖 Generic language score: ${genericScore}/100 (lower is better)`);

        if (genericScore > 50) {
            this.detectionResults.flagged_content.push({
                type: 'generic_ai_language',
                score: genericScore,
                patterns: detectedPatterns,
                severity: genericScore > 80 ? 'high' : 'medium'
            });
        }
    }

    /**
     * Layer 4: Detect impossible or highly implausible claims
     */
    async detectImpossibleClaims(content) {
        console.log('4️⃣ Detecting impossible claims...');

        const textContent = this.extractAllText(content);
        const impossibleClaims = [];

        // Check each category of impossible patterns
        for (const [category, patterns] of Object.entries(this.hallucinationPatterns)) {
            if (category === 'generic_ai_phrases' || category === 'meta_commentary') continue;

            if (Array.isArray(patterns)) {
                for (const pattern of patterns) {
                    const matches = textContent.match(pattern) || [];
                    for (const match of matches) {
                        impossibleClaims.push({
                            category: category,
                            claim: match,
                            severity: this.assessClaimSeverity(match, category)
                        });
                    }
                }
            }
        }

        this.detectionResults.detection_layers.impossible_claims = {
            detected: impossibleClaims,
            count: impossibleClaims.length,
            severity: this.getOverallSeverity(impossibleClaims)
        };

        console.log(`   🚨 Impossible claims detected: ${impossibleClaims.length}`);

        if (impossibleClaims.length > 0) {
            this.detectionResults.flagged_content.push({
                type: 'impossible_claims',
                claims: impossibleClaims,
                severity: 'high'
            });
        }
    }

    /**
     * Layer 6: Detect AI meta-commentary that leaked into content
     */
    async detectMetaCommentary(content) {
        console.log('6️⃣ Detecting AI meta-commentary leakage...');

        const textContent = this.extractAllText(content);
        const metaFlags = [];

        const metaPatterns = this.hallucinationPatterns.meta_commentary || [];
        for (const pattern of metaPatterns) {
            const matches = textContent.match(pattern) || [];
            for (const match of matches) {
                metaFlags.push({
                    type: 'meta_commentary',
                    match: match,
                    pattern: pattern.source,
                    severity: 'high'
                });
            }
        }

        if (metaFlags.length > 0) {
            console.log(`   🗯️ Meta-commentary leaks found: ${metaFlags.length}`);
            this.detectionResults.flagged_content.push({
                type: 'meta_commentary',
                flags: metaFlags,
                count: metaFlags.length,
                severity: 'high'
            });
        } else {
            console.log('   🗯️ No meta-commentary leaks detected');
        }
    }

    /**
     * Validate the base CV itself for hallucination patterns, independent of AI enhancements
     */
    async validateBaseCVIntegrity(cvData) {
        console.log('7️⃣ Validating base CV integrity...');

        const textContent = this.extractAllText(cvData);
        const issues = [];

        // Check for generic AI language in base CV
        const genericPatterns = this.hallucinationPatterns.generic_ai_phrases || [];
        for (const pattern of genericPatterns) {
            const matches = textContent.match(pattern) || [];
            for (const match of matches) {
                issues.push({
                    type: 'base_cv_generic_language',
                    match: match,
                    severity: 'medium'
                });
            }
        }

        // Check for impossible claims in base CV
        for (const [category, patterns] of Object.entries(this.hallucinationPatterns)) {
            if (category === 'generic_ai_phrases' || category === 'meta_commentary') continue;
            if (!Array.isArray(patterns)) continue;
            for (const pattern of patterns) {
                const matches = textContent.match(pattern) || [];
                for (const match of matches) {
                    issues.push({
                        type: 'base_cv_impossible_claim',
                        category: category,
                        match: match,
                        severity: 'high'
                    });
                }
            }
        }

        // Check for meta-commentary in base CV
        const metaPatterns = this.hallucinationPatterns.meta_commentary || [];
        for (const pattern of metaPatterns) {
            const matches = textContent.match(pattern) || [];
            for (const match of matches) {
                issues.push({
                    type: 'base_cv_meta_commentary',
                    match: match,
                    severity: 'high'
                });
            }
        }

        // Check for future dates in experience
        const currentYear = new Date().getFullYear();
        if (cvData.experience && Array.isArray(cvData.experience)) {
            for (const exp of cvData.experience) {
                if (exp.period) {
                    const yearMatches = exp.period.match(/\b(20\d{2})\b/g);
                    if (yearMatches) {
                        for (const yr of yearMatches) {
                            if (parseInt(yr, 10) > currentYear + 1) {
                                issues.push({
                                    type: 'base_cv_future_date',
                                    field: `experience: ${exp.position}`,
                                    value: exp.period,
                                    severity: 'high'
                                });
                            }
                        }
                    }
                }
            }
        }

        if (issues.length > 0) {
            console.log(`   📄 Base CV issues found: ${issues.length}`);
            this.detectionResults.flagged_content.push({
                type: 'base_cv_integrity',
                issues: issues,
                count: issues.length,
                severity: issues.some(i => i.severity === 'high') ? 'high' : 'medium'
            });
        } else {
            console.log('   📄 Base CV integrity check passed');
        }
    }

    /**
     * Calculate confidence when only base CV is being validated (no AI enhancements)
     */
    calculateOverallConfidenceForBaseCVOnly() {
        const genericPenalty = Math.min(50, this.detectionResults.detection_layers.generic_language.score);
        const impossiblePenalty = (this.detectionResults.detection_layers.impossible_claims.count || 0) * 30;

        // Count meta-commentary and base CV integrity issues
        const metaFlags = this.detectionResults.flagged_content.filter(
            f => f.type === 'meta_commentary'
        );
        const metaCount = metaFlags.reduce((sum, f) => sum + (f.count || 0), 0);
        const metaPenalty = metaCount * 10;

        const baseCVIssues = this.detectionResults.flagged_content.filter(
            f => f.type === 'base_cv_integrity'
        );
        const baseCVHighCount = baseCVIssues.reduce((sum, f) => {
            if (!f.issues) return sum;
            return sum + f.issues.filter(i => i.severity === 'high').length;
        }, 0);
        const baseCVPenalty = baseCVHighCount * 15;

        const overallScore = Math.max(0, 100 - genericPenalty - impossiblePenalty - metaPenalty - baseCVPenalty);
        this.detectionResults.overall_confidence = Math.round(overallScore);

        console.log('');
        console.log(`🎯 **OVERALL CONFIDENCE SCORE: ${this.detectionResults.overall_confidence}/100**`);
        console.log('');
    }

    /**
     * Generate actionable recommendations based on detection results
     */
    async generateRecommendations() {
        const recommendations = [];
        const urgentReviews = [];

        // Critical issues requiring immediate attention
        if (this.detectionResults.overall_confidence < 70) {
            urgentReviews.push({
                priority: 'critical',
                message: 'Low confidence score requires immediate content review',
                action: 'Manual review and fact-checking of all generated content'
            });
        }

        // Specific recommendations based on detection results
        const flaggedCount = this.detectionResults.flagged_content.length;
        if (flaggedCount > 5) {
            recommendations.push({
                category: 'content_quality',
                message: `${flaggedCount} flagged items require attention`,
                action: 'Review and correct flagged content before deployment'
            });
        }

        // Generic language recommendations
        const genericScore = this.detectionResults.detection_layers.generic_language.score;
        if (genericScore > 50) {
            recommendations.push({
                category: 'authenticity',
                message: 'High generic language score indicates AI-generated feel',
                action: 'Revise content to be more specific and personal'
            });
        }

        // Quantitative accuracy recommendations
        const quantAccuracy = this.detectionResults.detection_layers.quantitative_validation.accuracy_rate;
        if (quantAccuracy < 0.8) {
            recommendations.push({
                category: 'accuracy',
                message: 'Low quantitative accuracy detected',
                action: 'Verify all numerical claims against GitHub data'
            });
        }

        // Meta-commentary recommendations
        const metaFlags = this.detectionResults.flagged_content.filter(f => f.type === 'meta_commentary');
        if (metaFlags.length > 0) {
            urgentReviews.push({
                priority: 'high',
                message: 'AI meta-commentary detected in content — prompt artifacts have leaked through',
                action: 'Remove all AI meta-commentary references before deployment'
            });
        }

        this.detectionResults.recommendations = recommendations;
        this.detectionResults.urgent_reviews = urgentReviews;
    }

    /**
     * Helper methods (implementation details)
     */
    extractAllText(content) {
        if (typeof content === 'string') return content;
        return JSON.stringify(content, null, 2);
    }

    /**
     * Assess the severity of a single claim
     */
    assessClaimSeverity(claimText, category) {
        const text = claimText.toLowerCase();

        // Impossible performance claims are always high severity
        if (category === 'impossible_performance') return 'high';

        // Timeline violations are high severity
        if (category === 'timeline_violations') return 'high';

        // Suspicious metrics: severity depends on the magnitude
        if (category === 'suspicious_metrics') {
            const numMatch = claimText.match(/(\d+)/);
            if (numMatch) {
                const num = parseInt(numMatch[1], 10);
                if (num > 500) return 'high';
                if (num > 100) return 'medium';
            }
            // Dollar amounts with million/billion
            if (/million|billion/i.test(text)) return 'high';
            return 'medium';
        }

        return 'medium';
    }

    /**
     * Determine the overall severity from a list of claims
     */
    getOverallSeverity(claims) {
        if (claims.length === 0) return 'none';
        if (claims.some(c => c.severity === 'high')) return 'high';
        if (claims.some(c => c.severity === 'medium')) return 'medium';
        return 'low';
    }

    async loadCVData() {
        try {
            const cvPath = path.join(this.dataDir, 'base-cv.json');
            const content = await fs.readFile(cvPath, 'utf8');
            return JSON.parse(content);
        } catch {
            console.warn('⚠️ Base CV data not found');
            return {};
        }
    }

    /**
     * Utility methods
     */
    async ensureCacheDirectory() {
        try {
            await fs.mkdir(this.cacheDir, { recursive: true });
        } catch {
            // Directory already exists or creation failed
        }
    }

    generateEmptyReport() {
        // A missing base CV is an operational failure, not a clean bill of
        // health — score 0 so the gate fails loudly instead of vacuously passing.
        return {
            overall_confidence: 0,
            validation_timestamp: new Date().toISOString(),
            message: 'Nothing to validate: base CV missing — failing closed',
            detection_layers: {},
            flagged_content: [],
            recommendations: []
        };
    }

    async saveDetectionResults() {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const resultsPath = path.join(this.dataDir, `validation-report-${timestamp}.json`);

        await fs.writeFile(resultsPath, JSON.stringify(this.detectionResults, null, 2), 'utf8');

        // Also save as latest report
        const latestPath = path.join(this.dataDir, 'latest-validation-report.json');
        await fs.writeFile(latestPath, JSON.stringify(this.detectionResults, null, 2), 'utf8');

        console.log(`💾 Validation report saved: ${resultsPath}`);
    }

    displayValidationSummary() {
        console.log('📋 **VALIDATION SUMMARY**');
        console.log('========================');
        console.log(`🎯 Overall Confidence: ${this.detectionResults.overall_confidence}/100`);
        console.log(`🚨 Flagged Items: ${this.detectionResults.flagged_content.length}`);
        console.log(`⚠️ Recommendations: ${this.detectionResults.recommendations.length}`);
        console.log(`🔥 Urgent Reviews: ${this.detectionResults.urgent_reviews.length}`);

        if (this.detectionResults.overall_confidence >= 90) {
            console.log('✅ EXCELLENT: Content has high credibility');
        } else if (this.detectionResults.overall_confidence >= 70) {
            console.log('⚠️ GOOD: Minor issues detected, review recommended');
        } else {
            console.log('🚨 CRITICAL: Significant issues detected, immediate review required');
        }

        console.log('');
    }
}

/**
 * Main execution function
 */
async function main() {
    const detector = new AIHallucinationDetector();

    try {
        const results = await detector.detectHallucinations();

        // Exit with error code if critical issues detected
        if (results.overall_confidence < 70) {
            console.error('🚨 CRITICAL VALIDATION FAILURES DETECTED');
            process.exit(1);
        }

        console.log('✅ CV content detection completed successfully');
        process.exit(0);

    } catch (error) {
        console.error('❌ CV content detection failed:', error.message);
        process.exit(1);
    }
}

// Run if called directly
if (require.main === module) {
    main();
}

module.exports = { AIHallucinationDetector };
