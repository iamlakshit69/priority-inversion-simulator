import { useMemo } from 'react';
import { useSimStore } from '../../store/useSimStore.js';
import { Scheduler } from '../../engine/scheduler.js';
import { PROTOCOL } from '../../engine/protocols.js';
import { detectAnomalies } from '../../engine/anomalyDetector.js';

// ─── Run engine for one protocol without touching the store ───────────────────
function runProtocol(scenario, protocol) {
    try {
        const s = new Scheduler({ tasks: scenario.tasks, mutexes: scenario.mutexes, protocol });
        for (const ev of scenario.scheduledEvents ?? []) {
            if (ev.type === 'acquire') s.scheduleMutexAcquire(ev.taskId, ev.mutexId, ev.atTick);
            else if (ev.type === 'release') s.scheduleMutexRelease(ev.taskId, ev.mutexId, ev.atTick);
        }
        s.runAll(500);
        const anomalies = detectAnomalies(s.history);
        return {
            metrics: s.getMetrics(),
            anomalies,
            ticks: s.history.length,
            error: null,
        };
    } catch (err) {
        return { metrics: [], anomalies: { inversions: [], totalInversionTicks: 0, worstCase: null }, ticks: 0, error: err.message };
    }
}

// ─── Colour helpers ───────────────────────────────────────────────────────────
const PROTO_COLOR = { NONE: '#ff4d6d', PIP: '#ffcc00', PCP: '#00ff9d' };
const PROTO_LABEL = { NONE: 'NONE', PIP: 'PIP', PCP: 'PCP' };
const PROTO_DESC = {
    NONE: 'No protection — priority inversion can occur freely.',
    PIP: 'Priority Inheritance — holder inherits the blocked task\'s priority.',
    PCP: 'Priority Ceiling — tasks inherit ceiling on lock acquire.',
};

function protoColor(p) { return PROTO_COLOR[p] ?? '#888'; }

function priorityColor(p) {
    if (p === 1) return '#00ff9d';
    if (p === 2) return '#66ffbb';
    if (p === 3) return '#ffcc00';
    if (p <= 5) return '#ff944d';
    return '#ff4d6d';
}

function fmt(v, cap = 500) {
    if (v === undefined || v === null) return '—';
    if (v >= cap) return '∞';
    return v;
}

// ─── Small shared UI pieces ───────────────────────────────────────────────────
function ProtocolBadge({ protocol }) {
    const color = protoColor(protocol);
    return (
        <span style={{
            background: `${color}22`,
            border: `1px solid ${color}`,
            color,
            borderRadius: '4px',
            padding: '2px 10px',
            fontSize: '11px',
            fontWeight: 700,
            fontFamily: '"JetBrains Mono", monospace',
            letterSpacing: '0.05em',
        }}>{PROTO_LABEL[protocol]}</span>
    );
}

function SeverityPill({ severity }) {
    const map = { HIGH: '#ff4d6d', MEDIUM: '#ffcc00', LOW: '#00ff9d' };
    const color = map[severity] ?? '#888';
    return (
        <span style={{
            background: `${color}22`,
            border: `1px solid ${color}55`,
            color,
            borderRadius: '3px',
            padding: '1px 6px',
            fontSize: '10px',
            fontWeight: 700,
            fontFamily: '"JetBrains Mono", monospace',
        }}>{severity}</span>
    );
}

function SectionLabel({ children }) {
    return (
        <div style={{
            fontSize: '11px',
            fontWeight: 700,
            color: '#555',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            marginBottom: '12px',
            fontFamily: '"JetBrains Mono", monospace',
        }}>{children}</div>
    );
}

function Divider() {
    return <div style={{ height: '1px', background: '#1a1a1a', margin: '28px 0' }} />;
}

