// src/components/scheduler/GanttChart.jsx
// The visual centrepiece of the simulator.
// Stacks one TaskTimeline row per task, draws the tick axis,
// highlights inversion windows, and supports click-to-seek.

import { useRef, useEffect } from 'react';
import { useSimStore } from '../../store/useSimStore.js';
import { getInversionTicks } from '../../engine/anomalyDetector.js';
import { TaskTimeline } from './TaskTimeline.jsx';

// ─── constants ────────────────────────────────────────────────────────────────
const TICK_WIDTH = 28;   // px per tick cell
const ROW_HEIGHT = 36;   // px per task row
const LABEL_WIDTH = 52;   // px for left-side task label column
const AXIS_HEIGHT = 24;   // px for the tick-number axis at the bottom
const AXIS_STEP = 5;    // draw a tick number every N ticks

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Colour for the task label based on its base priority (1=highest urgency). */
function priorityColor(priority) {
    if (priority === 1) return '#00ff9d';
    if (priority === 2) return '#ffcc00';
    return '#ff4d6d';
}

// ─── InversionBanner ─────────────────────────────────────────────────────────
// Thin red bar above the chart describing the active inversion (if any).

function InversionBanner({ anomalies, playhead }) {
    if (!anomalies?.inversions?.length) return null;

    const active = anomalies.inversions.find(
        (inv) => playhead >= inv.startTick && (inv.endTick === null || playhead < inv.endTick)
    );
    if (!active) return null;

    const duration =
        active.endTick !== null ? active.endTick - active.startTick : '∞';
    const interlopers =
        active.interlopers.length > 0
            ? ` · interloper${active.interlopers.length > 1 ? 's' : ''}: ${active.interlopers.join(', ')}`
            : '';

    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 14px',
            marginBottom: 8,
            background: 'rgba(255,77,109,0.12)',
            border: '1px solid rgba(255,77,109,0.4)',
            borderRadius: 6,
            fontFamily: "'JetBrains Mono', 'Fira Mono', monospace",
            fontSize: 11,
            color: '#ff4d6d',
            letterSpacing: '0.04em',
        }}>
            <span style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#ff4d6d',
                boxShadow: '0 0 6px #ff4d6d',
                animation: 'pulse 1s ease-in-out infinite',
                flexShrink: 0,
            }} />
            <span>
                INVERSION · {active.blockedTask} blocked by {active.holderTask}
                {interlopers} · {duration} tick{duration !== 1 ? 's' : ''} · {active.severity}
                {active.resolvedBy !== 'TIMEOUT' ? ` · resolved: ${active.resolvedBy}` : ' · UNRESOLVED'}
            </span>
        </div>
    );
}

// ─── TickAxis ────────────────────────────────────────────────────────────────

