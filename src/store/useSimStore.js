/**
 * useSimStore.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Zustand global store — the single source of truth for the entire simulator.
 * Bridges the pure-JS engine (Scheduler, anomalyDetector) with React components.
 *
 * DESIGN PRINCIPLES (from project spec):
 *  - Components ONLY read from this store — they never instantiate Scheduler directly
 *  - Engine files remain pure JS with zero React dependencies
 *  - Full undo/redo via a simple snapshot stack (no immer needed)
 *
 * USAGE:
 *   import { useSimStore } from '../store/useSimStore';
 *   const { scenario, runSimulation, play, pause } = useSimStore();
 *
 * STORE SHAPE:
 *   scenario        — current task/mutex/protocol config (what the user built)
 *   history         — immutable tick snapshots from scheduler.runAll()
 *   anomalies       — output from detectAnomalies()
 *   playhead        — index into history currently being viewed
 *   isPlaying       — whether auto-playback is active
 *   speed           — playback multiplier: 1 | 2 | 4
 *   hasRun          — true once runSimulation() has been called at least once
 *   error           — string | null — last simulation error
 *   undoStack       — previous scenario snapshots (for undo)
 *   redoStack       — forward scenario snapshots (for redo)
 */

import { create } from 'zustand';
import { Scheduler } from '../engine/scheduler.js';
import { PROTOCOL } from '../engine/protocols.js';
import { detectAnomalies } from '../engine/anomalyDetector.js';

// ─── Default scenario (Mars Pathfinder — matches engine verified test) ────────
const DEFAULT_SCENARIO = {
    tasks: [
        { id: 'L', priority: 3, arrivalTime: 0, burstTime: 8 },
        { id: 'M', priority: 2, arrivalTime: 2, burstTime: 3 },
        { id: 'H', priority: 1, arrivalTime: 3, burstTime: 4 },
    ],
    mutexes: [
        { id: 'MX1', ceiling: 1 },
    ],
    // Pre-scheduled mutex events: [{ taskId, mutexId, atTick, type: 'acquire'|'release' }]
    scheduledEvents: [
        { taskId: 'L', mutexId: 'MX1', atTick: 1, type: 'acquire' },
        { taskId: 'L', mutexId: 'MX1', atTick: 6, type: 'release' },
        { taskId: 'H', mutexId: 'MX1', atTick: 3, type: 'acquire' },
    ],
    protocol: PROTOCOL.PIP,
    name: 'Mars Pathfinder 1997',
};

// ─── Max ticks guard (prevents infinite loops on NONE protocol) ───────────────
const MAX_TICKS = 500;

// ─── Pure helper: deep-clone a scenario object ───────────────────────────────
function cloneScenario(s) {
    return JSON.parse(JSON.stringify(s));
}

// ─── Run the full simulation and return { history, anomalies, error } ─────────
function runEngine(scenario) {
    try {
        const s = new Scheduler({
            tasks: scenario.tasks,
            mutexes: scenario.mutexes,
            protocol: scenario.protocol,
        });

        for (const ev of scenario.scheduledEvents ?? []) {
            if (ev.type === 'acquire') {
                s.scheduleMutexAcquire(ev.taskId, ev.mutexId, ev.atTick);
            } else if (ev.type === 'release') {
                s.scheduleMutexRelease(ev.taskId, ev.mutexId, ev.atTick);
            }
        }

        s.runAll(MAX_TICKS);

        const anomalies = detectAnomalies(s.history);
        return { history: s.history, anomalies, metrics: s.getMetrics(), error: null };
    } catch (err) {
        return { history: [], anomalies: { inversions: [], totalInversionTicks: 0, worstCase: null }, metrics: [], error: err.message };
    }
}

