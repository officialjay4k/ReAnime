/**
 * Turns a Playwright JSON report into the diff review that gates a merge.
 *
 * Usage:
 *   PLAYWRIGHT_JSON_OUTPUT_NAME=test-results/visual.json npx playwright test --reporter=json,list
 *   node scripts/visual-summary.mjs [test-results/visual.json]
 *
 * Prints a markdown table of failures with the pixel ratio and the paths of the
 * expected/actual/diff images, appends it to $GITHUB_STEP_SUMMARY when that is
 * set, and exits non-zero when anything failed so the job blocks the merge.
 */
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

const reportPath = process.argv[2] ?? 'test-results/visual.json';
if (!existsSync(reportPath)) {
	console.error(`no Playwright report at ${reportPath}; run the suite with the json reporter`);
	process.exit(1);
}

const report = JSON.parse(readFileSync(reportPath, 'utf8'));

const walk = (suite, trail = []) => {
	const rows = [];
	for (const spec of suite.specs ?? []) {
		const path = [...trail, spec.title].join(' › ');
		for (const test of spec.tests ?? []) {
			for (const result of test.results ?? []) {
				rows.push({ path, project: test.projectName, status: result.status, result });
			}
		}
	}
	for (const child of suite.suites ?? []) rows.push(...walk(child, [...trail, child.title]));
	return rows;
};

const results = walk(report);
const failed = results.filter((row) => row.status !== 'passed' && row.status !== 'skipped');

const ratio = (row) => {
	const message = row.result?.error?.message ?? '';
	const match = message.match(/ratio\s+([\d.]+)/i) ?? message.match(/([\d.]+)\s*(?:pixels?|px)\s+diff/i);
	return match ? Number(match[1]) : null;
};

const attachments = (row) => {
	const list = row.result?.attachments ?? [];
	const pick = (name) => list.find((entry) => entry.name === name)?.path ?? '';
	return { expected: pick('expected'), actual: pick('actual'), diff: pick('diff') };
};

const lines = [];
const total = results.length;
const failedCount = failed.length;
lines.push(`### Visual regression: ${total - failedCount}/${total} frames match`);
lines.push('');

if (failedCount) {
	lines.push('| Frame | Viewport | What changed | Diff |');
	lines.push('| --- | --- | --- | --- |');
	for (const row of failed) {
		const { diff } = attachments(row);
		const pct = ratio(row);
		const reason = (row.result?.error?.message ?? row.status).split('\n')[0].slice(0, 120);
		lines.push(
			`| ${row.path} | ${row.project} | ${reason} | ${diff ? `\`${diff}\`` : pct !== null ? `${(pct * 100).toFixed(2)} %` : '—'} |`
		);
	}
	lines.push('');
	lines.push(
		'Expected, actual and diff images are in the `visual-diff` artifact. Approve a change by updating the baselines in the same PR (`npm run test:e2e:update`) so the new frames are reviewed with the code that moved them.'
	);
} else {
	lines.push('No frame drifted. Thresholds: 2 % pixels, 0.2 per-channel colour.');
}

const markdown = lines.join('\n');
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
process.exit(failedCount ? 1 : 0);
