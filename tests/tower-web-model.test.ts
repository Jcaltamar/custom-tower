import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { groupProjects } from "../web/tower/src/model.ts";
import type { TowerSnapshot } from "../web/tower/src/types.ts";

function makeSnapshot(overrides: Partial<TowerSnapshot> & { sessionId: string; project: TowerSnapshot["project"] }): TowerSnapshot {
	return {
		version: 1,
		name: overrides.name ?? overrides.project.worktreeName ?? overrides.project.name,
		model: "test-model",
		context: { percent: 10, window: 100000 },
		cost: { total: 0, input: 0, output: 0 },
		todos: [],
		subagents: [],
		updatedAt: 1000,
		...overrides,
	};
}

describe("tower-web-model groupProjects", () => {
	it("groups sessions sharing the same repoRoot into one building with multiple floors", () => {
		const s1 = makeSnapshot({
			sessionId: "s-2",
			name: "feat-auth",
			project: {
				cwd: "/repos/my-app-WORKTREES/feat-auth",
				name: "my-app",
				repoRoot: "/repos/my-app",
				worktreeName: "feat-auth",
				branch: "feat/auth",
				isWorktree: true,
			},
		});
		const s2 = makeSnapshot({
			sessionId: "s-1",
			name: "my-app",
			project: {
				cwd: "/repos/my-app",
				name: "my-app",
				repoRoot: "/repos/my-app",
				worktreeName: "my-app",
				branch: "main",
				isWorktree: true,
			},
		});

		const projects = groupProjects([s1, s2]);
		assert.equal(projects.length, 1);
		assert.equal(projects[0].id, "my-app");
		assert.equal(projects[0].cwd, "/repos/my-app");
		assert.equal(projects[0].repoRoot, "/repos/my-app");
		assert.equal(projects[0].isWorktreeRepo, true);
		assert.deepEqual(projects[0].sessions.map((s) => s.sessionId), ["s-1", "s-2"]);
	});

	it("keeps non-worktree sessions and different repoRoots as separate buildings", () => {
		const wt = makeSnapshot({
			sessionId: "s-1",
			project: {
				cwd: "/repos/alpha-WORKTREES/wt1",
				name: "alpha",
				repoRoot: "/repos/alpha",
				worktreeName: "wt1",
				branch: "wt1",
				isWorktree: true,
			},
		});
		const otherRepo = makeSnapshot({
			sessionId: "s-2",
			project: {
				cwd: "/repos/beta",
				name: "beta",
				repoRoot: "/repos/beta",
				worktreeName: "beta",
				branch: "main",
				isWorktree: true,
			},
		});
		const plain = makeSnapshot({
			sessionId: "s-3",
			project: {
				cwd: "/tmp/scratch",
				name: "scratch",
			},
		});

		const projects = groupProjects([wt, otherRepo, plain]);
		assert.equal(projects.length, 3);
		assert.deepEqual(
			projects.map((p) => ({ id: p.id, cwd: p.cwd, repoRoot: p.repoRoot, isWorktreeRepo: p.isWorktreeRepo, count: p.sessions.length })),
			[
				{ id: "alpha", cwd: "/repos/alpha", repoRoot: "/repos/alpha", isWorktreeRepo: true, count: 1 },
				{ id: "beta", cwd: "/repos/beta", repoRoot: "/repos/beta", isWorktreeRepo: true, count: 1 },
				{ id: "scratch", cwd: "/tmp/scratch", repoRoot: undefined, isWorktreeRepo: false, count: 1 },
			],
		);
	});

	it("disambiguates distinct buildings that share a display name", () => {
		const a = makeSnapshot({
			sessionId: "s-1",
			project: { cwd: "/work/a/app", name: "app", repoRoot: "/work/a/app", isWorktree: true },
		});
		const b = makeSnapshot({
			sessionId: "s-2",
			project: { cwd: "/work/b/app", name: "app" },
		});

		const projects = groupProjects([b, a]);
		assert.equal(projects.length, 2);
		assert.deepEqual(projects.map((p) => [p.id, p.cwd]), [
			["app", "/work/a/app"],
			["app (2)", "/work/b/app"],
		]);
	});
});