// ─── Protocol column card ─────────────────────────────────────────────────────
function ProtocolColumn({ protocol, result, tasks, isBest }) {
    const color = protoColor(protocol);
    const { metrics, anomalies, ticks } = result;

    const totalWait = metrics.reduce((s, m) => s + (m.waitingTime ?? 0), 0);
    const totalTAT = metrics.reduce((s, m) => s + (m.turnaroundTime ?? 0), 0);
    const invCount = anomalies.inversions.length;
    const invTicks = anomalies.totalInversionTicks;

    return (
        <div style={{
            background: '#0d0d0d',
            border: `1px solid ${isBest ? color : '#1e1e1e'}`,
            borderTop: `3px solid ${color}`,
            borderRadius: '8px',
            padding: '18px 16px',
            fontFamily: '"JetBrains Mono", monospace',
            flex: '1 1 220px',
            minWidth: 0,
            position: 'relative',
        }}>
            {/* Best badge */}
            {isBest && (
                <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    background: `${color}22`,
                    border: `1px solid ${color}55`,
                    color,
                    borderRadius: '3px',
                    fontSize: '9px',
                    fontWeight: 700,
                    padding: '2px 6px',
                    letterSpacing: '0.08em',
                }}>BEST</div>
            )}

            {/* Protocol label */}
            <div style={{ marginBottom: '4px' }}>
                <ProtocolBadge protocol={protocol} />
            </div>
            <div style={{ fontSize: '11px', color: '#444', marginBottom: '16px', lineHeight: 1.5 }}>
                {PROTO_DESC[protocol]}
            </div>

            {/* Error */}
            {result.error && (
                <div style={{ color: '#ff4d6d', fontSize: '11px', marginBottom: '12px' }}>
                    ⚠ {result.error}
                </div>
            )}

            {/* Summary metrics */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                <MetricRow label="Simulation ticks" value={fmt(ticks)} color={color} />
                <MetricRow label="Total wait" value={fmt(totalWait)} color={color} />
                <MetricRow label="Total TAT" value={fmt(totalTAT)} color={color} />
                <MetricRow label="Inversions" value={invCount} color={invCount > 0 ? '#ff4d6d' : '#00ff9d'} />
                <MetricRow label="Inversion ticks" value={invTicks} color={invTicks > 0 ? '#ff4d6d' : '#00ff9d'} />
                {anomalies.worstCase && (
                    <MetricRow
                        label="Worst blocked"
                        value={`${anomalies.worstCase.task} (${anomalies.worstCase.ticks}t)`}
                        color="#ff4d6d"
                    />
                )}
            </div>

            {/* Per-task breakdown */}
            <div style={{ borderTop: '1px solid #1a1a1a', paddingTop: '12px' }}>
                <div style={{ fontSize: '10px', color: '#444', marginBottom: '8px', letterSpacing: '0.06em' }}>
                    PER TASK
                </div>
                {tasks.map((task) => {
                    const m = metrics.find((x) => x.id === task.id) ?? {};
                    const tColor = priorityColor(task.priority);
                    return (
                        <div key={task.id} style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '4px 0',
                            borderBottom: '1px solid #111',
                            fontSize: '11px',
                        }}>
                            <span style={{ color: tColor, fontWeight: 700, minWidth: '28px' }}>{task.id}</span>
                            <span style={{ color: '#444' }}>w:{' '}
                                <span style={{ color: '#aaa' }}>{fmt(m.waitingTime)}</span>
                            </span>
                            <span style={{ color: '#444' }}>tat:{' '}
                                <span style={{ color: '#aaa' }}>{fmt(m.turnaroundTime)}</span>
                            </span>
                            <span style={{ color: '#444' }}>fin:{' '}
                                <span style={{ color: '#aaa' }}>{fmt(m.finishTime)}</span>
                            </span>
                        </div>
                    );
                })}
            </div>

            {/* Inversion list */}
            {anomalies.inversions.length > 0 && (
                <div style={{ borderTop: '1px solid #1a1a1a', paddingTop: '12px', marginTop: '12px' }}>
                    <div style={{ fontSize: '10px', color: '#444', marginBottom: '8px', letterSpacing: '0.06em' }}>
                        INVERSIONS
                    </div>
                    {anomalies.inversions.map((inv, i) => (
                        <div key={i} style={{
                            background: '#ff4d6d0a',
                            border: '1px solid #ff4d6d22',
                            borderRadius: '4px',
                            padding: '6px 8px',
                            marginBottom: '6px',
                            fontSize: '10px',
                            lineHeight: 1.6,
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                                <span style={{ color: '#ff4d6d', fontWeight: 700 }}>
                                    {inv.blockedTask} blocked by {inv.holderTask}
                                </span>
                                <SeverityPill severity={inv.severity} />
                            </div>
                            <div style={{ color: '#555' }}>
                                t{inv.startTick} → {inv.endTick !== null ? `t${inv.endTick}` : '∞'}
                                {inv.interlopers.length > 0 && (
                                    <span> · interlopers: <span style={{ color: '#ffcc00' }}>{inv.interlopers.join(', ')}</span></span>
                                )}
                            </div>
                            <div style={{ color: '#444', marginTop: '2px' }}>
                                resolved: <span style={{ color: '#888' }}>{inv.resolvedBy}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function MetricRow({ label, value, color = '#aaa' }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
            <span style={{ color: '#555' }}>{label}</span>
            <span style={{ color, fontWeight: 700 }}>{value}</span>
        </div>
    );
}

// ─── Verdict banner ───────────────────────────────────────────────────────────
function VerdictBanner({ results, scenario }) {
    // Pick "best" = fewest inversion ticks, then lowest total wait
    const protocols = ['NONE', 'PIP', 'PCP'];
    let best = null;
    let bestScore = Infinity;

    for (const p of protocols) {
        const r = results[p.toLowerCase()];
        if (r.error) continue;
        const score = r.anomalies.totalInversionTicks * 10000 +
            r.metrics.reduce((s, m) => s + (m.waitingTime ?? 0), 0);
        if (score < bestScore) { bestScore = score; best = p; }
    }

    if (!best) return null;
    const color = protoColor(best);
    const invTicks = results[best.toLowerCase()].anomalies.totalInversionTicks;

    return (
        <div style={{
            background: `${color}0d`,
            border: `1px solid ${color}44`,
            borderRadius: '8px',
            padding: '14px 18px',
            marginBottom: '28px',
            fontFamily: '"JetBrains Mono", monospace',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            flexWrap: 'wrap',
        }}>
            <div style={{
                background: `${color}22`,
                border: `1px solid ${color}`,
                color,
                borderRadius: '4px',
                padding: '4px 14px',
                fontWeight: 700,
                fontSize: '13px',
            }}>{best}</div>
            <div style={{ fontSize: '12px', color: '#888', flex: 1 }}>
                Best protocol for <span style={{ color: '#ccc' }}>{scenario.name ?? 'this scenario'}</span>
                {invTicks === 0
                    ? <span style={{ color: '#00ff9d' }}> — zero inversion ticks</span>
                    : <span style={{ color: '#ffcc00' }}> — {invTicks} inversion tick{invTicks !== 1 ? 's' : ''}</span>
                }
            </div>
        </div>
    );
}

// ─── ProtocolComparison ───────────────────────────────────────────────────────
export function ProtocolComparison() {
    const scenario = useSimStore((s) => s.scenario);

    const results = useMemo(() => ({
        none: runProtocol(scenario, PROTOCOL.NONE),
        pip: runProtocol(scenario, PROTOCOL.PIP),
        pcp: runProtocol(scenario, PROTOCOL.PCP),
    }), [scenario]);

    // Determine best protocol (fewest inversion ticks → lowest total wait)
    const bestProtocol = useMemo(() => {
        const protocols = [['NONE', results.none], ['PIP', results.pip], ['PCP', results.pcp]];
        let best = null; let bestScore = Infinity;
        for (const [p, r] of protocols) {
            if (r.error) continue;
            const score = r.anomalies.totalInversionTicks * 10000 +
                r.metrics.reduce((s, m) => s + (m.waitingTime ?? 0), 0);
            if (score < bestScore) { bestScore = score; best = p; }
        }
        return best;
    }, [results]);

    const containerStyle = {
        background: '#0a0a0a',
        minHeight: '100vh',
        padding: '24px',
        fontFamily: '"JetBrains Mono", "Fira Mono", monospace',
        color: '#eee',
        maxWidth: '980px',
        margin: '0 auto',
    };

    if (scenario.tasks.length === 0) {
        return (
            <div style={containerStyle}>
                <EmptyState message="No tasks in scenario. Go to Build tab and add tasks first." />
            </div>
        );
    }

    return (
        <div style={containerStyle}>

            {/* ── Header ── */}
            <div style={{ marginBottom: '24px' }}>
                <div style={{ fontSize: '11px', color: '#444', letterSpacing: '0.1em', marginBottom: '4px' }}>
                    ANALYTICS
                </div>
                <div style={{ fontSize: '18px', fontWeight: 700, color: '#eee' }}>
                    Protocol Comparison
                </div>
                <div style={{ fontSize: '12px', color: '#555', marginTop: '4px' }}>
                    {scenario.name ?? 'Custom Scenario'} — NONE vs PIP vs PCP side by side
                </div>
            </div>

            {/* ── Verdict ── */}
            <VerdictBanner results={results} scenario={scenario} />

            {/* ── Three columns ── */}
            <SectionLabel>Side-by-side comparison</SectionLabel>
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                {[
                    ['NONE', results.none],
                    ['PIP', results.pip],
                    ['PCP', results.pcp],
                ].map(([proto, result]) => (
                    <ProtocolColumn
                        key={proto}
                        protocol={proto}
                        result={result}
                        tasks={scenario.tasks}
                        isBest={proto === bestProtocol}
                    />
                ))}
            </div>

            <Divider />

            {/* ── Flat comparison table ── */}
            <SectionLabel>Summary table</SectionLabel>
            <div style={{ overflowX: 'auto' }}>
                <table style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '12px',
                    fontFamily: '"JetBrains Mono", monospace',
                }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #1e1e1e' }}>
                            {['Metric', 'NONE', 'PIP', 'PCP'].map((h) => (
                                <th key={h} style={{
                                    padding: '8px 14px',
                                    textAlign: h === 'Metric' ? 'left' : 'center',
                                    color: PROTO_COLOR[h] ?? '#666',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    whiteSpace: 'nowrap',
                                }}>{h === 'Metric' ? '' : <ProtocolBadge protocol={h} />}{h === 'Metric' ? 'Metric' : ''}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {[
                            {
                                label: 'Simulation ticks',
                                fn: (r) => fmt(r.ticks),
                                colors: ['#ff4d6d', '#ffcc00', '#00ff9d'],
                            },
                            {
                                label: 'Total waiting time',
                                fn: (r) => fmt(r.metrics.reduce((s, m) => s + (m.waitingTime ?? 0), 0)),
                                colors: ['#ff4d6d', '#ffcc00', '#00ff9d'],
                                highlight: true,
                            },
                            {
                                label: 'Total turnaround',
                                fn: (r) => fmt(r.metrics.reduce((s, m) => s + (m.turnaroundTime ?? 0), 0)),
                                colors: ['#ff4d6d', '#ffcc00', '#00ff9d'],
                            },
                            {
                                label: 'Inversion count',
                                fn: (r) => r.anomalies.inversions.length,
                                colors: [
                                    results.none.anomalies.inversions.length > 0 ? '#ff4d6d' : '#00ff9d',
                                    results.pip.anomalies.inversions.length > 0 ? '#ff4d6d' : '#00ff9d',
                                    results.pcp.anomalies.inversions.length > 0 ? '#ff4d6d' : '#00ff9d',
                                ],
                            },
                            {
                                label: 'Inversion ticks',
                                fn: (r) => r.anomalies.totalInversionTicks,
                                colors: [
                                    results.none.anomalies.totalInversionTicks > 0 ? '#ff4d6d' : '#00ff9d',
                                    results.pip.anomalies.totalInversionTicks > 0 ? '#ff4d6d' : '#00ff9d',
                                    results.pcp.anomalies.totalInversionTicks > 0 ? '#ff4d6d' : '#00ff9d',
                                ],
                                highlight: true,
                            },
                            {
                                label: 'Worst blocked task',
                                fn: (r) => r.anomalies.worstCase
                                    ? `${r.anomalies.worstCase.task} (${r.anomalies.worstCase.ticks}t)`
                                    : '—',
                                colors: ['#ff4d6d', '#ffcc00', '#00ff9d'],
                            },
                        ].map((row) => (
                            <tr key={row.label} style={{
                                background: row.highlight ? '#ffffff04' : 'transparent',
                                borderBottom: '1px solid #111',
                            }}>
                                <td style={{ padding: '8px 14px', color: '#666', fontSize: '12px' }}>
                                    {row.label}
                                </td>
                                {[results.none, results.pip, results.pcp].map((r, j) => (
                                    <td key={j} style={{
                                        padding: '8px 14px',
                                        textAlign: 'center',
                                        color: row.colors[j],
                                        fontWeight: 700,
                                    }}>
                                        {row.fn(r)}
                                        {['NONE', 'PIP', 'PCP'][j] === bestProtocol && row.highlight && (
                                            <span style={{
                                                marginLeft: '6px', fontSize: '9px',
                                                color: PROTO_COLOR[bestProtocol], opacity: 0.7
                                            }}>★</span>
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* ── Concept explainer ── */}
            <Divider />
            <SectionLabel>Protocol explainer</SectionLabel>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {[
                    {
                        proto: 'NONE',
                        detail: 'No handling. A high-priority task blocked on a mutex can be preempted by medium-priority tasks indefinitely — the classic priority inversion bug that crashed Mars Pathfinder.',
                    },
                    {
                        proto: 'PIP',
                        detail: 'Priority Inheritance Protocol. When a high-priority task blocks on a mutex, the holder\'s priority is temporarily boosted to match. The boost is revoked on mutex release. Prevents unbounded inversion but cannot prevent deadlock.',
                    },
                    {
                        proto: 'PCP',
                        detail: 'Priority Ceiling Protocol. Each mutex has a ceiling = highest-priority task that can lock it. A task can only acquire a mutex if its priority is higher than all currently-locked ceilings. Prevents both inversion and deadlock.',
                    },
                ].map(({ proto, detail }) => (
                    <div key={proto} style={{
                        display: 'flex',
                        gap: '14px',
                        padding: '12px 16px',
                        background: '#0d0d0d',
                        border: `1px solid ${protoColor(proto)}22`,
                        borderLeft: `3px solid ${protoColor(proto)}`,
                        borderRadius: '6px',
                        fontSize: '12px',
                        lineHeight: 1.7,
                    }}>
                        <ProtocolBadge protocol={proto} />
                        <span style={{ color: '#666', flex: 1 }}>{detail}</span>
                    </div>
                ))}
            </div>

        </div>
    );
}

function EmptyState({ message }) {
    return (
        <div style={{
            padding: '40px',
            textAlign: 'center',
            color: '#333',
            fontSize: '13px',
            border: '1px dashed #1e1e1e',
            borderRadius: '6px',
        }}>{message}</div>
    );
}