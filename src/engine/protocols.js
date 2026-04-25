/**
 * protocols.js
 * Implements three mutex-locking protocols:
 *   NONE — raw priority scheduling, no protection (inversion can occur)
 *   PIP  — Priority Inheritance Protocol
 *   PCP  — Priority Ceiling Protocol
 *
 * All functions are pure — they receive state and return patches.
 * The scheduler owns mutation; protocols just compute what should change.
 */

export const PROTOCOL = {
    NONE: 'NONE',
    PIP: 'PIP',
    PCP: 'PCP',
};

// ─── helpers ─────────────────────────────────────────────────────────────────

/**
 * Compute the "system ceiling" for PCP:
 * the highest priority (lowest number) among the ceiling values
 * of ALL mutexes currently held by ANY task except `requestingTaskId`.
 * Returns Infinity if no other task holds any mutex.
 */
function systemCeiling(mutexes, tasks, requestingTaskId) {
    let ceiling = Infinity;
    for (const mx of Object.values(mutexes)) {
        if (mx.heldBy && mx.heldBy !== requestingTaskId) {
            // ceiling of a mutex = highest priority task that will ever lock it
            if (mx.ceiling < ceiling) ceiling = mx.ceiling;
        }
    }
    return ceiling;
}

/**
 * Walk the blocking chain for PIP and collect every task
 * that (transitively) needs its priority inherited.
 * e.g. H waits on mutex held by M, M waits on mutex held by L → [M, L]
 */
function blockingChain(taskId, tasks, mutexes) {
    const chain = [];
    let current = taskId;
    const visited = new Set();

    while (current) {
        if (visited.has(current)) break; // cycle guard
        visited.add(current);
        const task = tasks[current];
        if (!task || !task.waitingFor) break;
        const mx = mutexes[task.waitingFor];
        if (!mx || !mx.heldBy) break;
        chain.push(mx.heldBy);
        current = mx.heldBy;
    }
    return chain;
}

// ─── NONE ────────────────────────────────────────────────────────────────────

/**
 * No protocol — just check if mutex is free.
 * Returns { granted, patches }
 *   granted  — boolean, whether the lock was given
 *   patches  — array of { taskId, field, value } state updates
 */
export function tryAcquireNone(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];

    if (!mx.heldBy) {
        return {
            granted: true,
            patches: [
                { type: 'MUTEX_LOCK', mutexId, heldBy: taskId },
                {
                    type: 'TASK_PATCH', taskId, field: 'heldMutexes',
                    value: [...(tasks[taskId].heldMutexes ?? []), mutexId]
                },
            ],
        };
    }

    // Mutex busy — task must wait, no priority adjustment
    return {
        granted: false,
        patches: [
            { type: 'TASK_PATCH', taskId, field: 'waitingFor', value: mutexId },
            { type: 'TASK_PATCH', taskId, field: 'state', value: 'BLOCKED' },
            { type: 'MUTEX_ENQUEUE', mutexId, taskId },
        ],
    };
}

export function releaseNone(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];
    const waiters = mx.waitQueue ?? [];
    const next = waiters[0] ?? null;

    return {
        nextHolder: next,
        patches: [
            { type: 'MUTEX_UNLOCK', mutexId, nextHolder: next },
            {
                type: 'TASK_PATCH', taskId, field: 'heldMutexes',
                value: (tasks[taskId].heldMutexes ?? []).filter(id => id !== mutexId)
            },
            ...(next ? [
                { type: 'TASK_PATCH', taskId: next, field: 'waitingFor', value: null },
                { type: 'TASK_PATCH', taskId: next, field: 'state', value: 'READY' },
            ] : []),
        ],
    };
}

// ─── PIP ─────────────────────────────────────────────────────────────────────

/**
 * Priority Inheritance Protocol.
 * When task H is blocked on a mutex held by task L,
 * L temporarily inherits H's priority until it releases the mutex.
 * Transitive: if L is also blocked, the inheritance chains upward.
 */
