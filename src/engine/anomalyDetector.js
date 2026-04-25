/**
 * anomalyDetector.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Post-processes the history array produced by Scheduler.runAll() and
 * annotates every moment where priority inversion starts, is active, and ends.
 *
 * DESIGN PRINCIPLES (from project spec):
 *  - Pure function — no mutation, no side effects, no React imports
 *  - Works on the immutable snapshot array produced by scheduler.js
 *  - Priority number convention: LOWER number = HIGHER urgency (priority 1 wins)
 *
 * USAGE:
 *   import { detectAnomalies } from './anomalyDetector.js';
 *   const report = detectAnomalies(scheduler.history);
 *
 * OUTPUT SHAPE:
 *   {
 *     inversions: [
 *       {
 *         startTick:   number,       // tick where HIGH task entered BLOCKED
 *         endTick:     number,       // tick where HIGH task became READY again
 *         blockedTask: string,       // id of the high-priority blocked task
 *         holderTask:  string,       // id of the low-priority mutex holder
 *         interlopers: string[],     // medium tasks that RAN during the inversion
 *         severity:    "LOW"|"MEDIUM"|"HIGH",
 *         resolvedBy:  "PIP_BOOST"|"MUTEX_RELEASE"|"TIMEOUT"
 *       }
 *     ],
 *     totalInversionTicks: number,
 *     worstCase: { task: string, ticks: number } | null
 *   }
 */

// ─── Task states (must match scheduler.js) ───────────────────────────────────
const STATE = {
    READY: 'READY',
    RUNNING: 'RUNNING',
    BLOCKED: 'BLOCKED',
    DONE: 'DONE',
};

// ─── Severity thresholds (in ticks) ──────────────────────────────────────────
const SEVERITY_THRESHOLD = {
    HIGH: 10,   // inversion lasted 10+ ticks
    MEDIUM: 4,   // inversion lasted 4–9 ticks
    // below 4 ticks → LOW
};

/**
 * Determines how the inversion was resolved by inspecting the snapshot
 * at endTick.
 *
 * @param {object[]} history   - full snapshot array
 * @param {number}   endTick   - tick index where blocked task became READY
 * @param {string}   blockedId - id of the previously-blocked task
 * @param {string}   holderId  - id of the mutex holder at inversion start
 * @returns {"PIP_BOOST"|"MUTEX_RELEASE"|"TIMEOUT"}
 */
function resolveReason(history, endTick, blockedId, holderId) {
    // TIMEOUT — we never found a real end tick (ran to cap)
    if (endTick === null) return 'TIMEOUT';

    const snap = history[endTick];
    if (!snap) return 'MUTEX_RELEASE';

    // If the previously blocked task's effectivePriority was boosted to match
    // the high-priority task (i.e. PIP was active), mark as PIP_BOOST.
    // We detect this by checking whether the holder carried a boost at endTick-1.
    if (endTick > 0) {
        const prevSnap = history[endTick - 1];
        if (prevSnap) {
            const prevHolder = prevSnap.tasks.find((t) => t.id === holderId);
            if (
                prevHolder &&
                prevHolder.priorityBoostReason &&
                prevHolder.effectivePriority < prevHolder.priority
            ) {
                return 'PIP_BOOST';
            }
        }
    }

    return 'MUTEX_RELEASE';
}

/**
 * Computes severity based on inversion duration and priority gap.
 *
 * @param {number} duration     - number of ticks the inversion lasted
 * @param {number} highPriority - effectivePriority of the blocked (high) task
 * @param {number} lowPriority  - effectivePriority of the holder (low) task
 * @returns {"LOW"|"MEDIUM"|"HIGH"}
 */
function computeSeverity(duration, highPriority, lowPriority) {
    const priorityGap = lowPriority - highPriority; // larger gap = worse

    if (duration >= SEVERITY_THRESHOLD.HIGH || priorityGap >= 3) return 'HIGH';
    if (duration >= SEVERITY_THRESHOLD.MEDIUM || priorityGap >= 2) return 'MEDIUM';
    return 'LOW';
}

/**
 * Main export — detects all priority inversion windows in a simulation history.
 *
 * @param {object[]} history - array of tick snapshots from Scheduler.history
 * @returns {object} anomaly report (see OUTPUT SHAPE above)
 */
