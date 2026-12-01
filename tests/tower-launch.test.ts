import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLaunchScript, launchInTerminal } from "../lib/tower-launch.ts";

const tempDirs: string[] = [];
function makeTmp(): string {
	const dir = mkdtempSync(join(tmpdir(), "tower-launch-test-"));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length) {
		rmSync(tempDirs.pop()!, { recursive: true, force: true });
	}
});

describe("tower-launch", () => {
	it("includes export GENTLE_TOWER=off in buildLaunchScript", () => {
		const script = buildLaunchScript({
			cwd: "/work/app",
			node: "/usr/bin/node",
			launcher: "/opt/gentle-shell.mjs",
			prompt: "hello",
		});
		assert.match(script, /^#!\/bin\/sh\nrm -f "\$0"\nexport GENTLE_TOWER=off\ncd '\/work\/app' && exec /);
	});

	it("launches via herdr workspace create + pane run when HERDR_ENV=1", async () => {
		const tmp = makeTmp();
		const calls: Array<{ cmd: string; args: string[] }> = [];
		let scriptBody = "";
		await launchInTerminal(
			{ cwd: "/work/app", node: "/usr/bin/node", launcher: "/opt/gentle-shell.mjs", label: "feat-1", prompt: "hi" },
			{
				tmpRoot: tmp,
				platform: "linux",
				env: { HERDR_ENV: "1" },
				execFile: async (cmd, args) => {
					calls.push({ cmd, args: [...args] });
					if (args[0] === "workspace" && args[1] === "create") {
						return { stdout: JSON.stringify({ result: { root_pane: "pane-42" } }), stderr: "" };
					}
					if (args[0] === "pane" && args[1] === "run") {
						scriptBody = readFileSync(args[3], "utf8");
						return { stdout: "", stderr: "" };
					}
					throw new Error("unexpected");
				},
			},
		);

		assert.equal(calls.length, 2);
		assert.equal(calls[0].cmd, "herdr");
		assert.deepEqual(calls[0].args, ["workspace", "create", "--cwd", "/work/app", "--label", "feat-1", "--no-focus"]);
		assert.equal(calls[1].cmd, "herdr");
		assert.equal(calls[1].args[0], "pane");
		assert.equal(calls[1].args[1], "run");
		assert.equal(calls[1].args[2], "pane-42");
		assert.match(scriptBody, /export GENTLE_TOWER=off/);
	});

	it("falls back to OS terminal when herdr fails", async () => {
		const tmp = makeTmp();
		const spawned: Array<{ cmd: string; args: string[] }> = [];
		await launchInTerminal(
			{ cwd: "/work/app", node: "/usr/bin/node", launcher: "/opt/gentle-shell.mjs" },
			{
				tmpRoot: tmp,
				platform: "linux",
				env: { HERDR_SOCKET_PATH: "/tmp/herdr.sock" },
				execFile: async () => {
					throw new Error("herdr failed");
				},
				spawn: ((cmd: string, args: string[]) => {
					spawned.push({ cmd, args });
					const ee = new EventEmitter() as EventEmitter & { unref(): void };
					ee.unref = () => {};
					queueMicrotask(() => ee.emit("spawn"));
					return ee as never;
				}) as never,
			},
		);
		assert.equal(spawned.length, 1);
		assert.equal(spawned[0].cmd, "x-terminal-emulator");
		assert.equal(spawned[0].args[0], "-e");
	});
});
