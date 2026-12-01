// Self-contained session statistics collector for Gentle Tower.
// Zero external dependencies.

export interface ModelStats {
	model: string;
	turns: number;
	tokens: number;
	cost: number;
}

export interface SessionStats {
	cost: number;
	input: number;
	output: number;
	models: ModelStats[];
}

type StatsEntry = {
	type?: string;
	message?: {
		role?: string;
		model?: unknown;
		usage?: {
			input?: number;
			output?: number;
			cacheRead?: number;
			cacheWrite?: number;
			cost?: { total?: number };
		};
	};
};

const ANSI_RE = /\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

function cleanModelName(raw: unknown): string {
	if (typeof raw !== "string") return "unknown";
	const cleaned = raw.replace(ANSI_RE, "").replace(/[\x00-\x1f\x7f]/g, "").trim();
	const slash = cleaned.lastIndexOf("/");
	return (slash >= 0 ? cleaned.slice(slash + 1) : cleaned) || "unknown";
}

export function collectSessionStats(entries: readonly unknown[]): SessionStats {
	let cost = 0;
	let input = 0;
	let output = 0;
	const models = new Map<string, ModelStats>();

	for (const raw of entries) {
		const entry = raw as StatsEntry;
		if (entry?.type !== "message") continue;
		const message = entry.message;
		if (message?.role !== "assistant") continue;

		const usage = message.usage ?? {};
		const msgInput = count(usage.input);
		const msgOutput = count(usage.output);
		const cacheRead = count(usage.cacheRead);
		const cacheWrite = count(usage.cacheWrite);
		const msgCost = count(usage.cost?.total);

		input += msgInput;
		output += msgOutput;
		cost += msgCost;

		const name = cleanModelName(message.model);
		const model = models.get(name) ?? { model: name, turns: 0, tokens: 0, cost: 0 };
		model.turns++;
		model.tokens += msgInput + msgOutput + cacheRead + cacheWrite;
		model.cost += msgCost;
		models.set(name, model);
	}

	return {
		cost,
		input,
		output,
		models: [...models.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens),
	};
}