export function detectAnomalies(history) {
    if (!history || history.length === 0) {
        return { inversions: [], totalInversionTicks: 0, worstCase: null };
    }

    const inversions = [];

    // Track open (in-progress) inversions keyed by blockedTask id
    // openInversions[taskId] = { startTick, holderTask, interlopers: Set }
    const openInversions = {};

    for (let i = 0; i < history.length; i++) {
        const snap = history[i];
        const tick = snap.tick ?? i;

        // Index tasks by id for quick lookup
        const taskMap = {};
        for (const t of snap.tasks) taskMap[t.id] = t;

        // ── 1. Detect NEW inversions opening this tick ────────────────────────
        for (const task of snap.tasks) {
            if (task.state !== STATE.BLOCKED) continue;
            if (openInversions[task.id]) continue;       // already tracking
            if (!task.waitingFor) continue;              // not waiting on a mutex

            const mutex = snap.mutexes?.find((m) => m.id === task.waitingFor);
            if (!mutex || !mutex.heldBy) continue;

            const holder = taskMap[mutex.heldBy];
            if (!holder) continue;

            // Inversion condition: blocked task has HIGHER urgency (lower number)
            // than the current mutex holder.
            if (task.effectivePriority < holder.effectivePriority) {
                openInversions[task.id] = {
                    startTick: tick,
                    holderTask: holder.id,
                    holderOriginalPriority: holder.effectivePriority,
                    interlopers: new Set(),
                };
            }
        }

        // ── 2. Track interlopers and detect closed inversions ─────────────────
        for (const [blockedId, inv] of Object.entries(openInversions)) {
            const blockedTask = taskMap[blockedId];

            // Collect medium tasks running during the inversion window
            if (snap.running && snap.running !== blockedId && snap.running !== inv.holderTask) {
                inv.interlopers.add(snap.running);
            }

            // Inversion ends when the blocked task is no longer BLOCKED
            const isStillBlocked =
                blockedTask &&
                blockedTask.state === STATE.BLOCKED &&
                blockedTask.waitingFor;

            if (!isStillBlocked) {
                // Close this inversion
                const endTick = tick;
                const duration = endTick - inv.startTick;

                const holderAtStart = history[inv.startTick]?.tasks?.find(
                    (t) => t.id === inv.holderTask
                );
                const blockedAtStart = history[inv.startTick]?.tasks?.find(
                    (t) => t.id === blockedId
                );

                const highPriority = blockedAtStart?.effectivePriority ?? 1;
                const lowPriority = holderAtStart?.effectivePriority ?? 3;

                inversions.push({
                    startTick: inv.startTick,
                    endTick,
                    blockedTask: blockedId,
                    holderTask: inv.holderTask,
                    interlopers: [...inv.interlopers],
                    severity: computeSeverity(duration, highPriority, lowPriority),
                    resolvedBy: resolveReason(history, endTick, blockedId, inv.holderTask),
                });

                delete openInversions[blockedId];
            }
        }
    }

    // ── 3. Close any inversions still open at end of history (TIMEOUT) ───────
    for (const [blockedId, inv] of Object.entries(openInversions)) {
        const endTick = history[history.length - 1]?.tick ?? history.length - 1;
        const duration = endTick - inv.startTick;

        const holderAtStart = history[inv.startTick]?.tasks?.find(
            (t) => t.id === inv.holderTask
        );
        const blockedAtStart = history[inv.startTick]?.tasks?.find(
            (t) => t.id === blockedId
        );

        const highPriority = blockedAtStart?.effectivePriority ?? 1;
        const lowPriority = holderAtStart?.effectivePriority ?? 3;

        inversions.push({
            startTick: inv.startTick,
            endTick: null,       // never resolved
            blockedTask: blockedId,
            holderTask: inv.holderTask,
            interlopers: [...inv.interlopers],
            severity: computeSeverity(duration, highPriority, lowPriority),
            resolvedBy: 'TIMEOUT',
        });
    }

    // ── 4. Aggregate stats ────────────────────────────────────────────────────
    let totalInversionTicks = 0;
    const ticksPerTask = {};

    for (const inv of inversions) {
        const duration =
            inv.endTick !== null ? inv.endTick - inv.startTick : 0;
        totalInversionTicks += duration;
        ticksPerTask[inv.blockedTask] =
            (ticksPerTask[inv.blockedTask] ?? 0) + duration;
    }

    let worstCase = null;
    for (const [task, ticks] of Object.entries(ticksPerTask)) {
        if (!worstCase || ticks > worstCase.ticks) {
            worstCase = { task, ticks };
        }
    }

    return { inversions, totalInversionTicks, worstCase };
}

/**
 * Convenience helper — returns only the ticks where an inversion was ACTIVE.
 * Useful for the GanttChart to paint inversion windows in red.
 *
 * @param {object} report - output of detectAnomalies()
 * @returns {Set<number>} set of tick numbers that are inside an inversion window
 */
export function getInversionTicks(report) {
    const ticks = new Set();
    for (const inv of report.inversions) {
        if (inv.endTick === null) continue;
        for (let t = inv.startTick; t < inv.endTick; t++) {
            ticks.add(t);
        }
    }
    return ticks;
}

/**
 * Convenience helper — returns a human-readable summary string for a single
 * inversion. Used in tooltips and the analytics panel.
 *
 * @param {object} inv - a single inversion object from report.inversions
 * @returns {string}
 */
export function describeInversion(inv) {
    const duration =
        inv.endTick !== null ? inv.endTick - inv.startTick : '∞';
    const interlopers =
        inv.interlopers.length > 0
            ? `Interloper(s): ${inv.interlopers.join(', ')}.`
            : 'No interlopers.';
    const resolved =
        inv.resolvedBy === 'TIMEOUT'
            ? 'Never resolved (timeout).'
            : `Resolved via ${inv.resolvedBy} at tick ${inv.endTick}.`;

    return (
        `[${inv.severity}] Task ${inv.blockedTask} blocked by ${inv.holderTask} ` +
        `from tick ${inv.startTick} for ${duration} tick(s). ` +
        `${interlopers} ${resolved}`
    );
}