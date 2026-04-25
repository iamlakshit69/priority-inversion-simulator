/**
 * scheduler.js — Discrete-event simulation engine (fixed)
 */
import { EventQueue } from './eventQueue.js';
import { tryAcquire, release, PROTOCOL } from './protocols.js';

export const TASK_STATE = { READY: 'READY', RUNNING: 'RUNNING', BLOCKED: 'BLOCKED', DONE: 'DONE' };
export const MUTEX_STATE = { FREE: 'FREE', HELD: 'HELD' };

function applyPatches(patches, state) {
    for (const patch of patches) {
        switch (patch.type) {
            case 'MUTEX_LOCK':
                state.mutexes[patch.mutexId].heldBy = patch.heldBy;
                state.mutexes[patch.mutexId].state = MUTEX_STATE.HELD;
                break;
            case 'MUTEX_UNLOCK': {
                const mx = state.mutexes[patch.mutexId];
                mx.heldBy = patch.nextHolder ?? null;
                mx.state = patch.nextHolder ? MUTEX_STATE.HELD : MUTEX_STATE.FREE;
                if (patch.nextHolder) mx.waitQueue = mx.waitQueue.filter(id => id !== patch.nextHolder);
                break;
            }
            case 'MUTEX_ENQUEUE': {
                const mx = state.mutexes[patch.mutexId];
                if (!mx.waitQueue.includes(patch.taskId)) {
                    mx.waitQueue.push(patch.taskId);
                    mx.waitQueue.sort((a, b) => {
                        const pa = state.tasks[a]?.effectivePriority ?? 99;
                        const pb = state.tasks[b]?.effectivePriority ?? 99;
                        return pa - pb;
                    });
                }
                break;
            }
            case 'TASK_PATCH':
                if (state.tasks[patch.taskId]) state.tasks[patch.taskId][patch.field] = patch.value;
                break;
            case 'TASK_PRIORITY_BOOST':
                if (state.tasks[patch.taskId]) {
                    state.tasks[patch.taskId].effectivePriority = patch.effectivePriority;
                    state.tasks[patch.taskId].priorityBoostReason = patch.reason ?? null;
                    state.readyQueue.updatePriority(patch.taskId, patch.effectivePriority);
                }
                break;
            default:
                console.warn('[scheduler] Unknown patch type:', patch.type);
        }
    }
}

/** Ensure task is in the ready queue exactly once. */
function enqueueIfNeeded(task, readyQueue) {
    const already = readyQueue.toSortedArray().some(n => n.id === task.id);
    if (!already) {
        readyQueue.push({
            id: task.id, priority: task.priority,
            effectivePriority: task.effectivePriority, arrivalTime: task.arrivalTime,
        });
    }
}

export class Scheduler {
    constructor({ tasks, mutexes, protocol = PROTOCOL.NONE }) {
        this.protocol = protocol;
        this._mutexEvents = [];

        this.tasks = {};
        for (const t of tasks) {
            this.tasks[t.id] = {
                ...t,
                effectivePriority: t.priority,
                state: TASK_STATE.READY,
                remainingBurst: t.burstTime,
                heldMutexes: [],
                waitingFor: null,
                blockedByCeiling: false,
                priorityBoostReason: null,
                startTime: null,
                finishTime: null,
                waitingTime: 0,
                responseTime: null,
            };
        }

        this.mutexes = {};
        for (const m of mutexes) {
            this.mutexes[m.id] = {
                ...m, heldBy: null, state: MUTEX_STATE.FREE, waitQueue: [], ceiling: m.ceiling ?? 1,
            };
        }

        this.readyQueue = new EventQueue();
        this.currentTick = 0;
        this.running = null;
        this.history = [];
        this.finished = false;
        this.anomalies = [];

        // Admit tasks arriving at tick 0
        this._admitArrivals(0);
    }

    // ── public ────────────────────────────────────────────────────────────────

    tick() {
        if (this.finished) return null;
        const tick = this.currentTick;

        // 1. Admit tasks whose arrivalTime == tick
        this._admitArrivals(tick);

        // 2. Process mutex acquire/release events for this tick
        this._processMutexEvents(tick);

        // 3. Pick the highest-priority READY task
        const chosen = this._pickNext();

        // 4. If a different task was running, put it back as READY
        if (this.running && this.running !== chosen) {
            const prev = this.tasks[this.running];
            if (prev && prev.state === TASK_STATE.RUNNING) {
                prev.state = TASK_STATE.READY;
                enqueueIfNeeded(prev, this.readyQueue);
            }
        }

        this.running = chosen;

        // 5. Execute one burst unit for the running task
        if (this.running) {
            const task = this.tasks[this.running];
            task.state = TASK_STATE.RUNNING;

            if (task.startTime === null) {
                task.startTime = tick;
                task.responseTime = tick - task.arrivalTime;
            }

            task.remainingBurst = Math.max(0, task.remainingBurst - 1);

            if (task.remainingBurst === 0) {
                task.state = TASK_STATE.DONE;
                task.finishTime = tick + 1;
                this.running = null;
            }
        }

        // 6. Accumulate waiting time for tasks that are READY but not running
        for (const t of Object.values(this.tasks)) {
            if (t.state === TASK_STATE.READY && t.id !== this.running) t.waitingTime++;
        }

        // 7. Snapshot
        const snapshot = this._snapshot(tick);
        this.history.push(snapshot);
        this.currentTick++;

        if (Object.values(this.tasks).every(t => t.state === TASK_STATE.DONE)) this.finished = true;
        return snapshot;
    }

