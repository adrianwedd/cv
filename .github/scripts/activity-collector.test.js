'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    allPublicRepos,
    publishableRepositories,
    projectEvidenceFingerprint,
} = require('./activity-collector');

test('repository discovery paginates past the former 100-repository ceiling', async () => {
    const pages = [
        Array.from({ length: 100 }, (_, index) => ({ name: `repo-${index}` })),
        [{ name: 'repo-100' }, { name: 'repo-101' }],
    ];
    const calls = [];
    const repos = await allPublicRepos(async (page) => {
        calls.push(page);
        return pages[page - 1] || [];
    });

    assert.equal(repos.length, 102);
    assert.deepEqual(calls, [1, 2]);
});

test('published activity evidence excludes private repository metadata', () => {
    const since = new Date('2026-01-01T00:00:00Z');
    const repos = publishableRepositories([
        { name: 'public-work', private: false, pushed_at: '2026-12-01T00:00:00Z', description: 'safe' },
        { name: 'private-client', private: true, pushed_at: '2026-12-01T00:00:00Z', description: 'must not escape' },
    ], since);

    assert.deepEqual(repos.map((repo) => repo.name), ['public-work']);
    assert.doesNotMatch(JSON.stringify(repos), /private-client|must not escape/);
});

test('professional evidence fingerprint ignores activity churn but detects project meaning changes', () => {
    const original = {
        summary: { total_commits: 10 },
        languages: { Python: 100 },
        repositories: [{ name: 'crapwatch', description: 'Environmental evidence' }],
    };
    const churnOnly = {
        ...original,
        summary: { total_commits: 9000 },
        languages: { TypeScript: 500000 },
    };
    const changedMeaning = {
        ...original,
        repositories: [{ name: 'crapwatch', description: 'Published environmental data system' }],
    };

    assert.equal(projectEvidenceFingerprint(original), projectEvidenceFingerprint(churnOnly));
    assert.notEqual(projectEvidenceFingerprint(original), projectEvidenceFingerprint(changedMeaning));
});