// ─── Store ────────────────────────────────────────────────────────────────────
export const useSimStore = create((set, get) => ({

    // ── State ──────────────────────────────────────────────────────────────────
    scenario: cloneScenario(DEFAULT_SCENARIO),
    history: [],
    anomalies: { inversions: [], totalInversionTicks: 0, worstCase: null },
    metrics: [],       // array of { id, waitingTime, turnaroundTime, ... }
    playhead: 0,
    isPlaying: false,
    speed: 1,
    hasRun: false,
    error: null,
    undoStack: [],
    redoStack: [],

    // ── Scenario mutations ─────────────────────────────────────────────────────

    /** Replace the entire scenario (e.g. loading a preset). Pushes undo. */
    loadScenario(scenario) {
        get()._pushUndo();
        set({ scenario: cloneScenario(scenario), hasRun: false, history: [], playhead: 0, error: null });
    },

    /** Switch protocol without rebuilding the whole scenario. */
    setProtocol(protocol) {
        get()._pushUndo();
        set((s) => ({
            scenario: { ...s.scenario, protocol },
            hasRun: false,
            history: [],
            playhead: 0,
            error: null,
        }));
    },

    /** Add a new task. Generates a unique id if none provided. */
    addTask(task) {
        get()._pushUndo();
        const id = task.id || `T${Date.now()}`;
        set((s) => ({
            scenario: {
                ...s.scenario,
                tasks: [...s.scenario.tasks, { ...task, id }],
            },
            hasRun: false,
        }));
    },

    /** Replace a task by id. */
    updateTask(id, patch) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                tasks: s.scenario.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
            },
            hasRun: false,
        }));
    },

    /** Remove a task and all its scheduled events. */
    removeTask(id) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                tasks: s.scenario.tasks.filter((t) => t.id !== id),
                scheduledEvents: (s.scenario.scheduledEvents ?? []).filter((e) => e.taskId !== id),
            },
            hasRun: false,
        }));
    },

    /** Add a new mutex. */
    addMutex(mutex) {
        get()._pushUndo();
        const id = mutex.id || `MX${Date.now()}`;
        set((s) => ({
            scenario: {
                ...s.scenario,
                mutexes: [...s.scenario.mutexes, { ...mutex, id }],
            },
            hasRun: false,
        }));
    },

    /** Replace a mutex by id. */
    updateMutex(id, patch) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                mutexes: s.scenario.mutexes.map((m) => (m.id === id ? { ...m, ...patch } : m)),
            },
            hasRun: false,
        }));
    },

    /** Remove a mutex and all its scheduled events. */
    removeMutex(id) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                mutexes: s.scenario.mutexes.filter((m) => m.id !== id),
                scheduledEvents: (s.scenario.scheduledEvents ?? []).filter((e) => e.mutexId !== id),
            },
            hasRun: false,
        }));
    },

    /** Add a scheduled acquire/release event. */
    addScheduledEvent(event) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                scheduledEvents: [...(s.scenario.scheduledEvents ?? []), event],
            },
            hasRun: false,
        }));
    },

    /** Remove a scheduled event by index. */
    removeScheduledEvent(index) {
        get()._pushUndo();
        set((s) => ({
            scenario: {
                ...s.scenario,
                scheduledEvents: (s.scenario.scheduledEvents ?? []).filter((_, i) => i !== index),
            },
            hasRun: false,
        }));
    },

    // ── Simulation control ─────────────────────────────────────────────────────

    /**
     * Run the full simulation synchronously.
     * Populates history, anomalies, and metrics.
     */
    runSimulation() {
        const { scenario } = get();
        const result = runEngine(scenario);
        set({
            history: result.history,
            anomalies: result.anomalies,
            metrics: result.metrics,
            error: result.error,
            playhead: 0,
            isPlaying: false,
            hasRun: true,
        });
    },

    /** Advance playhead by one tick. Stops at end. */
    stepForward() {
        set((s) => ({
            playhead: Math.min(s.playhead + 1, Math.max(0, s.history.length - 1)),
            isPlaying: false,
        }));
    },

    /** Retreat playhead by one tick. Stops at 0. */
    stepBack() {
        set((s) => ({
            playhead: Math.max(s.playhead - 1, 0),
            isPlaying: false,
        }));
    },

    /** Jump to a specific tick index. */
    seekTo(tick) {
        set((s) => ({
            playhead: Math.max(0, Math.min(tick, s.history.length - 1)),
        }));
    },

    /** Start auto-playback (driven by useSimulation hook via rAF). */
    play() {
        const { history, hasRun } = get();
        if (!hasRun || history.length === 0) return;
        set({ isPlaying: true });
    },

    /** Pause auto-playback. */
    pause() {
        set({ isPlaying: false });
    },

    /** Called each frame by useSimulation hook to advance the playhead. */
    _tickPlayhead() {
        set((s) => {
            if (!s.isPlaying) return {};
            const next = s.playhead + 1;
            if (next >= s.history.length) {
                return { playhead: s.history.length - 1, isPlaying: false };
            }
            return { playhead: next };
        });
    },

    /** Set playback speed multiplier. */
    setSpeed(speed) {
        set({ speed });
    },

    /**
     * Reset playhead to 0 and stop playback.
     * Does NOT clear history — call runSimulation() to re-run.
     */
    reset() {
        set({ playhead: 0, isPlaying: false });
    },

    // ── Undo / Redo ────────────────────────────────────────────────────────────

    /** Internal: push current scenario onto undo stack before a mutation. */
    _pushUndo() {
        const { scenario, undoStack } = get();
        set({
            undoStack: [...undoStack.slice(-49), cloneScenario(scenario)], // cap at 50
            redoStack: [],
        });
    },

    undo() {
        const { undoStack, scenario, redoStack } = get();
        if (undoStack.length === 0) return;
        const prev = undoStack[undoStack.length - 1];
        set({
            scenario: prev,
            undoStack: undoStack.slice(0, -1),
            redoStack: [...redoStack, cloneScenario(scenario)],
            hasRun: false,
            history: [],
            playhead: 0,
        });
    },

    redo() {
        const { redoStack, scenario, undoStack } = get();
        if (redoStack.length === 0) return;
        const next = redoStack[redoStack.length - 1];
        set({
            scenario: next,
            redoStack: redoStack.slice(0, -1),
            undoStack: [...undoStack, cloneScenario(scenario)],
            hasRun: false,
            history: [],
            playhead: 0,
        });
    },

    canUndo: () => get().undoStack.length > 0,
    canRedo: () => get().redoStack.length > 0,

    // ── Computed helpers (called by components) ────────────────────────────────

    /** Returns the snapshot at the current playhead. */
    currentSnapshot() {
        const { history, playhead } = get();
        return history[playhead] ?? null;
    },

    /** Returns metrics for a specific task id. */
    taskMetrics(taskId) {
        return get().metrics.find((m) => m.id === taskId) ?? null;
    },

    /** Returns true if the current playhead tick is inside an inversion window. */
    isInversionActive() {
        const { anomalies, playhead } = get();
        return anomalies.inversions.some(
            (inv) =>
                playhead >= inv.startTick &&
                (inv.endTick === null || playhead < inv.endTick)
        );
    },
}));