export function tryAcquirePip(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];
    const task = tasks[taskId];

    if (!mx.heldBy) {
        return {
            granted: true,
            patches: [
                { type: 'MUTEX_LOCK', mutexId, heldBy: taskId },
                {
                    type: 'TASK_PATCH', taskId, field: 'heldMutexes',
                    value: [...(task.heldMutexes ?? []), mutexId]
                },
            ],
        };
    }

    // Must block — boost the direct holder, then walk the chain transitively
    const boostTo = task.effectivePriority ?? task.priority;
    const holderId = mx.heldBy;

    // Direct holder always gets boosted if its current effective priority is lower
    const directHolder = tasks[holderId];
    const directBoosts = directHolder && (directHolder.effectivePriority ?? directHolder.priority) > boostTo
        ? [{
            type: 'TASK_PRIORITY_BOOST', taskId: holderId, effectivePriority: boostTo,
            reason: `PIP: inherits from ${taskId}`
        }]
        : [];

    // Transitive chain: if holder is also blocked, propagate upward
    // Temporarily treat holder as waiting (it already has waitingFor set if blocked)
    const chain = blockingChain(holderId, tasks, mutexes);
    const chainBoosts = chain
        .filter(id => {
            const t = tasks[id];
            return (t.effectivePriority ?? t.priority) > boostTo;
        })
        .map(id => ({
            type: 'TASK_PRIORITY_BOOST', taskId: id, effectivePriority: boostTo,
            reason: `PIP: transitive inherit from ${taskId}`
        }));

    const inheritancePatches = [...directBoosts, ...chainBoosts];

    return {
        granted: false,
        patches: [
            { type: 'TASK_PATCH', taskId, field: 'waitingFor', value: mutexId },
            { type: 'TASK_PATCH', taskId, field: 'state', value: 'BLOCKED' },
            { type: 'MUTEX_ENQUEUE', mutexId, taskId },
            ...inheritancePatches,
        ],
    };
}

/**
 * On release under PIP, restore the holder's priority to its base value
 * (or the highest priority still needed for other held mutexes).
 */
export function releasePip(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];
    const task = tasks[taskId];
    const waiters = mx.waitQueue ?? [];
    const next = waiters[0] ?? null;

    // Recompute effective priority for the releaser:
    // It may still hold other mutexes whose waiters demand a boost.
    const remainingMutexes = (task.heldMutexes ?? []).filter(id => id !== mutexId);
    let restoredPriority = task.priority; // base priority

    for (const mxId of remainingMutexes) {
        const otherMx = mutexes[mxId];
        for (const waiterId of (otherMx.waitQueue ?? [])) {
            const waiter = tasks[waiterId];
            const wp = waiter.effectivePriority ?? waiter.priority;
            if (wp < restoredPriority) restoredPriority = wp;
        }
    }

    return {
        nextHolder: next,
        patches: [
            { type: 'MUTEX_UNLOCK', mutexId, nextHolder: next },
            { type: 'TASK_PATCH', taskId, field: 'heldMutexes', value: remainingMutexes },
            {
                type: 'TASK_PRIORITY_BOOST', taskId, effectivePriority: restoredPriority,
                reason: 'PIP: priority restored on release'
            },
            ...(next ? [
                { type: 'TASK_PATCH', taskId: next, field: 'waitingFor', value: null },
                { type: 'TASK_PATCH', taskId: next, field: 'state', value: 'READY' },
            ] : []),
        ],
    };
}

// ─── PCP ─────────────────────────────────────────────────────────────────────

/**
 * Priority Ceiling Protocol.
 * A task T can lock mutex M only if T's priority is STRICTLY HIGHER
 * (lower number) than the system ceiling — the highest priority ceiling
 * of all mutexes currently locked by tasks other than T.
 *
 * This prevents deadlocks and bounds priority inversion to one context switch.
 */
