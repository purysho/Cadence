import type { TimerSnapshot } from "./types";

/** Pure timer state transitions. Elapsed time is supplied by a monotonic clock. */
export function createTimer(mode: "up" | "down", durationMs: number | undefined, at: string): TimerSnapshot {
  const duration = mode === "down" ? Math.round(durationMs ?? 0) : undefined;
  return {
    mode,
    ...(duration !== undefined ? { durationMs: Math.max(0, duration) } : {}),
    elapsedMs: 0,
    status: "idle",
    checkpointAt: at,
  };
}

function clamp(timer: TimerSnapshot): number {
  if (timer.mode === "up") return Math.max(0, Math.round(timer.elapsedMs));
  return Math.max(0, Math.min(timer.durationMs ?? 0, Math.round(timer.elapsedMs)));
}

export function startTimer(timer: TimerSnapshot, at: string): TimerSnapshot {
  if (timer.status === "running") return timer;
  if (timer.status === "ended") return timer;
  return { ...timer, status: "running", checkpointAt: at };
}

export function pauseTimer(timer: TimerSnapshot, elapsedMs: number, at: string): TimerSnapshot {
  if (timer.status !== "running") return timer;
  return { ...timer, elapsedMs: clamp({ ...timer, elapsedMs }), status: "paused", checkpointAt: at };
}

export function checkpointTimer(timer: TimerSnapshot, elapsedMs: number, at: string): TimerSnapshot {
  const nextElapsed = clamp({ ...timer, elapsedMs });
  const ended = timer.mode === "down" && (timer.durationMs ?? 0) > 0 && nextElapsed >= (timer.durationMs ?? 0);
  return { ...timer, elapsedMs: nextElapsed, status: ended ? "ended" : timer.status, checkpointAt: at };
}

export function resetTimer(timer: TimerSnapshot, at: string): TimerSnapshot {
  return { ...timer, elapsedMs: 0, status: "idle", checkpointAt: at };
}

export function interruptTimer(timer: TimerSnapshot, at: string): TimerSnapshot {
  if (timer.status !== "running") return timer;
  return { ...timer, status: "interrupted", checkpointAt: at };
}

export function resumeInterrupted(timer: TimerSnapshot, at: string): TimerSnapshot {
  if (timer.status !== "interrupted") return timer;
  return { ...timer, status: "running", checkpointAt: at };
}

/** Returns the elapsed time including the current running segment, bounded for countdown. */
export function liveElapsed(timer: TimerSnapshot, monotonicNowMs: number, syncedAfterMs = 0): number {
  const base = timer.elapsedMs + (timer.status === "running" ? Math.max(0, monotonicNowMs - syncedAfterMs) : 0);
  return Math.max(0, Math.min(timer.mode === "down" ? (timer.durationMs ?? 0) : Number.MAX_SAFE_INTEGER, Math.round(base)));
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
