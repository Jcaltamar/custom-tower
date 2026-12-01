import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildTowerSnapshot } from "../lib/tower-snapshot.ts";
import { collectSessionStats } from "../lib/shell-stats.ts";
import { replayTodo, TODO_PROGRESS_EVENT } from "../lib/shell-todo.ts";

describe("tower-snapshot", () => {
	it("populates project git fields and defaults floor name to worktreeName", () => {
		const snap = buildTowerSnapshot({
			sessionId: "s-1",
			cwd: "/work/my-app-WORKTREES/feat-x",
			git: {
				repoRoot: "/work/my-app",
				repoName: "my-app",
				worktreeName: "feat-x",
				branch: "feat/x",
			},
			stats: { cost: 0, input: 0, output: 0 },
			todos: [],
			agents: [],
			now: 1000,
		});

		assert.equal(snap.name, "feat-x");
		assert.deepEqual(snap.project, {
			cwd: "/work/my-app-WORKTREES/feat-x",
			name: "my-app",
			repoRoot: "/work/my-app",
			worktreeName: "feat-x",
			branch: "feat/x",
			isWorktree: true,
		});
	});

	it("prefers git.worktreeName over sessionName when both are provided", () => {
		const snap = buildTowerSnapshot({
			sessionId: "s-3",
			sessionName: "some-task-alias",
			cwd: "/work/clinica-WORKTREES/gineco-obstetricia",
			git: {
				repoRoot: "/work/clinica",
				repoName: "clinica",
				worktreeName: "gineco-obstetricia",
				branch: "feat/gineco",
			},
			stats: { cost: 0, input: 0, output: 0 },
			todos: [],
			agents: [],
			now: 1000,
		});

		assert.equal(snap.name, "gineco-obstetricia");
	});

	it("keeps non-git project shape when git is omitted", () => {
		const snap = buildTowerSnapshot({
			sessionId: "s-2",
			cwd: "/tmp/plain",
			stats: { cost: 0, input: 0, output: 0 },
			todos: [],
			agents: [],
			now: 1000,
		});
		assert.equal(snap.name, "plain");
		assert.deepEqual(snap.project, { cwd: "/tmp/plain", name: "plain" });
	});
});

describe("shell-stats", () => {
	it("collects stats and strips provider prefix and control chars from model names", () => {
		const stats = collectSessionStats([
			{
				type: "message",
				message: {
					role: "assistant",
					model: "claude-bridge/claude-sonnet-4\x1b[31m\x07",
					usage: { input: 100, output: 50, cacheRead: 20, cacheWrite: 10, cost: { total: 0.25 } },
				},
			},
			{
				type: "message",
				message: {
					role: "assistant",
					model: "openai/gpt-5",
					usage: { input: 200, output: 100, cost: { total: 0.5 } },
				},
			},
		]);
		assert.equal(stats.input, 300);
		assert.equal(stats.output, 150);
		assert.equal(stats.cost, 0.75);
		assert.equal(stats.models.length, 2);
		assert.equal(stats.models[0].model, "gpt-5");
		assert.equal(stats.models[1].model, "claude-sonnet-4");
	});
});

describe("shell-todo", () => {
	it("exports TODO_PROGRESS_EVENT and replays gentleTodo and rpiv-todo shapes", () => {
		assert.equal(TODO_PROGRESS_EVENT, "gentle-pi:todo:progress");
		const state1 = replayTodo([
			{
				type: "message",
				message: {
					role: "toolResult",
					toolName: "todo",
					isError: false,
					details: { gentleTodo: { tasks: [{ id: 1, title: "Write tests", status: "in_progress" }], nextId: 2, updatedTurn: 1 } },
				},
			},
		]);
		assert.equal(state1.tasks.length, 1);
		assert.equal(state1.tasks[0].title, "Write tests");
		assert.equal(state1.tasks[0].status, "in_progress");

		const state2 = replayTodo([
			{
				type: "message",
				message: {
					role: "toolResult",
					toolName: "todo",
					isError: false,
					details: { tasks: [{ id: 1, subject: "Build", status: "in_progress", activeForm: "Building" }] },
				},
			},
		]);
		assert.equal(state2.tasks.length, 1);
		assert.equal(state2.tasks[0].title, "Build");
		assert.equal(state2.tasks[0].note, "Building");
	});
});
