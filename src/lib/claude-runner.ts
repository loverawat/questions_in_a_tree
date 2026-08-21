import { spawn, type ChildProcessByStdio } from "child_process";
import { EventEmitter } from "events";
import fs from "fs";
import path from "path";
import type { Readable } from "stream";
import {
  appendAnswerChunk,
  finalizeNode,
  getAncestors,
  getNode,
  markGenerating,
} from "./db";
import { buildPrompt, SYSTEM_PROMPT } from "./prompt";
import type { StreamEvent } from "@/types";

// Dedicated, CLAUDE.md-free working directory for spawned CLI processes so
// nothing from this repo (or any other project) leaks into answer context.
const RUNTIME_CWD = path.join(process.cwd(), ".claude-runtime");
if (!fs.existsSync(RUNTIME_CWD)) fs.mkdirSync(RUNTIME_CWD, { recursive: true });

interface Job {
  proc: ChildProcessByStdio<null, Readable, Readable>;
  active: boolean; // false once stopped/superseded/finalized — ignore further output
  resultReceived: boolean;
  stderr: string;
}

const jobs = new Map<string, Job>();
const emitter = new EventEmitter();
emitter.setMaxListeners(0);

export function subscribe(nodeId: string, cb: (e: StreamEvent) => void) {
  emitter.on(nodeId, cb);
  return () => {
    emitter.off(nodeId, cb);
  };
}

function emit(nodeId: string, event: StreamEvent) {
  emitter.emit(nodeId, event);
}

function emitStatus(nodeId: string) {
  const node = getNode(nodeId);
  if (node) emit(nodeId, { type: "status", node });
}

export function isGenerating(nodeId: string): boolean {
  const job = jobs.get(nodeId);
  return Boolean(job && job.active);
}

export function startGeneration(nodeId: string) {
  // Supersede anything already running for this node (used by edit/regenerate).
  const existing = jobs.get(nodeId);
  if (existing) {
    existing.active = false;
    try {
      existing.proc.kill("SIGTERM");
    } catch {
      // process may already have exited
    }
    jobs.delete(nodeId);
  }

  const node = getNode(nodeId);
  if (!node) return;
  const ancestors = getAncestors(nodeId);
  const prompt = buildPrompt(node, ancestors);

  markGenerating(nodeId);
  emitStatus(nodeId);

  const args = [
    "-p",
    prompt,
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--no-session-persistence",
    "--tools",
    "",
    "--append-system-prompt",
    SYSTEM_PROMPT,
  ];

  let proc: ChildProcessByStdio<null, Readable, Readable>;
  try {
    proc = spawn("claude", args, {
      cwd: RUNTIME_CWD,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    finalizeNode(nodeId, "error", {
      errorMessage: `Failed to start the claude CLI: ${(err as Error).message}`,
    });
    emitStatus(nodeId);
    return;
  }

  const job: Job = { proc, active: true, resultReceived: false, stderr: "" };
  jobs.set(nodeId, job);

  let lineBuffer = "";

  proc.stdout.on("data", (chunk: Buffer) => {
    if (!job.active) return;
    lineBuffer += chunk.toString("utf8");
    const lines = lineBuffer.split("\n");
    lineBuffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim()) handleLine(nodeId, job, line);
    }
  });

  proc.stderr.on("data", (chunk: Buffer) => {
    job.stderr += chunk.toString("utf8");
  });

  proc.on("error", (err) => {
    if (!job.active) return;
    job.active = false;
    finalizeNode(nodeId, "error", {
      errorMessage: `Failed to run the claude CLI: ${err.message}`,
    });
    emitStatus(nodeId);
    jobs.delete(nodeId);
  });

  proc.on("close", (code) => {
    if (jobs.get(nodeId) === job) jobs.delete(nodeId);
    if (!job.active) return; // already finalized (result / stop / superseded)
    job.active = false;
    const tail = job.stderr.trim().slice(-2000);
    finalizeNode(nodeId, "error", {
      errorMessage: tail || `The claude CLI exited unexpectedly (code ${code}).`,
    });
    emitStatus(nodeId);
  });
}

function handleLine(nodeId: string, job: Job, line: string) {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(line);
  } catch {
    return;
  }

  if (
    obj.type === "stream_event" &&
    isRecord(obj.event) &&
    obj.event.type === "content_block_delta" &&
    isRecord(obj.event.delta) &&
    obj.event.delta.type === "text_delta" &&
    typeof obj.event.delta.text === "string"
  ) {
    const text = obj.event.delta.text;
    if (!text) return;
    appendAnswerChunk(nodeId, text);
    emit(nodeId, { type: "delta", text });
    return;
  }

  if (obj.type === "result") {
    job.resultReceived = true;
    job.active = false;
    const isError = Boolean(obj.is_error);
    const finalText = typeof obj.result === "string" ? obj.result : undefined;
    if (isError) {
      finalizeNode(nodeId, "error", {
        errorMessage: finalText || "The claude CLI reported an error.",
      });
    } else {
      finalizeNode(nodeId, "done", { answer: finalText });
    }
    emitStatus(nodeId);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function stopGeneration(nodeId: string) {
  const job = jobs.get(nodeId);
  if (job) {
    job.active = false;
    try {
      job.proc.kill("SIGTERM");
    } catch {
      // already exited
    }
    jobs.delete(nodeId);
  }
  const node = getNode(nodeId);
  if (node && (node.status === "generating" || node.status === "pending")) {
    finalizeNode(nodeId, "stopped");
    emitStatus(nodeId);
  }
}
