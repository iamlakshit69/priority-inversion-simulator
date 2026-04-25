import { useMemo } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
    ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts';
import { useSimStore } from '../../store/useSimStore.js';
import { Scheduler } from '../../engine/scheduler.js';
import { PROTOCOL } from '../../engine/protocols.js';
import { detectAnomalies } from '../../engine/anomalyDetector.js';

// ─── Run engine for a single protocol without touching the store ──────────────
function runProtocol(scenario, protocol) {
    try {
        const s = new Scheduler({
            tasks: scenario.tasks,
            mutexes: scenario.mutexes,
            protocol,
        });
        for (const ev of scenario.scheduledEvents ?? []) {
            if (ev.type === 'acquire') s.scheduleMutexAcquire(ev.taskId, ev.mutexId, ev.atTick);
            else if (ev.type === 'release') s.scheduleMutexRelease(ev.taskId, ev.mutexId, ev.atTick);
        }
        s.runAll(500);
        const anomalies = detectAnomalies(s.history);
        return { metrics: s.getMetrics(), invTicks: anomalies.totalInversionTicks, error: null };
    } catch (err) {
        return { metrics: [], invTicks: 0, error: err.message };
    }
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }) {
    if (!active || !payload?.length) return null;
    return (
        <div style={{
            background: '#111',
            border: '1px solid #2a2a2a',
            borderRadius: '6px',
            padding: '10px 14px',
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: '12px',
        }}>
            <div style={{ color: '#888', marginBottom: '6px' }}>Task {label}</div>
            {payload.map((p) => (
                <div key={p.name} style={{ color: p.color, marginBottom: '3px' }}>
                    {p.name}: <span style={{ color: '#eee' }}>{p.value === 500 ? '500 (∞)' : p.value}</span>
                </div>
            ))}
        </div>
    );
}

// ─── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, accent = '#eee', sub }) {
    return (
        <div style={{
            background: '#0d0d0d',
            border: '1px solid #1e1e1e',
            borderRadius: '8px',
            padding: '14px 18px',
            fontFamily: '"JetBrains Mono", monospace',
            minWidth: '120px',
        }}>
            <div style={{ fontSize: '11px', color: '#444', letterSpacing: '0.08em', marginBottom: '6px' }}>
                {label}
            </div>
            <div style={{ fontSize: '22px', fontWeight: 700, color: accent }}>
                {value}
            </div>
            {sub && <div style={{ fontSize: '11px', color: '#555', marginTop: '4px' }}>{sub}</div>}
        </div>
    );
}

// ─── Protocol label pill ──────────────────────────────────────────────────────
function ProtocolPill({ protocol }) {
    const map = {
        NONE: { color: '#ff4d6d', label: 'NONE' },
        PIP: { color: '#ffcc00', label: 'PIP' },
        PCP: { color: '#00ff9d', label: 'PCP' },
    };
    const { color, label } = map[protocol] ?? { color: '#888', label: protocol };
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
        }}>{label}</span>
    );
}

// ─── Legend dot ───────────────────────────────────────────────────────────────
function LegendDot({ color, label }) {
    return (
        <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px',
            fontSize: '11px', color: '#888', fontFamily: '"JetBrains Mono", monospace'
        }}>
            <span style={{
                width: 10, height: 10, borderRadius: 2,
                background: color, display: 'inline-block'
            }} />
            {label}
        </span>
    );
}

