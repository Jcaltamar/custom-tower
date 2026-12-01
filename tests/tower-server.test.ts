import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startTowerServer, type TowerServer } from "../lib/tower-server.ts";
import { writeTowerSnapshot } from "../lib/tower-hub.ts";
import { buildTowerSnapshot } from "../lib/tower-snapshot.ts";

const tempDirs: string[] = [];
const servers: TowerServer[] = [];

function makeTmp(): string {
	const dir = mkdtempSync(join(tmpdir(), "tower-server-test-"));
	tempDirs.push(dir);
	return dir;
}

function initRepo(dir: string): void {
	execFileSync("git", ["init", "-b", "main"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["config", "user.name", "Test"], { cwd: dir, stdio: "ignore" });
	writeFileSync(join(dir, "README.md"), "# test\n");
	execFileSync("git", ["add", "README.md"], { cwd: dir, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "init"], { cwd: dir, stdio: "ignore" });
}

afterEach(async () => {
	while (servers.length) {
		await servers.pop()!.close();
	}
	while (tempDirs.length) {
		rmSync(tempDirs.pop()!, { recursive: true, force: true });
	}
});

describe("tower-server", () => {
	it("validates Origin against Host header and supports host 0.0.0.0 + lanUrls", async () => {
		const tmp = makeTmp();
		const hubDir = join(tmp, "hub");
		const webDir = join(tmp, "web");
		mkdirSync(hubDir, { recursive: true });
		mkdirSync(webDir, { recursive: true });
		writeFileSync(join(webDir, "index.html"), "<h1>ok</h1>");

		const srv = await startTowerServer({
			hubDir,
			webDir,
			token: "tok123",
			host: "0.0.0.0",
			port: 0,
		});
		servers.push(srv);
		assert.equal(srv.host, "0.0.0.0");
		assert.ok(Array.isArray(srv.lanUrls));

		// Mismatched Origin rejected with 403
		const badOrigin = await fetch(`http://127.0.0.1:${srv.port}/tok123/api/sessions`, {
			headers: { Origin: "http://evil.example.com" },
		});
		assert.equal(badOrigin.status, 403);

		// Matching Origin (same as Host) succeeds
		const goodOrigin = await fetch(`http://127.0.0.1:${srv.port}/tok123/api/sessions`, {
			headers: { Origin: `http://127.0.0.1:${srv.port}` },
		});
		assert.equal(goodOrigin.status, 200);

		// Missing Origin on POST rejected with 403
		const noOriginPost = await fetch(`http://127.0.0.1:${srv.port}/tok123/api/action`, {
			method: "POST",
			body: JSON.stringify({ type: "new-floor", project: "/tmp/x" }),
		});
		assert.equal(noOriginPost.status, 403);
	});

	it("serves GET /api/worktrees and creates worktrees on POST new-floor", async () => {
		const tmp = makeTmp();
		const hubDir = join(tmp, "hub");
		const webDir = join(tmp, "web");
		const repo = join(tmp, "my-app");
		mkdirSync(hubDir, { recursive: true });
		mkdirSync(webDir, { recursive: true });
		mkdirSync(repo, { recursive: true });
		writeFileSync(join(webDir, "index.html"), "<h1>ok</h1>");
		initRepo(repo);

		writeTowerSnapshot(hubDir, {
			pid: process.pid,
			...buildTowerSnapshot({
				sessionId: "sess-1",
				cwd: repo,
				git: { repoRoot: repo, repoName: "my-app", worktreeName: "my-app", branch: "main" },
				stats: { cost: 0, input: 0, output: 0 },
				todos: [],
				agents: [],
				now: Date.now(),
			}),
		});

		const launched: Array<{ cwd: string; label?: string; prompt?: string }> = [];
		const srv = await startTowerServer({
			hubDir,
			webDir,
			token: "tok123",
			port: 0,
			onNewFloor: async (spec) => {
				launched.push(spec);
			},
		});
		servers.push(srv);

		// Unrecognized cwd returns 403
		const forbidden = await fetch(`${srv.url}api/worktrees?cwd=${encodeURIComponent("/tmp/unknown")}`);
		assert.equal(forbidden.status, 403);

		// Valid cwd returns worktrees with activeCount
		const wtRes = await fetch(`${srv.url}api/worktrees?cwd=${encodeURIComponent(repo)}`);
		assert.equal(wtRes.status, 200);
		const wtBody = (await wtRes.json()) as { repoRoot: string; repoName: string; worktrees: Array<{ path: string; name: string; activeCount: number }> };
		assert.equal(wtBody.repoRoot, repo);
		assert.equal(wtBody.repoName, "my-app");
		assert.equal(wtBody.worktrees.length, 1);
		assert.equal(wtBody.worktrees[0].activeCount, 1);

		// POST new-floor with worktreeName creates worktree and passes { cwd, label, prompt } to onNewFloor
		const actRes = await fetch(`${srv.url}api/action`, {
			method: "POST",
			headers: { Origin: `http://127.0.0.1:${srv.port}`, "Content-Type": "application/json" },
			body: JSON.stringify({ type: "new-floor", project: repo, worktreeName: "feat-wt", prompt: "go" }),
		});
		assert.equal(actRes.status, 202);
		assert.equal(launched.length, 1);
		assert.equal(launched[0].cwd, join(tmp, "my-app-WORKTREES", "feat-wt"));
		assert.equal(launched[0].label, "feat-wt");
		assert.equal(launched[0].prompt, "go");
	});
});
