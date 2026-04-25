// src/components/scheduler/TaskTimeline.jsx
// Single row of the Gantt chart — one row per task.
// Shows coloured blocks per tick, mutex lock/release markers,
// inversion highlights, and a playhead needle.

import { useMemo } from 'react';

// ─── colour map ──────────────────────────────────────────────────────────────
const STATE_FILL = {
    RUNNING: '#00ff9d',
    READY: 'transparent',
    BLOCKED: 'rgba(255,77,109,0.13)',
    DONE: '#111111',
};

const STATE_STROKE = {
    RUNNING: '#00ff9d',
    READY: '#00ff9d',
    BLOCKED: '#ff4d6d',
    DONE: '#222222',
};

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Pull the state of taskId at a given tick from the history snapshot. */
function getTickState(snap, taskId) {
    const task = snap?.tasks?.find((t) => t.id === taskId);
    return task?.state ?? 'DONE';
}

/** Check whether taskId acquired or released a mutex at this tick. */
function getMutexEvents(snap, prevSnap, taskId) {
    const task = snap?.tasks?.find((t) => t.id === taskId);
    const prevTask = prevSnap?.tasks?.find((t) => t.id === taskId);
    if (!task) return { acquired: false, released: false };

    const nowHeld = new Set(task.heldMutexes ?? []);
    const prevHeld = new Set(prevTask?.heldMutexes ?? []);

    const acquired = [...nowHeld].some((m) => !prevHeld.has(m));
    const released = [...prevHeld].some((m) => !nowHeld.has(m));
    return { acquired, released };
}

// ─── sub-components ──────────────────────────────────────────────────────────

/**
 * LockIcon — small downward-pointing triangle (▼) indicating mutex acquired.
 * UnlockIcon — small upward-pointing triangle (▲) indicating mutex released.
 */
function LockIcon({ x, y, color }) {
    const cx = x + 14; // center of the tick cell (tickWidth=28 / 2)
    return (
        <polygon
            points={`${cx - 5},${y + 2} ${cx + 5},${y + 2} ${cx},${y + 9}`}
            fill={color}
            opacity={0.9}
        />
    );
}

function UnlockIcon({ x, y, color }) {
    const cx = x + 14;
    return (
        <polygon
            points={`${cx - 5},${y + 9} ${cx + 5},${y + 9} ${cx},${y + 2}`}
            fill={color}
            opacity={0.9}
        />
    );
}

// ─── main component ───────────────────────────────────────────────────────────

/**
 * TaskTimeline
 *
 * Props:
 *   taskId    string   — e.g. 'H'
 *   history   array    — full history from store
 *   invTicks  Set      — set of tick indices that are inside an inversion window
 *   tickWidth number   — px width per tick cell (default 28)
 *   playhead  number   — currently highlighted tick index
 *   rowHeight number   — px height of the row (default 36)
 *   onSeek    fn       — optional: called with tick index when user clicks a cell
 */
export function TaskTimeline({
    taskId,
    history = [],
    invTicks = new Set(),
    tickWidth = 28,
    playhead = 0,
    rowHeight = 36,
    onSeek,
}) {
    const totalTicks = history.length;
    const svgWidth = totalTicks * tickWidth || tickWidth; // at least one cell wide

    // Pre-compute per-tick data once
    const cells = useMemo(() => {
        return history.map((snap, i) => {
            const state = getTickState(snap, taskId);
            const prevSnap = history[i - 1] ?? null;
            const { acquired, released } = getMutexEvents(snap, prevSnap, taskId);
            return { tick: i, state, acquired, released };
        });
    }, [history, taskId]);

    // Derive boosted ticks (PIP/PCP effectivePriority changed)
    const boostedTicks = useMemo(() => {
        const s = new Set();
        history.forEach((snap, i) => {
            const task = snap?.tasks?.find((t) => t.id === taskId);
            if (task && task.effectivePriority !== task.priority) s.add(i);
        });
        return s;
    }, [history, taskId]);

    const ICON_OFFSET = rowHeight - 12; // vertical position for lock icons

    return (
        <svg
            width={svgWidth}
            height={rowHeight}
            style={{ display: 'block', overflow: 'visible', cursor: onSeek ? 'pointer' : 'default' }}
            aria-label={`Task ${taskId} timeline`}
        >
            {/* ── tick cells ── */}
            {cells.map(({ tick, state }) => {
                const x = tick * tickWidth;
                const isInv = invTicks.has(tick);
                const isCurrent = tick === playhead;
                const fill = STATE_FILL[state] ?? 'transparent';
                const stroke = STATE_STROKE[state] ?? '#333';

                return (
                    <g key={tick} onClick={() => onSeek?.(tick)}>
                        {/* inversion-window red overlay (behind cell) */}
                        {isInv && (
                            <rect
                                x={x}
                                y={0}
                                width={tickWidth}
                                height={rowHeight}
                                fill="rgba(255,77,109,0.08)"
                            />
                        )}

                        {/* main state block */}
                        <rect
                            x={x + 1}
                            y={state === 'RUNNING' ? 3 : 6}
                            width={tickWidth - 2}
                            height={state === 'RUNNING' ? rowHeight - 6 : rowHeight - 12}
                            rx={2}
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={state === 'RUNNING' ? 1.5 : 1}
                            opacity={state === 'DONE' ? 0.4 : 1}
                        />

                        {/* playhead highlight overlay */}
                        {isCurrent && (
                            <rect
                                x={x}
                                y={0}
                                width={tickWidth}
                                height={rowHeight}
                                fill="rgba(255,255,255,0.06)"
                                stroke="rgba(255,255,255,0.25)"
                                strokeWidth={1}
                                rx={1}
                            />
                        )}

                        {/* boost indicator — yellow dot top-right when PIP/PCP is active */}
                        {boostedTicks.has(tick) && state !== 'DONE' && (
                            <circle
                                cx={x + tickWidth - 5}
                                cy={6}
                                r={3}
                                fill="#ffcc00"
                            />
                        )}
                    </g>
                );
            })}

            {/* ── mutex event markers ── */}
            {cells.map(({ tick, acquired, released }) => {
                const x = tick * tickWidth;
                if (acquired) {
                    return (
                        <LockIcon key={`lock-${tick}`} x={x} y={ICON_OFFSET} color="#ffcc00" />
                    );
                }
                if (released) {
                    return (
                        <UnlockIcon key={`unlock-${tick}`} x={x} y={ICON_OFFSET} color="#888" />
                    );
                }
                return null;
            })}

            {/* ── playhead vertical needle ── */}
            {totalTicks > 0 && (
                <line
                    x1={playhead * tickWidth + tickWidth / 2}
                    y1={0}
                    x2={playhead * tickWidth + tickWidth / 2}
                    y2={rowHeight}
                    stroke="rgba(255,255,255,0.55)"
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                    style={{ pointerEvents: 'none' }}
                />
            )}
        </svg>
    );
}