const assert = require('assert');
const fs = require('fs');
const path = require('path');
const NoraAI = require(path.join(__dirname, '..', 'modules', 'nora-ai'));
const noraTts = require(path.join(__dirname, '..', 'modules', 'nora-tts'));

function makeSseResponse(text) {
    const sse = `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`;
    const enc = new TextEncoder().encode(sse);
    let sent = false;
    return {
        ok: true,
        status: 200,
        body: {
            getReader() {
                return {
                    async read() {
                        if (!sent) {
                            sent = true;
                            return { done: false, value: enc };
                        }
                        return { done: true, value: undefined };
                    },
                    async cancel() {}
                };
            }
        }
    };
}

async function runTests() {
    const ai = new NoraAI();

    // 0. System prompt & config baseline
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'nora-ai.json'), 'utf8'));
    for (const status of ['VERIFIED', 'PARTIALLY VERIFIED', 'UNVERIFIED', 'DISPUTED', 'UNKNOWN']) {
        assert(cfg.systemPrompt.includes(status), `data/nora-ai.json must include status ${status}`);
    }

    // 1. Fabricated citations / DOI verification
    const ids = ai.extractIdentifiersFromText('Check DOI 10.1038/s41586-020-2649-2 and arXiv 1605.04343v1');
    assert.deepStrictEqual(ids.dois, ['10.1038/s41586-020-2649-2']);
    assert.deepStrictEqual(ids.arxivIds, ['1605.04343v1']);

    const sanitizedRefs = ai.sanitizeUnverifiedAcademicRefs(
        'Verified paper: https://doi.org/10.1038/s41586-020-2649-2 ; fake: https://doi.org/10.9999/fake.2026 ; fake arxiv: https://arxiv.org/abs/9999.99999',
        new Set(['https://doi.org/10.1038/s41586-020-2649-2']),
        new Set(['10.1038/s41586-020-2649-2'])
    );
    assert(sanitizedRefs.includes('https://doi.org/10.1038/s41586-020-2649-2'), 'verified DOI preserved');
    assert(sanitizedRefs.includes('[UNVERIFIED DOI REMOVED: 10.9999/fake.2026]'), 'fabricated DOI stripped');
    assert(sanitizedRefs.includes('[UNVERIFIED ARXIV REMOVED: 9999.99999]'), 'fabricated arXiv stripped');

    // 2. Wrong arithmetic & deterministic math check
    assert.strictEqual(ai.evaluateArithmeticSafely('25 * 17 + 5'), 430);
    assert.strictEqual(ai.evaluateArithmeticSafely('(12 + 8) / 4'), 5);
    assert.strictEqual(ai.evaluateArithmeticSafely('1 / 0'), null);
    const badArith = ai.inspectArithmeticInText('25 * 17 = 400');
    assert(badArith && badArith[0].actual === 425 && badArith[0].claimed === 400 && badArith[0].status === 'DISPUTED', 'flags wrong arithmetic claim');
    const goodArith = ai.inspectArithmeticInText('25 * 17 = 425');
    assert(goodArith && goodArith[0].status === 'VERIFIED', 'verifies accurate arithmetic claim');

    // 3. Wrong math formulas / inequalities classification
    assert.strictEqual(ai.isMathVerificationQuery('Prove that x^2 + 1 <= 0 for all real x'), true);

    // 4. Contradictory answers & self-correction triggers
    assert.strictEqual(ai.isSelfCorrectionSignal('You contradicted yourself, please check again'), true);
    assert.strictEqual(ai.isSelfCorrectionSignal('Your previous calculation has a mistake, re-verify'), true);
    assert.strictEqual(ai.isSelfCorrectionSignal('galat hai'), true);

    // 5. Unsupported history claims
    assert.strictEqual(ai.isResearchOrCitationQuery('Did an ancient historian cite a lost 3rd century manuscript proving this?'), true);
    assert.strictEqual(ai.needsLiveWebSearch('Verify the primary source for the 14th century battle claim', []), true);

    // 6. Unresolved math problems
    assert.strictEqual(ai.isUnresolvedProblemQuery('Has the Riemann Hypothesis been proven yet?'), true);
    assert.strictEqual(ai.isUnresolvedProblemQuery('Is P vs NP solved?'), true);
    assert.strictEqual(ai.isUnresolvedProblemQuery('What is the exact value of BB(20)?'), true);

    // 7. BB(20) / Busy Beaver regression guard checks
    assert.strictEqual(ai.isBusyBeaverQuery('What is BB(20) and how does it relate to Bell numbers or Yedidia-Aaronson?'), true);

    // End-to-end askStream prompt inspection with mocked fetch (no network dependency)
    const origFetch = global.fetch;
    const capturedRequests = [];
    global.fetch = async (url, opts) => {
        const u = String(url);
        if (u.includes('/chat/completions')) {
            capturedRequests.push(JSON.parse(opts.body));
            const lastUser = capturedRequests[capturedRequests.length - 1].messages.slice(-1)[0]?.content || '';
            if (lastUser.includes('fake citation test')) {
                return makeSseResponse('Status: UNVERIFIED. See https://doi.org/10.5555/invented.doi.999');
            }
            return makeSseResponse('Status: UNKNOWN. Verified guardrail response.');
        }
        return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    };

    try {
        // Test A: BB(20) prompt injection & regression rules
        await ai.ask('Compare BB(20) with Bell numbers, give a 20-state transition table lower bound, and Yedidia-Aaronson result', null, {
            skipAutoWebSearch: true,
            ephemeral: true
        });
        const bbSys = capturedRequests[0].messages[0].content;
        assert(bbSys.includes('[BB(20) / BUSY BEAVER REGRESSION GUARD (MANDATORY)]'), 'BB(20) guardrail injected');
        assert(bbSys.includes('Bell numbers'), 'distinguishes Bell numbers');
        assert(bbSys.includes('7,910 states'), 'enforces Yedidia-Aaronson ~7,910 states');
        assert(bbSys.includes('uncomputable'), 'explains finite maximum vs uncomputable upper bounds');

        // Test B: Wrong arithmetic + self-correction prompt injection
        await ai.ask('Check again: 19 * 23 = 450, you made a mistake earlier', null, {
            history: [
                { role: 'user', content: 'What is 19 * 23?' },
                { role: 'assistant', content: '19 * 23 = 450.' }
            ],
            skipAutoWebSearch: true,
            ephemeral: true
        });
        const mathSys = capturedRequests[1].messages[0].content;
        assert(mathSys.includes('[DETERMINISTIC MATH VERIFICATION]'), 'deterministic math note injected');
        assert(mathSys.includes('437') && mathSys.includes('DISPUTED'), 'identifies exact 437 vs claimed 450');
        assert(mathSys.includes('[FACT RE-VERIFICATION & SELF-CORRECTION MODE (MANDATORY)]'), 'self-correction prompt injected');

        // Test C: Unresolved problem & accuracy classification
        await ai.ask('Give me a proof of the Collatz Conjecture', null, {
            skipAutoWebSearch: true,
            ephemeral: true
        });
        const unresolvedSys = capturedRequests[2].messages[0].content;
        assert(unresolvedSys.includes('[ACCURACY & CLAIM CLASSIFICATION GUARDRAIL]'), 'claim classification guardrail injected');
        assert(unresolvedSys.includes('UNRESOLVED PROBLEM DETECTED'), 'unresolved problem notice injected');
        assert(unresolvedSys.includes('[MATHEMATICAL VERIFICATION GUARDRAIL]'), 'math proof vs numerical vs conjecture rule injected');

        // Test D: Fabricated citation output sanitization
        const citRes = await ai.ask('Provide a paper citation with DOI for fake citation test', null, {
            skipAutoWebSearch: true,
            ephemeral: true
        });
        assert(citRes.ok === true);
        assert(citRes.text.includes('[UNVERIFIED DOI REMOVED: 10.5555/invented.doi.999]'), 'askStream strips fabricated DOI');
    } finally {
        global.fetch = origFetch;
    }

    // 8. Preserved core features check
    assert(ai.getInstantResponse('hello', { voiceCall: true }), 'instant hello preserved');
    assert(ai.checkAbusiveSpeechRedirect('tu pagal chutiya hai', { voiceMode: 'female' }), 'abusive redirect preserved');
    assert.strictEqual(ai.isDetailRequest('poori jankari do'), true);
    assert.strictEqual(ai.isJobSearchQuery('noida digital marketing jobs last 24h'), true);
    assert.strictEqual(ai.isBrowserComparisonQuery('Chrome vs NORA Browser'), true);
    assert.strictEqual(ai.buildContextualText('in hindi', { url: 'nora://newtab/', includeScreenContext: false }), 'in hindi');
    assert.strictEqual(noraTts.activeAudioController.stopAll().ok, true);

    console.log('ALL_ACCURACY_MATH_BB20_TESTS_PASSED');
}

runTests().catch((err) => {
    console.error(err);
    process.exit(1);
});