// ─── MetricsDashboard ────────────────────────────────────────────────────────
export function MetricsDashboard() {
    const scenario = useSimStore((s) => s.scenario);


    // Run all 3 protocols (memoised so we don't re-run on every render)
    const results = useMemo(() => ({
        none: runProtocol(scenario, PROTOCOL.NONE),
        pip: runProtocol(scenario, PROTOCOL.PIP),
        pcp: runProtocol(scenario, PROTOCOL.PCP),
    }), [scenario]);

    // Build per-task chart data
    const waitData = useMemo(() => {
        const taskIds = scenario.tasks.map((t) => t.id);
        return taskIds.map((id) => {
            function metricFor(r) {
                const m = r.metrics.find((m) => m.id === id);
                return m ? (m.waitingTime ?? 0) : 0;
            }
            return {
                task: id,
                none_wait: metricFor(results.none),
                pip_wait: metricFor(results.pip),
                pcp_wait: metricFor(results.pcp),
            };
        });
    }, [scenario, results]);

    const tatData = useMemo(() => {
        const taskIds = scenario.tasks.map((t) => t.id);
        return taskIds.map((id) => {
            function metricFor(r) {
                const m = r.metrics.find((m) => m.id === id);
                return m ? (m.turnaroundTime ?? 0) : 0;
            }
            return {
                task: id,
                none_tat: metricFor(results.none),
                pip_tat: metricFor(results.pip),
                pcp_tat: metricFor(results.pcp),
            };
        });
    }, [scenario, results]);

    // Summary stats
    function totalWait(r) {
        return r.metrics.reduce((s, m) => s + (m.waitingTime ?? 0), 0);
    }

    const errors = [results.none.error, results.pip.error, results.pcp.error].filter(Boolean);

    const containerStyle = {
        background: '#0a0a0a',
        minHeight: '100vh',
        padding: '24px',
        fontFamily: '"JetBrains Mono", "Fira Mono", monospace',
        color: '#eee',
        maxWidth: '900px',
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
                    Metrics Dashboard
                </div>
                <div style={{ fontSize: '12px', color: '#555', marginTop: '4px' }}>
                    {scenario.name ?? 'Custom Scenario'} — comparing all 3 protocols
                </div>
            </div>

            {/* ── Engine errors ── */}
            {errors.length > 0 && (
                <div style={{
                    background: '#1a0a0a', border: '1px solid #ff4d6d44',
                    borderRadius: '6px', padding: '12px 16px',
                    marginBottom: '20px', fontSize: '12px', color: '#ff4d6d',
                }}>
                    {errors.map((e, i) => <div key={i}>Engine error: {e}</div>)}
                </div>
            )}

            {/* ── Summary stat cards ── */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '12px',
                marginBottom: '32px',
            }}>
                <StatCard
                    label="NONE — total wait"
                    value={totalWait(results.none) >= 500 ? '∞' : totalWait(results.none)}
                    accent="#ff4d6d"
                    sub="ticks"
                />
                <StatCard
                    label="PIP — total wait"
                    value={totalWait(results.pip)}
                    accent="#ffcc00"
                    sub="ticks"
                />
                <StatCard
                    label="PCP — total wait"
                    value={totalWait(results.pcp)}
                    accent="#00ff9d"
                    sub="ticks"
                />
                <StatCard
                    label="NONE — inv. ticks"
                    value={results.none.invTicks}
                    accent="#ff4d6d"
                    sub="inversion ticks"
                />
                <StatCard
                    label="PIP — inv. ticks"
                    value={results.pip.invTicks}
                    accent="#ffcc00"
                    sub="inversion ticks"
                />
                <StatCard
                    label="PCP — inv. ticks"
                    value={results.pcp.invTicks}
                    accent="#00ff9d"
                    sub="inversion ticks"
                />
            </div>

            <div style={{ height: '1px', background: '#1a1a1a', marginBottom: '28px' }} />

            {/* ── Waiting time chart ── */}
            <ChartSection
                title="Waiting Time per Task"
                subtitle="Ticks a task spent waiting (lower = better)"
                legendItems={[
                    { color: '#ff4d6d', label: 'NONE wait' },
                    { color: '#ffcc00', label: 'PIP wait' },
                    { color: '#00ff9d', label: 'PCP wait' },
                ]}
            >
                <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={waitData} barCategoryGap="30%" barGap={3}>
                        <CartesianGrid vertical={false} stroke="#1a1a1a" />
                        <XAxis
                            dataKey="task"
                            tick={{ fill: '#666', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                            axisLine={{ stroke: '#222' }}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fill: '#444', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                            axisLine={false}
                            tickLine={false}
                            width={32}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: '#ffffff08' }} />
                        <Bar dataKey="none_wait" name="NONE wait" fill="#ff4d6d" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="pip_wait" name="PIP wait" fill="#ffcc00" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="pcp_wait" name="PCP wait" fill="#00ff9d" radius={[3, 3, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartSection>

            <div style={{ height: '1px', background: '#1a1a1a', margin: '28px 0' }} />

            {/* ── Turnaround time chart ── */}
            <ChartSection
                title="Turnaround Time per Task"
                subtitle="Ticks from arrival to completion (lower = better)"
                legendItems={[
                    { color: '#ff4d6d44', label: 'NONE TAT', border: '#ff4d6d' },
                    { color: '#ffcc0044', label: 'PIP TAT', border: '#ffcc00' },
                    { color: '#00ff9d44', label: 'PCP TAT', border: '#00ff9d' },
                ]}
            >
                <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={tatData} barCategoryGap="30%" barGap={3}>
                        <CartesianGrid vertical={false} stroke="#1a1a1a" />
                        <XAxis
                            dataKey="task"
                            tick={{ fill: '#666', fontSize: 12, fontFamily: 'JetBrains Mono' }}
                            axisLine={{ stroke: '#222' }}
                            tickLine={false}
                        />
                        <YAxis
                            tick={{ fill: '#444', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                            axisLine={false}
                            tickLine={false}
                            width={32}
                        />
                        <Tooltip content={<CustomTooltip />} cursor={{ fill: '#ffffff08' }} />
                        <Bar dataKey="none_tat" name="NONE TAT" fill="#ff4d6d" fillOpacity={0.55} radius={[3, 3, 0, 0]} />
                        <Bar dataKey="pip_tat" name="PIP TAT" fill="#ffcc00" fillOpacity={0.55} radius={[3, 3, 0, 0]} />
                        <Bar dataKey="pcp_tat" name="PCP TAT" fill="#00ff9d" fillOpacity={0.55} radius={[3, 3, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartSection>

            <div style={{ height: '1px', background: '#1a1a1a', margin: '28px 0' }} />

            {/* ── Per-task detail table ── */}
            <div style={{ marginBottom: '8px' }}>
                <SectionLabel>Per-Task Detail</SectionLabel>
                <div style={{ fontSize: '11px', color: '#444', marginBottom: '14px' }}>
                    wait / turnaround / finish time per task per protocol
                </div>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '12px',
                        fontFamily: '"JetBrains Mono", monospace',
                    }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid #1e1e1e' }}>
                                <Th>Task</Th>
                                <Th><ProtocolPill protocol="NONE" /></Th>
                                <Th></Th>
                                <Th></Th>
                                <Th><ProtocolPill protocol="PIP" /></Th>
                                <Th></Th>
                                <Th></Th>
                                <Th><ProtocolPill protocol="PCP" /></Th>
                                <Th></Th>
                                <Th></Th>
                            </tr>
                            <tr style={{ borderBottom: '1px solid #111' }}>
                                <Th sub>id</Th>
                                <Th sub>wait</Th><Th sub>TAT</Th><Th sub>finish</Th>
                                <Th sub>wait</Th><Th sub>TAT</Th><Th sub>finish</Th>
                                <Th sub>wait</Th><Th sub>TAT</Th><Th sub>finish</Th>
                            </tr>
                        </thead>
                        <tbody>
                            {scenario.tasks.map((task, i) => {
                                const mn = results.none.metrics.find((m) => m.id === task.id) ?? {};
                                const mp = results.pip.metrics.find((m) => m.id === task.id) ?? {};
                                const mc = results.pcp.metrics.find((m) => m.id === task.id) ?? {};
                                const rowBg = i % 2 === 0 ? 'transparent' : '#0d0d0d';
                                return (
                                    <tr key={task.id} style={{ background: rowBg }}>
                                        <Td bold color={priorityColor(task.priority)}>{task.id}</Td>
                                        <Td color="#ff4d6d">{fmt(mn.waitingTime)}</Td>
                                        <Td color="#ff4d6d">{fmt(mn.turnaroundTime)}</Td>
                                        <Td color="#ff4d6d">{fmt(mn.finishTime)}</Td>
                                        <Td color="#ffcc00">{fmt(mp.waitingTime)}</Td>
                                        <Td color="#ffcc00">{fmt(mp.turnaroundTime)}</Td>
                                        <Td color="#ffcc00">{fmt(mp.finishTime)}</Td>
                                        <Td color="#00ff9d">{fmt(mc.waitingTime)}</Td>
                                        <Td color="#00ff9d">{fmt(mc.turnaroundTime)}</Td>
                                        <Td color="#00ff9d">{fmt(mc.finishTime)}</Td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmt(v) {
    if (v === undefined || v === null) return '—';
    if (v >= 500) return '∞';
    return v;
}

function priorityColor(p) {
    if (p === 1) return '#00ff9d';
    if (p === 2) return '#66ffbb';
    if (p === 3) return '#ffcc00';
    if (p <= 5) return '#ff944d';
    return '#ff4d6d';
}

function ChartSection({ title, subtitle, legendItems, children }) {
    return (
        <div style={{ marginBottom: '8px' }}>
            <div style={{
                display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
                flexWrap: 'wrap', gap: '8px', marginBottom: '4px'
            }}>
                <SectionLabel>{title}</SectionLabel>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                    {legendItems.map((item) => (
                        <LegendDot key={item.label} color={item.color} label={item.label} />
                    ))}
                </div>
            </div>
            <div style={{ fontSize: '11px', color: '#444', marginBottom: '14px' }}>{subtitle}</div>
            {children}
        </div>
    );
}

function SectionLabel({ children }) {
    return (
        <div style={{
            fontSize: '13px', fontWeight: 700, color: '#888',
            letterSpacing: '0.06em', textTransform: 'uppercase'
        }}>
            {children}
        </div>
    );
}



function Th({ children, sub }) {
    return (
        <th style={{
            padding: '6px 10px',
            textAlign: 'left',
            color: sub ? '#444' : '#666',
            fontSize: sub ? '10px' : '12px',
            fontWeight: sub ? 400 : 600,
            whiteSpace: 'nowrap',
        }}>{children}</th>
    );
}

function Td({ children, color = '#aaa', bold }) {
    return (
        <td style={{
            padding: '7px 10px',
            color,
            fontWeight: bold ? 700 : 400,
            borderBottom: '1px solid #0f0f0f',
        }}>{children}</td>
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
        }}>
            {message}
        </div>
    );
}