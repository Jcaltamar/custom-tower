// Self-contained todo replay helper for Gentle Tower.
// Zero external dependencies.

export const TODO_PROGRESS_EVENT = "gentle-pi:todo:progress";

export type TodoStatus = "pending" | "in_progress" | "blocked" | "done" | "dropped";

export interface TodoTask {
	id: number;
	title: string;
	status: TodoStatus;
	note?: string;
}

export interface TodoState {
	tasks: TodoTask[];
	nextId: number;
	updatedTurn: number | null;
}

const VALID_STATUSES = new Set<TodoStatus>(["pending", "in_progress", "blocked", "done", "dropped"]);
const STATUS_ALIASES: Record<string, TodoStatus> = {
	completed: "done",
	complete: "done",
	doing: "in_progress",
	todo: "pending",
	cancelled: "dropped",
	canceled: "dropped",
	abandoned: "dropped",
};

const ANSI_RE = /\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

function cleanText(value: unknown): string {
	if (typeof value !== "string") return "";
	return value.replace(ANSI_RE, "").replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim();
}

function parseStatus(value: unknown): TodoStatus | undefined {
	if (value === undefined || value === null || value === "") return "pending";
	if (typeof value !== "string") return undefined;
	const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
	if (VALID_STATUSES.has(normalized as TodoStatus)) return normalized as TodoStatus;
	return STATUS_ALIASES[normalized];
}

interface ReplayEntry {
	type?: string;
	message?: {
		role?: string;
		toolName?: string;
		isError?: boolean;
		details?: unknown;
	};
}

interface RpivTask {
	id?: number;
	subject?: string;
	status?: string;
	activeForm?: string;
}

function fromRpiv(details: { tasks?: RpivTask[]; nextId?: number }): TodoState {
	const tasks: TodoTask[] = [];
	for (const raw of details.tasks ?? []) {
		if (!raw || raw.status === "deleted" || typeof raw.id !== "number") continue;
		const title = cleanText(raw.subject);
		if (!title) continue;
		const status = parseStatus(raw.status);
		if (!status) continue;
		const note = status === "in_progress" ? cleanText(raw.activeForm) : "";
		tasks.push({ id: raw.id, title, status, ...(note ? { note } : {}) });
	}
	const nextId = typeof details.nextId === "number"
		? details.nextId
		: tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
	return { tasks, nextId, updatedTurn: null };
}

export function replayTodo(entries: readonly unknown[]): TodoState {
	let state: TodoState = { tasks: [], nextId: 1, updatedTurn: null };
	for (const entry of entries as ReplayEntry[]) {
		const message = entry?.message;
		if (entry?.type !== "message" || message?.role !== "toolResult" || message.toolName !== "todo" || message.isError === true) {
			continue;
		}
		const details = message.details as Record<string, unknown> | undefined;
		if (!details || typeof details !== "object") continue;
		const ours = details.gentleTodo as Partial<TodoState> | undefined;
		if (ours && Array.isArray(ours.tasks)) {
			state = {
				tasks: ours.tasks,
				nextId: typeof ours.nextId === "number" ? ours.nextId : state.nextId,
				updatedTurn: ours.updatedTurn ?? null,
			};
		} else if (Array.isArray(details.tasks)) {
			state = fromRpiv(details as { tasks?: RpivTask[]; nextId?: number });
		}
	}
	return state;
}