function TickAxis({ totalTicks, invTicks, playhead, onSeek }) {
    const svgWidth = totalTicks * TICK_WIDTH;

    return (
        <svg
            width={svgWidth}
            height={AXIS_HEIGHT}
            style={{ display: 'block' }}
        >
            {/* baseline */}
            <line
                x1={0} y1={0} x2={svgWidth} y2={0}
                stroke="#333" strokeWidth={1}
            />

            {Array.from({ length: totalTicks }, (_, i) => {
                const x = i * TICK_WIDTH;
                const isInv = invTicks.has(i);
                const isMajor = i % AXIS_STEP === 0;
                const isCur = i === playhead;

                return (
                    <g key={i} onClick={() => onSeek?.(i)} style={{ cursor: 'pointer' }}>
                        {/* inversion colouring on axis */}
                        {isInv && (
                            <rect x={x} y={0} width={TICK_WIDTH} height={AXIS_HEIGHT}
                                fill="rgba(255,77,109,0.12)" />
                        )}
                        {/* tick mark */}
                        <line
                            x1={x + TICK_WIDTH / 2} y1={0}
                            x2={x + TICK_WIDTH / 2} y2={isMajor ? 7 : 4}
                            stroke={isCur ? '#fff' : isInv ? '#ff4d6d' : '#444'}
                            strokeWidth={isCur ? 1.5 : 1}
                        />
                        {/* label every AXIS_STEP ticks */}
                        {isMajor && (
                            <text
                                x={x + TICK_WIDTH / 2}
                                y={AXIS_HEIGHT - 2}
                                textAnchor="middle"
                                fontSize={9}
                                fontFamily="'JetBrains Mono', monospace"
                                fill={isCur ? '#fff' : isInv ? '#ff4d6d88' : '#555'}
                            >
                                {i}
                            </text>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

// ─── GanttChart ──────────────────────────────────────────────────────────────

export function GanttChart() {
    const history = useSimStore((s) => s.history);
    const anomalies = useSimStore((s) => s.anomalies);
    const playhead = useSimStore((s) => s.playhead);
    const seekTo = useSimStore((s) => s.seekTo);
    const tasks = useSimStore((s) => s.scenario.tasks);
    const hasRun = useSimStore((s) => s.hasRun);

    const scrollRef = useRef(null);

    // Derived data
    const invTicks = getInversionTicks(anomalies ?? { inversions: [] });
    const totalTicks = history.length;
    const chartWidth = totalTicks * TICK_WIDTH;

    // Auto-scroll so playhead stays visible
    useEffect(() => {
        if (!scrollRef.current || totalTicks === 0) return;
        const el = scrollRef.current;
        const needleX = playhead * TICK_WIDTH + LABEL_WIDTH;
        const viewLeft = el.scrollLeft;
        const viewRight = viewLeft + el.clientWidth;
        const margin = TICK_WIDTH * 3;

        if (needleX > viewRight - margin) {
            el.scrollLeft = needleX - el.clientWidth + margin * 2;
        } else if (needleX < viewLeft + margin) {
            el.scrollLeft = needleX - margin * 2;
        }
    }, [playhead, totalTicks]);

    // ── empty state ────────────────────────────────────────────────────────────
    if (!hasRun || totalTicks === 0) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: 220,
                color: '#333',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 13,
                gap: 10,
                border: '1px dashed #222',
                borderRadius: 8,
                margin: '16px 0',
            }}>
                <svg width={40} height={40} viewBox="0 0 40 40">
                    <rect x={2} y={24} width={8} height={14} rx={1} fill="#1a1a1a" stroke="#333" />
                    <rect x={16} y={14} width={8} height={24} rx={1} fill="#1a1a1a" stroke="#333" />
                    <rect x={30} y={8} width={8} height={30} rx={1} fill="#1a1a1a" stroke="#333" />
                </svg>
                <span style={{ color: '#444' }}>Press RUN to simulate</span>
                <span style={{ color: '#2a2a2a', fontSize: 10 }}>
                    Gantt chart will appear here
                </span>
            </div>
        );
    }

    // ── main chart ─────────────────────────────────────────────────────────────
    return (
        <div style={{ fontFamily: "'JetBrains Mono', 'Fira Mono', monospace" }}>

            {/* CSS for pulsing dot in banner */}
            <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
      `}</style>

            {/* inversion banner */}
            <InversionBanner anomalies={anomalies} playhead={playhead} />

            {/* scrollable chart area */}
            <div
                ref={scrollRef}
                style={{
                    overflowX: 'auto',
                    overflowY: 'visible',
                    borderRadius: 8,
                    border: '1px solid #1e1e1e',
                    background: '#0d0d0d',
                    padding: '12px 0 0 0',
                }}
            >
                <div style={{ minWidth: LABEL_WIDTH + chartWidth + 16, paddingRight: 16 }}>

                    {/* ── task rows ── */}
                    {tasks.map((task, rowIdx) => (
                        <div
                            key={task.id}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                height: ROW_HEIGHT,
                                borderBottom: rowIdx < tasks.length - 1 ? '1px solid #161616' : 'none',
                            }}
                        >
                            {/* label */}
                            <div style={{
                                width: LABEL_WIDTH,
                                flexShrink: 0,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'flex-end',
                                paddingRight: 10,
                                gap: 1,
                            }}>
                                <span style={{
                                    fontSize: 13,
                                    fontWeight: 700,
                                    color: priorityColor(task.priority),
                                    letterSpacing: '0.05em',
                                }}>
                                    {task.id}
                                </span>
                                <span style={{ fontSize: 9, color: '#333' }}>
                                    P{task.priority}
                                </span>
                            </div>

                            {/* timeline row */}
                            <div style={{ flex: 1 }}>
                                <TaskTimeline
                                    taskId={task.id}
                                    history={history}
                                    invTicks={invTicks}
                                    tickWidth={TICK_WIDTH}
                                    rowHeight={ROW_HEIGHT}
                                    playhead={playhead}
                                    onSeek={seekTo}
                                />
                            </div>
                        </div>
                    ))}

                    {/* ── tick axis ── */}
                    <div style={{ display: 'flex' }}>
                        <div style={{ width: LABEL_WIDTH, flexShrink: 0 }} />
                        <TickAxis
                            totalTicks={totalTicks}
                            invTicks={invTicks}
                            playhead={playhead}
                            onSeek={seekTo}
                        />
                    </div>

                </div>
            </div>

            {/* ── legend ── */}
            <div style={{
                display: 'flex',
                gap: 20,
                marginTop: 10,
                paddingLeft: LABEL_WIDTH,
                flexWrap: 'wrap',
            }}>
                {[
                    { color: '#00ff9d', label: 'RUNNING', border: false },
                    { color: '#00ff9d', label: 'READY', border: true },
                    { color: '#ff4d6d', label: 'BLOCKED', border: true },
                    { color: '#333', label: 'DONE', border: false },
                    { color: 'rgba(255,77,109,0.25)', label: 'INVERSION', border: false },
                    { color: '#ffcc00', label: 'PIP BOOST', border: false, dot: true },
                ].map(({ color, label, border, dot }) => (
                    <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        {dot
                            ? <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
                            : <div style={{
                                width: 14,
                                height: 10,
                                borderRadius: 2,
                                background: border ? 'transparent' : color,
                                border: border ? `1.5px solid ${color}` : 'none',
                            }} />
                        }
                        <span style={{ fontSize: 10, color: '#444', letterSpacing: '0.05em' }}>
                            {label}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}