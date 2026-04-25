/**
 * TaskBadge.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Coloured pill showing a task's id, state, and optional effective priority.
 * Used in GanttChart rows, TaskTimeline, MetricsDashboard, and tooltips.
 *
 * PROPS:
 *   taskId          string   — e.g. "H", "L", "M"
 *   state           string   — "READY" | "RUNNING" | "BLOCKED" | "DONE"
 *   priority        number   — base priority number (1 = highest)
 *   effectivePriority number — may differ from priority when PIP/PCP is active
 *   boosted         bool     — true when effectivePriority !== priority
 *   size            "sm"|"md"|"lg"  (default "md")
 *   showState       bool     — show state label inside badge (default false)
 *   pulse           bool     — animate when RUNNING (default true)
 *   onClick         fn       — optional click handler
 */

import { clsx } from 'clsx';

// ── State → colour tokens ─────────────────────────────────────────────────────
const STATE_STYLES = {
    RUNNING: {
        bg: '#00ff9d',
        text: '#000',
        border: '#00ff9d',
        label: 'RUN',
        dot: '#00ff9d',
    },
    READY: {
        bg: 'transparent',
        text: '#a8e6cf',
        border: '#a8e6cf',
        label: 'RDY',
        dot: '#a8e6cf',
    },
    BLOCKED: {
        bg: 'transparent',
        text: '#ff4d6d',
        border: '#ff4d6d',
        label: 'BLK',
        dot: '#ff4d6d',
    },
    DONE: {
        bg: 'transparent',
        text: '#555',
        border: '#333',
        label: 'DONE',
        dot: '#444',
    },
};

// ── Size tokens ───────────────────────────────────────────────────────────────
const SIZE_STYLES = {
    sm: { fontSize: '10px', padding: '2px 6px', gap: '4px', dotSize: '6px' },
    md: { fontSize: '12px', padding: '3px 8px', gap: '5px', dotSize: '7px' },
    lg: { fontSize: '14px', padding: '5px 12px', gap: '6px', dotSize: '8px' },
};

export function TaskBadge({
    taskId,
    state = 'READY',
    priority,
    effectivePriority,
    boosted = false,
    size = 'md',
    showState = false,
    pulse = true,
    onClick,
}) {
    const s = STATE_STYLES[state] ?? STATE_STYLES.READY;
    const sz = SIZE_STYLES[size] ?? SIZE_STYLES.md;
    const isBoosted = boosted || (effectivePriority !== undefined && effectivePriority !== priority);

    return (
        <>
            <style>{`
        @keyframes task-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(0,255,157,0.5); }
          50%       { box-shadow: 0 0 0 5px rgba(0,255,157,0); }
        }
        @keyframes dot-blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.2; }
        }
        .task-badge {
          display:         inline-flex;
          align-items:     center;
          font-family:     'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace;
          font-weight:     600;
          letter-spacing:  0.04em;
          border-radius:   3px;
          border:          1.5px solid;
          cursor:          default;
          user-select:     none;
          transition:      opacity 0.2s, transform 0.1s;
          white-space:     nowrap;
        }
        .task-badge.clickable { cursor: pointer; }
        .task-badge.clickable:hover { transform: scale(1.05); }
        .task-badge.is-running.do-pulse {
          animation: task-pulse 1.2s ease-in-out infinite;
        }
        .task-badge.is-done { opacity: 0.45; }
        .task-badge__dot {
          border-radius: 50%;
          flex-shrink:   0;
        }
        .task-badge__dot.do-blink {
          animation: dot-blink 1s steps(1) infinite;
        }
        .task-badge__id {
          line-height: 1;
        }
        .task-badge__state {
          opacity: 0.75;
          font-size: 0.8em;
        }
        .task-badge__boost {
          font-size:   0.75em;
          color:       #ffcc00;
          margin-left: 2px;
          title:       attr(data-tip);
        }
        .task-badge__priority {
          opacity: 0.6;
          font-size: 0.78em;
        }
      `}</style>

            <span
                className={clsx(
                    'task-badge',
                    state === 'RUNNING' && 'is-running',
                    state === 'RUNNING' && pulse && 'do-pulse',
                    state === 'DONE' && 'is-done',
                    onClick && 'clickable',
                )}
                style={{
                    background: s.bg,
                    color: s.text,
                    borderColor: s.border,
                    fontSize: sz.fontSize,
                    padding: sz.padding,
                    gap: sz.gap,
                }}
                onClick={onClick}
                title={
                    isBoosted
                        ? `Task ${taskId} | Priority boosted: ${priority} → ${effectivePriority}`
                        : `Task ${taskId} | Priority: ${priority ?? '—'} | ${state}`
                }
            >
                {/* Status dot */}
                <span
                    className={clsx('task-badge__dot', state === 'RUNNING' && 'do-blink')}
                    style={{
                        width: sz.dotSize,
                        height: sz.dotSize,
                        background: s.dot,
                    }}
                />

                {/* Task ID */}
                <span className="task-badge__id">{taskId}</span>

                {/* State label (optional) */}
                {showState && (
                    <span className="task-badge__state">{s.label}</span>
                )}

                {/* Priority number (optional) */}
                {priority !== undefined && (
                    <span className="task-badge__priority">p{priority}</span>
                )}

                {/* Boost indicator */}
                {isBoosted && (
                    <span
                        className="task-badge__boost"
                        data-tip={`Boosted to p${effectivePriority}`}
                    >
                        ↑
                    </span>
                )}
            </span>
        </>
    );
}

// ── Convenience: a row of badges (e.g. for the interloper list) ───────────────
export function TaskBadgeGroup({ tasks = [], size = 'md' }) {
    return (
        <span style={{ display: 'inline-flex', gap: '4px', flexWrap: 'wrap' }}>
            {tasks.map((t) => (
                <TaskBadge
                    key={t.id}
                    taskId={t.id}
                    state={t.state}
                    priority={t.priority}
                    effectivePriority={t.effectivePriority}
                    size={size}
                />
            ))}
        </span>
    );
}