    runAll(maxTicks = 500) {
        let guard = 0;
        while (!this.finished && guard++ < maxTicks) this.tick();
        return this.history;
    }

    scheduleMutexAcquire(taskId, mutexId, atTick) {
        this._mutexEvents.push({ type: 'ACQUIRE', taskId, mutexId, atTick });
    }

    scheduleMutexRelease(taskId, mutexId, atTick) {
        this._mutexEvents.push({ type: 'RELEASE', taskId, mutexId, atTick });
    }

    getMetrics() {
        return Object.values(this.tasks).map(t => ({
            id: t.id, priority: t.priority, arrivalTime: t.arrivalTime, burstTime: t.burstTime,
            startTime: t.startTime, finishTime: t.finishTime, waitingTime: t.waitingTime,
            responseTime: t.responseTime,
            turnaroundTime: t.finishTime != null ? t.finishTime - t.arrivalTime : null,
        }));
    }

    // ── internal ──────────────────────────────────────────────────────────────

    _admitArrivals(tick) {
        for (const task of Object.values(this.tasks)) {
            if (task.arrivalTime !== tick) continue;
            if (task.state !== TASK_STATE.READY) continue;
            enqueueIfNeeded(task, this.readyQueue);
        }
    }

    _processMutexEvents(tick) {
        const events = this._mutexEvents.filter(e => e.atTick === tick);
        for (const event of events) {
            const task = this.tasks[event.taskId];
            if (!task || task.state === TASK_STATE.DONE) continue;

            if (event.type === 'ACQUIRE') {
                const result = tryAcquire(this.protocol, event.taskId, event.mutexId,
                    { tasks: this.tasks, mutexes: this.mutexes });
                applyPatches(result.patches, this);

                if (!result.granted) {
                    // Task is now BLOCKED — pull it off the ready queue and stop running it
                    this.readyQueue.remove(event.taskId);
                    if (this.running === event.taskId) this.running = null;
                }

            } else if (event.type === 'RELEASE') {
                const mx = this.mutexes[event.mutexId];
                if (!mx || mx.heldBy !== event.taskId) continue;

                const result = release(this.protocol, event.taskId, event.mutexId,
                    { tasks: this.tasks, mutexes: this.mutexes });
                applyPatches(result.patches, this);

                // Re-admit the new holder into the ready queue
                if (result.nextHolder) {
                    const nh = this.tasks[result.nextHolder];
                    if (nh) {
                        nh.state = TASK_STATE.READY;
                        nh.waitingFor = null;
                        enqueueIfNeeded(nh, this.readyQueue);
                    }
                }
            }
        }
    }

    /** Pull stale entries, return the id of the best candidate (or null). */
    _pickNext() {
        // Drain stale entries
        while (true) {
            const top = this.readyQueue.peek();
            if (!top) break;
            const t = this.tasks[top.id];
            if (!t || t.state === TASK_STATE.DONE || t.state === TASK_STATE.BLOCKED) {
                this.readyQueue.pop();
            } else break;
        }

        const top = this.readyQueue.peek();
        if (!top) return null;

        // If current runner is still higher or equal priority, keep it
        if (this.running) {
            const cur = this.tasks[this.running];
            if (cur && cur.state !== TASK_STATE.DONE && cur.state !== TASK_STATE.BLOCKED) {
                const rp = cur.effectivePriority ?? cur.priority;
                const cp = top.effectivePriority ?? top.priority;
                if (rp <= cp) return this.running; // keep running
            }
        }

        return this.readyQueue.pop().id;
    }

    _snapshot(tick) {
        return {
            tick,
            running: this.running,
            tasks: Object.values(this.tasks).map((t) => ({
                id: t.id, state: t.state, priority: t.priority, effectivePriority: t.effectivePriority,
                remainingBurst: t.remainingBurst, waitingFor: t.waitingFor,
                heldMutexes: [...(t.heldMutexes ?? [])], blockedByCeiling: t.blockedByCeiling,
                priorityBoostReason: t.priorityBoostReason,
            })),
            mutexes: Object.values(this.mutexes).map((m) => ({
                id: m.id, heldBy: m.heldBy, state: m.state, waitQueue: [...m.waitQueue], ceiling: m.ceiling,
            })),
        };
    }
}