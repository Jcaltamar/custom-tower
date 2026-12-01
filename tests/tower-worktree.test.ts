import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { detectGitProject, ensureWorktree, listRepoWorktrees } from "../lib/tower-worktree.ts";

const tempDirs: string[] = [];
function makeTmp(): string {
	const dir = mkdtempSync(join(tmpdir(), "tower-worktree-test-"));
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

afterEach(() => {
	while (tempDirs.length) {
		const d = tempDirs.pop()!;
		rmSync(d, { recursive: true, force: true });
	}
});

describe("tower-worktree", () => {
	it("returns undefined for non-git directory", async () => {
		const dir = makeTmp();
		const res = await detectGitProject(dir);
		assert.equal(res, undefined);
	});

	it("detects main git repo and lists worktrees", async () => {
		const root = makeTmp();
		const repo = join(root, "my-app");
		mkdirSync(repo);
		initRepo(repo);

		const info = await detectGitProject(repo);
		assert.ok(info);
		assert.equal(info.repoRoot, repo);
		assert.equal(info.repoName, "my-app");
		assert.equal(info.worktreePath, repo);
		assert.equal(info.worktreeName, "my-app");
		assert.equal(info.branch, "main");
		assert.equal(info.isWorktree, true);

		const wts = await listRepoWorktrees(repo);
		assert.equal(wts.length, 1);
		assert.equal(wts[0].path, repo);
		assert.equal(wts[0].name, "my-app");
		assert.equal(wts[0].branch, "main");
		assert.equal(wts[0].isMain, true);
	});

	it("creates and reuses a worktree by worktreeName under <repo>-WORKTREES", async () => {
		const root = makeTmp();
		const repo = join(root, "my-app");
		mkdirSync(repo);
		initRepo(repo);

		const created = await ensureWorktree(repo, { worktreeName: "feat-1" });
		const expectedPath = join(dirname(repo), `${basename(repo)}-WORKTREES`, "feat-1");
		assert.equal(created.path, expectedPath);
		assert.equal(created.name, "feat-1");
		assert.equal(created.branch, "feat-1");

		const info = await detectGitProject(expectedPath);
		assert.ok(info);
		assert.equal(info.repoRoot, repo);
		assert.equal(info.repoName, "my-app");
		assert.equal(info.worktreePath, expectedPath);
		assert.equal(info.worktreeName, "feat-1");
		assert.equal(info.branch, "feat-1");
		assert.equal(info.isWorktree, true);

		// Reusing the same worktreeName returns the existing worktree without failing
		const reused = await ensureWorktree(repo, { worktreeName: "feat-1" });
		assert.equal(reused.path, expectedPath);
		assert.equal(reused.name, "feat-1");

		// Passing worktreePath for an existing worktree succeeds
		const byPath = await ensureWorktree(repo, { worktreePath: expectedPath });
		assert.equal(byPath.path, expectedPath);
		assert.equal(byPath.name, "feat-1");

		// Passing an unknown worktreePath outside the repo rejects
		await assert.rejects(() => ensureWorktree(repo, { worktreePath: join(root, "other") }));
	});

	it("rejects invalid worktreeName", async () => {
		const root = makeTmp();
		const repo = join(root, "my-app");
		mkdirSync(repo);
		initRepo(repo);

		await assert.rejects(() => ensureWorktree(repo, { worktreeName: ".." }));
		await assert.rejects(() => ensureWorktree(repo, { worktreeName: "." }));
		await assert.rejects(() => ensureWorktree(repo, { worktreeName: "bad/name" }));
	});

	it("attaches to an existing branch when creating a worktree", async () => {
		const root = makeTmp();
		const repo = join(root, "my-app");
		mkdirSync(repo);
		initRepo(repo);
		execFileSync("git", ["branch", "existing-br"], { cwd: repo, stdio: "ignore" });

		const created = await ensureWorktree(repo, { worktreeName: "wt-existing", branch: "existing-br" });
		assert.equal(created.branch, "existing-br");
		const wts = await listRepoWorktrees(repo);
		const found = wts.find((w) => w.name === "wt-existing");
		assert.ok(found);
		assert.equal(found.branch, "existing-br");
		assert.equal(found.isMain, false);
	});
});
