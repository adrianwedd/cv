'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ContentGuardian = require('./content-guardian');

test('derives rejected wording from canonical retired claims', () => {
    const guardian = new ContentGuardian();
    const phrases = guardian.retiredPhrases({
        claims: [
            { id: 'ret.example', status: 'retired', claim: "RETIRED: 'inflated claim'." },
            { id: 'verified.example', status: 'verified', claim: "'allowed wording'" }
        ]
    });

    assert.deepEqual(phrases, [{ id: 'ret.example', phrase: 'inflated claim' }]);
});

test('current canonical spine exposes every retired phrase to the guard', async () => {
    const guardian = new ContentGuardian();
    const spine = await guardian.loadCareerSpine();
    const retired = spine.claims.filter((claim) => claim.status === 'retired');
    assert.ok(retired.length > 0);
    assert.ok(guardian.retiredPhrases(spine).length > 0);
});
