import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseTowerAction } from "../lib/tower-actions.ts";

describe("tower-actions new-floor", () => {
	it("accepts worktreePath, worktreeName, branch, and prompt", () => {
		const a = parseTowerAction({
			type: "new-floor",
			project: "/work/my-app",
			worktreeName: "feat-1",
			branch: "feat/1",
			prompt: "Implement feature",
		});
		assert.deepEqual(a, {
			type: "new-floor",
			project: "/work/my-app",
			worktreeName: "feat-1",
			branch: "feat/1",
			prompt: "Implement feature",
		});

		const b = parseTowerAction({
			type: "new-floor",
			project: "/work/my-app",
			worktreePath: "/work/my-app-WORKTREES/feat-1",
		});
		assert.deepEqual(b, {
			type: "new-floor",
			project: "/work/my-app",
			worktreePath: "/work/my-app-WORKTREES/feat-1",
		});
	});

	it("rejects invalid worktreeName, branch, worktreePath, and unknown keys", () => {
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", worktreeName: ".." }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", worktreeName: "." }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", worktreeName: "a/b" }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", branch: "-bad" }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", branch: "a..b" }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", worktreePath: "relative/path" }), undefined);
		assert.equal(parseTowerAction({ type: "new-floor", project: "/work/my-app", extra: 1 }), undefined);
	});
});
