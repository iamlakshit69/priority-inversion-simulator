/**
 * scenarios.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Named preset scenarios. Each can be loaded directly into the store via:
 *   useSimStore.getState().loadScenario(SCENARIOS.MARS_PATHFINDER)
 *
 * Every scenario includes:
 *   name             — display label
 *   description      — shown in the preset picker UI
 *   tasks            — array of task config objects
 *   mutexes          — array of mutex config objects
 *   scheduledEvents  — array of { taskId, mutexId, atTick, type }
 *   protocol         — default protocol to demo this scenario best
 *
 * PRIORITY CONVENTION: lower number = higher urgency (1 = most urgent)
 */

import { PROTOCOL } from '../engine/protocols.js';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Mars Pathfinder 1997
//    The canonical real-world priority inversion bug.
//    H starves completely under NONE. PIP / PCP resolve it in ~18–19 ticks.
// ─────────────────────────────────────────────────────────────────────────────
export const MARS_PATHFINDER = {
    name: 'Mars Pathfinder 1997',
    description:
        'The real-world bug that reset the Mars rover. H (high-priority data bus ' +
        'task) is blocked by L (low-priority meteorological task) holding a shared ' +
        'mutex. M (medium-priority comms task) then preempts L — H never runs. ' +
        'Switch to PIP or PCP to see the fix.',
    tasks: [
        { id: 'L', priority: 3, arrivalTime: 0, burstTime: 8 },
        { id: 'M', priority: 2, arrivalTime: 2, burstTime: 3 },
        { id: 'H', priority: 1, arrivalTime: 3, burstTime: 4 },
    ],
    mutexes: [
        { id: 'MX1', ceiling: 1 },
    ],
    scheduledEvents: [
        { taskId: 'L', mutexId: 'MX1', atTick: 1, type: 'acquire' },
        { taskId: 'L', mutexId: 'MX1', atTick: 6, type: 'release' },
        { taskId: 'H', mutexId: 'MX1', atTick: 3, type: 'acquire' },
    ],
    protocol: PROTOCOL.NONE,  // default to NONE so the bug is visible first
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Simple 3-Task Inversion
//    Clean minimal demo: 3 tasks, 1 mutex, textbook inversion.
//    Good for explaining the concept step-by-step in a viva.
// ─────────────────────────────────────────────────────────────────────────────
export const SIMPLE_INVERSION = {
    name: 'Simple 3-Task Inversion',
    description:
        'Textbook priority inversion. L acquires the mutex early, H arrives and ' +
        'blocks, then M preempts L. Under NONE protocol, H waits behind M. ' +
        'Use this scenario to explain the concept before showing the fix.',
    tasks: [
        { id: 'L', priority: 3, arrivalTime: 0, burstTime: 6 },
        { id: 'M', priority: 2, arrivalTime: 3, burstTime: 4 },
        { id: 'H', priority: 1, arrivalTime: 4, burstTime: 3 },
    ],
    mutexes: [
        { id: 'MX1', ceiling: 1 },
    ],
    scheduledEvents: [
        { taskId: 'L', mutexId: 'MX1', atTick: 1, type: 'acquire' },
        { taskId: 'L', mutexId: 'MX1', atTick: 5, type: 'release' },
        { taskId: 'H', mutexId: 'MX1', atTick: 4, type: 'acquire' },
    ],
    protocol: PROTOCOL.NONE,
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. Transitive Inversion (4 tasks, 2 mutexes)
//    Demonstrates that PIP must propagate boosts up a chain:
//    H blocks on MX2 (held by M2), M2 blocks on MX1 (held by L).
//    Under PIP: L gets boosted to H's priority transitively.
//    This is the "chained inversion" case — PCP prevents it entirely.
// ─────────────────────────────────────────────────────────────────────────────
export const TRANSITIVE_INVERSION = {
    name: 'Transitive Inversion (Chain)',
    description:
        '4 tasks, 2 mutexes. H blocks on MX2 held by M2. M2 blocks on MX1 held ' +
        'by L. PIP must propagate the boost transitively up the chain: M2 inherits ' +
        "H's priority, then L inherits it from M2. PCP prevents the chain entirely " +
        'by raising the system ceiling.',
    tasks: [
        { id: 'L', priority: 4, arrivalTime: 0, burstTime: 10 },
        { id: 'M1', priority: 3, arrivalTime: 2, burstTime: 4 },
        { id: 'M2', priority: 2, arrivalTime: 3, burstTime: 5 },
        { id: 'H', priority: 1, arrivalTime: 5, burstTime: 3 },
    ],
    mutexes: [
        { id: 'MX1', ceiling: 2 }, // L and M2 use MX1 → ceiling = min(4,2) = 2
        { id: 'MX2', ceiling: 1 }, // M2 and H use MX2 → ceiling = min(2,1) = 1
    ],
    scheduledEvents: [
        // L acquires MX1, then M2 acquires MX2 while also waiting for MX1
        { taskId: 'L', mutexId: 'MX1', atTick: 1, type: 'acquire' },
        { taskId: 'M2', mutexId: 'MX2', atTick: 3, type: 'acquire' },
        { taskId: 'M2', mutexId: 'MX1', atTick: 4, type: 'acquire' }, // M2 blocks here
        { taskId: 'H', mutexId: 'MX2', atTick: 5, type: 'acquire' }, // H blocks here
        { taskId: 'L', mutexId: 'MX1', atTick: 8, type: 'release' },
        { taskId: 'M2', mutexId: 'MX1', atTick: 10, type: 'release' },
        { taskId: 'M2', mutexId: 'MX2', atTick: 10, type: 'release' },
    ],
    protocol: PROTOCOL.PIP,
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. PCP Deadlock Prevention
//    Shows PCP's proactive power: a task is BLOCKED from even acquiring a mutex
//    if its priority is not strictly above the system ceiling — preventing the
//    cycle that would cause deadlock. Under NONE or PIP, deadlock could form.
// ─────────────────────────────────────────────────────────────────────────────
export const PCP_DEADLOCK_PREVENTION = {
    name: 'PCP Deadlock Prevention',
    description:
        'Demonstrates PCP blocking a mutex acquisition that would create a deadlock. ' +
        'T1 holds MX1 and tries to acquire MX2. T2 holds MX2 and tries to acquire MX1. ' +
        'Under NONE/PIP this can deadlock. PCP raises the ceiling and blocks T2 from ' +
        'acquiring MX2 until T1 finishes — deadlock never forms.',
    tasks: [
        { id: 'T1', priority: 1, arrivalTime: 0, burstTime: 8 },
        { id: 'T2', priority: 2, arrivalTime: 1, burstTime: 8 },
        { id: 'T3', priority: 3, arrivalTime: 0, burstTime: 5 }, // background task
    ],
    mutexes: [
        { id: 'MX1', ceiling: 1 }, // T1 and T2 both use → ceiling = min(1,2) = 1
        { id: 'MX2', ceiling: 1 }, // T1 and T2 both use → ceiling = min(1,2) = 1
    ],
    scheduledEvents: [
        { taskId: 'T1', mutexId: 'MX1', atTick: 0, type: 'acquire' },
        { taskId: 'T2', mutexId: 'MX2', atTick: 1, type: 'acquire' },
        { taskId: 'T1', mutexId: 'MX2', atTick: 2, type: 'acquire' }, // PCP blocks this
        { taskId: 'T2', mutexId: 'MX1', atTick: 3, type: 'acquire' }, // would deadlock
        { taskId: 'T1', mutexId: 'MX2', atTick: 5, type: 'release' },
        { taskId: 'T1', mutexId: 'MX1', atTick: 6, type: 'release' },
        { taskId: 'T2', mutexId: 'MX1', atTick: 7, type: 'release' },
        { taskId: 'T2', mutexId: 'MX2', atTick: 8, type: 'release' },
    ],
    protocol: PROTOCOL.PCP, // default to PCP — that's the whole point
};

// ─────────────────────────────────────────────────────────────────────────────
// Named export map — used by the ScenarioBuilder preset picker
// ─────────────────────────────────────────────────────────────────────────────
export const SCENARIOS = {
    MARS_PATHFINDER,
    SIMPLE_INVERSION,
    TRANSITIVE_INVERSION,
    PCP_DEADLOCK_PREVENTION,
};

/** Flat array for rendering a preset list in the UI */
export const SCENARIO_LIST = Object.values(SCENARIOS);