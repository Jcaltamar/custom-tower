import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const webDir = join(rootDir, "web", "tower");
const indexHtml = join(webDir, "dist", "index.html");

if (existsSync(indexHtml)) {
	process.exit(0);
}

function hasCommand(cmd) {
	const res = spawnSync(cmd, ["--version"], { stdio: "ignore" });
	return !res.error && res.status === 0;
}

function run(cmd, args) {
	const res = spawnSync(cmd, args, { cwd: webDir, stdio: "inherit" });
	if (res.error) {
		console.error(`custom-tower postinstall: failed to run "${cmd} ${args.join(" ")}": ${res.error.message}`);
		return false;
	}
	if (res.status !== 0) {
		console.error(`custom-tower postinstall: "${cmd} ${args.join(" ")}" exited with code ${res.status ?? "unknown"}.`);
		return false;
	}
	return true;
}

const usePnpm = hasCommand("pnpm");
const pm = usePnpm ? "pnpm" : "npm";
const installArgs = usePnpm ? ["install", "--frozen-lockfile"] : ["install", "--no-audit", "--no-fund"];
const buildArgs = usePnpm ? ["build"] : ["run", "build"];

if (!run(pm, installArgs) || !run(pm, buildArgs)) {
	console.error(`custom-tower postinstall: could not build web/tower automatically. Run "pnpm setup:web" (or "cd web/tower && npm install && npm run build") manually.`);
	process.exit(1);
}