export function tryAcquirePcp(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];
    const task = tasks[taskId];

    if (!mx.heldBy) {
        const sc = systemCeiling(mutexes, tasks, taskId);
        const tp = task.effectivePriority ?? task.priority;

        // Grant only if task priority is strictly higher than system ceiling
        if (tp < sc) {
            return {
                granted: true,
                patches: [
                    { type: 'MUTEX_LOCK', mutexId, heldBy: taskId },
                    {
                        type: 'TASK_PATCH', taskId, field: 'heldMutexes',
                        value: [...(task.heldMutexes ?? []), mutexId]
                    },
                    // Under PCP, task inherits the mutex ceiling immediately on lock
                    {
                        type: 'TASK_PRIORITY_BOOST', taskId,
                        effectivePriority: Math.min(tp, mx.ceiling),
                        reason: `PCP: task inherits mutex ceiling ${mx.ceiling}`
                    },
                ],
            };
        }

        // Blocked by ceiling — find who holds the ceiling-setting mutex
        const ceilingHolder = Object.values(mutexes).find(
            m => m.heldBy && m.heldBy !== taskId && m.ceiling === sc
        );
        const holderTaskId = ceilingHolder?.heldBy ?? null;

        // Inherit priority to the ceiling holder
        const inheritPatch = holderTaskId ? [
            {
                type: 'TASK_PRIORITY_BOOST', taskId: holderTaskId,
                effectivePriority: Math.min(task.effectivePriority ?? task.priority,
                    tasks[holderTaskId]?.effectivePriority ?? tasks[holderTaskId]?.priority),
                reason: `PCP: ceiling holder ${holderTaskId} inherits from ${taskId}`
            },
        ] : [];

        return {
            granted: false,
            patches: [
                { type: 'TASK_PATCH', taskId, field: 'waitingFor', value: mutexId },
                { type: 'TASK_PATCH', taskId, field: 'state', value: 'BLOCKED' },
                { type: 'TASK_PATCH', taskId, field: 'blockedByCeiling', value: true },
                { type: 'MUTEX_ENQUEUE', mutexId, taskId },
                ...inheritPatch,
            ],
        };
    }

    // Mutex already held — standard block
    return {
        granted: false,
        patches: [
            { type: 'TASK_PATCH', taskId, field: 'waitingFor', value: mutexId },
            { type: 'TASK_PATCH', taskId, field: 'state', value: 'BLOCKED' },
            { type: 'MUTEX_ENQUEUE', mutexId, taskId },
        ],
    };
}

export function releasePcp(taskId, mutexId, { tasks, mutexes }) {
    const mx = mutexes[mutexId];
    const task = tasks[taskId];
    const waiters = mx.waitQueue ?? [];
    const next = waiters[0] ?? null;

    const remainingMutexes = (task.heldMutexes ?? []).filter(id => id !== mutexId);

    // Restore to base priority (or ceiling of remaining held mutexes)
    let restoredPriority = task.priority;
    for (const mxId of remainingMutexes) {
        const otherMx = mutexes[mxId];
        if (otherMx.ceiling < restoredPriority) restoredPriority = otherMx.ceiling;
    }

    return {
        nextHolder: next,
        patches: [
            { type: 'MUTEX_UNLOCK', mutexId, nextHolder: next },
            { type: 'TASK_PATCH', taskId, field: 'heldMutexes', value: remainingMutexes },
            { type: 'TASK_PATCH', taskId, field: 'blockedByCeiling', value: false },
            {
                type: 'TASK_PRIORITY_BOOST', taskId, effectivePriority: restoredPriority,
                reason: 'PCP: priority restored on release'
            },
            ...(next ? [
                { type: 'TASK_PATCH', taskId: next, field: 'waitingFor', value: null },
                { type: 'TASK_PATCH', taskId: next, field: 'state', value: 'READY' },
                { type: 'TASK_PATCH', taskId: next, field: 'blockedByCeiling', value: false },
            ] : []),
        ],
    };
}

// ─── dispatcher ──────────────────────────────────────────────────────────────

/**
 * Unified acquire/release dispatcher — the scheduler calls these
 * without knowing which protocol is active.
 */
export function tryAcquire(protocol, taskId, mutexId, state) {
    switch (protocol) {
        case PROTOCOL.PIP: return tryAcquirePip(taskId, mutexId, state);
        case PROTOCOL.PCP: return tryAcquirePcp(taskId, mutexId, state);
        default: return tryAcquireNone(taskId, mutexId, state);
    }
}

export function release(protocol, taskId, mutexId, state) {
    switch (protocol) {
        case PROTOCOL.PIP: return releasePip(taskId, mutexId, state);
        case PROTOCOL.PCP: return releasePcp(taskId, mutexId, state);
        default: return releaseNone(taskId, mutexId, state);
    }
}