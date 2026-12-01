// Gentle Tower: Git worktree awareness.
// Every Git worktree can be a floor, grouped under its canonical repository root.

import { execFile } from "node:child_process";
import { mkdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

export interface GitProjectInfo {
	repoRoot: string;
	repoName: string;
	worktreePath: string;
	worktreeName: string;
	branch?: string;
	isWorktree: true;
}

export interface RepoWorktree {
	path: string;
	name: string;
	branch?: string;
	isMain: boolean;
}

export interface EnsureWorktreeOptions {
	worktreePath?: string;
	worktreeName?: string;
	branch?: string;
}

export interface EnsuredWorktree {
	path: string;
	name: string;
	branch?: string;
}

const WORKTREE_NAME_RE = /^[A-Za-z0-9._-]{1,80}$/;
const BRANCH_NAME_RE = /^[A-Za-z0-9._\/-]{1,120}$/;

function execGit(cwd: string, args: string[]): Promise<string> {
	return new Promise((resolvePromise, rejectPromise) => {
		execFile("git", ["-C", cwd, ...args], { timeout: 10_000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
			if (err) rejectPromise(err);
			else resolvePromise(String(stdout));
		});
	});
}

async function branchExists(repoRoot: string, branch: string): Promise<boolean> {
	try {
		await execGit(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]);
		return true;
	} catch {
		return false;
	}
}

export async function detectGitProject(cwd: string): Promise<GitProjectInfo | undefined> {
	try {
		const [commonDirRaw, topLevelRaw, branchRaw] = await Promise.all([
			execGit(cwd, ["rev-parse", "--git-common-dir"]),
			execGit(cwd, ["rev-parse", "--show-toplevel"]),
			execGit(cwd, ["branch", "--show-current"]).catch(() => ""),
		]);
		const commonDir = commonDirRaw.trim();
		const topLevel = topLevelRaw.trim();
		if (!commonDir || !topLevel) return undefined;

		let repoRoot = resolve(cwd, commonDir);
		if (commonDir === ".git" || basename(repoRoot) === ".git") {
			repoRoot = dirname(repoRoot);
		}
		const branch = branchRaw.trim() || undefined;
		return {
			repoRoot,
			repoName: basename(repoRoot),
			worktreePath: topLevel,
			worktreeName: basename(topLevel),
			...(branch ? { branch } : {}),
			isWorktree: true,
		};
	} catch {
		return undefined;
	}
}

export async function listRepoWorktrees(cwd: string): Promise<RepoWorktree[]> {
	const raw = await execGit(cwd, ["worktree", "list", "--porcelain"]);
	const worktrees: RepoWorktree[] = [];
	let current: { path: string; branch?: string } | undefined;

	for (const line of raw.split(/\r?\n/)) {
		if (line.startsWith("worktree ")) {
			if (current) {
				worktrees.push({
					path: current.path,
					name: basename(current.path),
					...(current.branch ? { branch: current.branch } : {}),
					isMain: worktrees.length === 0,
				});
			}
			current = { path: line.slice("worktree ".length).trim() };
		} else if (current && line.startsWith("branch ")) {
			const ref = line.slice("branch ".length).trim();
			current.branch = ref.replace(/^refs\/heads\//, "");
		}
	}
	if (current) {
		worktrees.push({
			path: current.path,
			name: basename(current.path),
			...(current.branch ? { branch: current.branch } : {}),
			isMain: worktrees.length === 0,
		});
	}
	return worktrees;
}

export async function ensureWorktree(repoRoot: string, opts: EnsureWorktreeOptions): Promise<EnsuredWorktree> {
	if (opts.worktreePath !== undefined) {
		const target = resolve(opts.worktreePath);
		const existing = await listRepoWorktrees(repoRoot);
		const match = existing.find((w) => resolve(w.path) === target);
		if (!match) {
			throw new Error(`Gentle Tower: unknown worktree path ${opts.worktreePath}`);
		}
		return {
			path: match.path,
			name: match.name,
			...(match.branch ? { branch: match.branch } : {}),
		};
	}

	const name = opts.worktreeName;
	if (!name || !WORKTREE_NAME_RE.test(name) || name === "." || name === "..") {
		throw new Error(`Gentle Tower: invalid worktree name ${JSON.stringify(name)}`);
	}

	const worktreesRoot = join(dirname(repoRoot), `${basename(repoRoot)}-WORKTREES`);
	const targetPath = join(worktreesRoot, name);

	const existing = await listRepoWorktrees(repoRoot);
	const reused = existing.find((w) => w.name === name || resolve(w.path) === resolve(targetPath));
	if (reused) {
		return {
			path: reused.path,
			name: reused.name,
			...(reused.branch ? { branch: reused.branch } : {}),
		};
	}

	const targetBranch = opts.branch || name;
	if (!BRANCH_NAME_RE.test(targetBranch) || targetBranch.includes("..") || targetBranch.startsWith("-")) {
		throw new Error(`Gentle Tower: invalid branch name ${JSON.stringify(targetBranch)}`);
	}

	mkdirSync(worktreesRoot, { recursive: true });
	const exists = await branchExists(repoRoot, targetBranch);
	if (exists) {
		await execGit(repoRoot, ["worktree", "add", targetPath, targetBranch]);
	} else {
		await execGit(repoRoot, ["worktree", "add", "-b", targetBranch, targetPath]);
	}

	return {
		path: targetPath,
		name,
		branch: targetBranch,
	};
}
