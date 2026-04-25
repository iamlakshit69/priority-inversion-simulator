import { useState } from 'react';
import { useSimStore } from '../../store/useSimStore.js';
import { TaskEditor } from './TaskEditor.jsx';
import { MutexEditor } from './MutexEditor.jsx';
import { SCENARIO_LIST } from '../../presets/scenarios.js';

// ─── Priority colour helper (lower number = higher urgency) ──────────────────
function priorityColor(p) {
    if (p === 1) return '#00ff9d';
    if (p === 2) return '#66ffbb';
    if (p === 3) return '#ffcc00';
    if (p <= 5) return '#ff944d';
    return '#ff4d6d';
}

// ─── Task card ───────────────────────────────────────────────────────────────
function TaskCard({ task, onEdit, onDelete }) {
    const color = priorityColor(task.priority);
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 14px',
            background: '#0d0d0d',
            border: `1px solid ${color}33`,
            borderLeft: `3px solid ${color}`,
            borderRadius: '6px',
            fontFamily: '"JetBrains Mono", "Fira Mono", monospace',
        }}>
            {/* Task ID pill */}
            <span style={{
                background: `${color}22`,
                border: `1px solid ${color}`,
                color,
                borderRadius: '4px',
                padding: '2px 10px',
                fontWeight: 700,
                fontSize: '13px',
                minWidth: '36px',
                textAlign: 'center',
            }}>{task.id}</span>

            {/* Fields */}
            <div style={{ flex: 1, display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                <Field label="priority" value={`P${task.priority}`} color={color} />
                <Field label="arrival" value={`t=${task.arrivalTime}`} />
                <Field label="burst" value={`${task.burstTime} ticks`} />
            </div>

            {/* Actions */}
            <button onClick={() => onEdit(task)} style={btnStyle('#ffcc00')}>Edit</button>
            <button onClick={() => onDelete(task.id)} style={btnStyle('#ff4d6d')}>✕</button>
        </div>
    );
}

// ─── Mutex card ──────────────────────────────────────────────────────────────
function MutexCard({ mutex, events, onEdit, onDelete }) {
    const ceiling = mutex.ceiling ?? '—';
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 14px',
            background: '#0d0d0d',
            border: '1px solid #ffcc0033',
            borderLeft: '3px solid #ffcc00',
            borderRadius: '6px',
            fontFamily: '"JetBrains Mono", "Fira Mono", monospace',
        }}>
            {/* Mutex ID pill */}
            <span style={{
                background: '#ffcc0022',
                border: '1px solid #ffcc00',
                color: '#ffcc00',
                borderRadius: '4px',
                padding: '2px 10px',
                fontWeight: 700,
                fontSize: '13px',
                minWidth: '48px',
                textAlign: 'center',
            }}>{mutex.id}</span>

            {/* Fields */}
            <div style={{ flex: 1, display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                <Field label="ceiling" value={`P${ceiling}`} color="#ffcc00" />
                <span style={{ fontSize: '12px', color: '#666' }}>
                    {events.length > 0
                        ? events.map((e, i) =>
                            <span key={i} style={{ marginRight: '8px' }}>
                                <span style={{ color: e.type === 'acquire' ? '#ffcc00' : '#00ff9d' }}>
                                    {e.type === 'acquire' ? '▼' : '▲'}
                                </span>
                                {' '}{e.taskId}@t{e.atTick}
                            </span>
                        )
                        : <span style={{ color: '#444' }}>no events</span>
                    }
                </span>
            </div>

            {/* Actions */}
            <button onClick={() => onEdit(mutex)} style={btnStyle('#ffcc00')}>Edit</button>
            <button onClick={() => onDelete(mutex.id)} style={btnStyle('#ff4d6d')}>✕</button>
        </div>
    );
}

// ─── Small helpers ────────────────────────────────────────────────────────────
function Field({ label, value, color = '#888' }) {
    return (
        <span style={{ fontSize: '12px' }}>
            <span style={{ color: '#555' }}>{label}: </span>
            <span style={{ color }}>{value}</span>
        </span>
    );
}

function btnStyle(accent) {
    return {
        background: 'transparent',
        border: `1px solid ${accent}66`,
        color: accent,
        borderRadius: '4px',
        padding: '3px 10px',
        fontSize: '12px',
        cursor: 'pointer',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
    };
}

function SectionHeader({ title, count, onAdd, addLabel }) {
    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
        }}>
            <span style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: '13px',
                fontWeight: 700,
                color: '#888',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
            }}>
                {title}
                <span style={{
                    marginLeft: '8px',
                    background: '#1e1e1e',
                    border: '1px solid #333',
                    color: '#555',
                    borderRadius: '10px',
                    padding: '1px 8px',
                    fontSize: '11px',
                    fontWeight: 400,
                }}>{count}</span>
            </span>
            <button onClick={onAdd} style={{
                background: 'transparent',
                border: '1px solid #333',
                color: '#aaa',
                borderRadius: '4px',
                padding: '4px 14px',
                fontSize: '12px',
                cursor: 'pointer',
                fontFamily: 'inherit',
            }}>+ {addLabel}</button>
        </div>
    );
}

// ─── ScenarioBuilder ─────────────────────────────────────────────────────────
export function ScenarioBuilder() {
    const tasks = useSimStore((s) => s.scenario.tasks);
    const mutexes = useSimStore((s) => s.scenario.mutexes);
    const scheduledEvents = useSimStore((s) => s.scenario.scheduledEvents ?? []);
    const scenarioName = useSimStore((s) => s.scenario.name ?? 'Custom Scenario');
    const removeTask = useSimStore((s) => s.removeTask);
    const removeMutex = useSimStore((s) => s.removeMutex);
    const loadScenario = useSimStore((s) => s.loadScenario);

    const [editingTask, setEditingTask] = useState(null);
    const [editingMutex, setEditingMutex] = useState(null);
    const [showAddTask, setShowAddTask] = useState(false);
    const [showAddMutex, setShowAddMutex] = useState(false);
    const [presetOpen, setPresetOpen] = useState(false);

    // Close add forms when switching to edit mode and vice-versa
    function handleEditTask(task) {
        setShowAddTask(false);
        setEditingTask(task);
    }
    function handleEditMutex(mutex) {
        setShowAddMutex(false);
        setEditingMutex(mutex);
    }
    function handleAddTask() {
        setEditingTask(null);
        setShowAddTask(true);
    }
    function handleAddMutex() {
        setEditingMutex(null);
        setShowAddMutex(true);
    }

    // Events scoped to a specific mutex
    function eventsForMutex(mutexId) {
        return scheduledEvents.filter((e) => e.mutexId === mutexId);
    }

    const containerStyle = {
        background: '#0a0a0a',
        minHeight: '100vh',
        padding: '24px',
        fontFamily: '"JetBrains Mono", "Fira Mono", monospace',
        color: '#eee',
        maxWidth: '860px',
        margin: '0 auto',
    };

    return (
        <div style={containerStyle}>

            {/* ── Header ── */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '28px',
                flexWrap: 'wrap',
                gap: '12px',
            }}>
                <div>
                    <div style={{ fontSize: '11px', color: '#444', letterSpacing: '0.1em', marginBottom: '4px' }}>
                        SCENARIO BUILDER
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#eee' }}>
                        {scenarioName}
                    </div>
                </div>

                {/* Preset picker */}
                <div style={{ position: 'relative' }}>
                    <button
                        onClick={() => setPresetOpen((v) => !v)}
                        style={{
                            background: '#0d0d0d',
                            border: '1px solid #333',
                            color: '#aaa',
                            borderRadius: '6px',
                            padding: '8px 16px',
                            fontSize: '13px',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                        }}
                    >
                        Load preset
                        <span style={{ fontSize: '10px', color: '#555' }}>{presetOpen ? '▲' : '▼'}</span>
                    </button>

                    {presetOpen && (
                        <div style={{
                            position: 'absolute',
                            right: 0,
                            top: 'calc(100% + 6px)',
                            background: '#111',
                            border: '1px solid #2a2a2a',
                            borderRadius: '8px',
                            zIndex: 50,
                            minWidth: '260px',
                            overflow: 'hidden',
                        }}>
                            {SCENARIO_LIST.map((s, i) => (
                                <button
                                    key={s.name}
                                    onClick={() => { loadScenario(s); setPresetOpen(false); }}
                                    style={{
                                        width: '100%',
                                        background: 'transparent',
                                        border: 'none',
                                        borderTop: i > 0 ? '1px solid #1e1e1e' : 'none',
                                        color: '#ccc',
                                        padding: '10px 16px',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                        fontSize: '13px',
                                        display: 'block',
                                    }}
                                >
                                    <div style={{ fontWeight: 700, marginBottom: '2px' }}>{s.name}</div>
                                    {s.description && (
                                        <div style={{ fontSize: '11px', color: '#555' }}>{s.description}</div>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Divider ── */}
            <div style={{ height: '1px', background: '#1a1a1a', marginBottom: '28px' }} />

            {/* ══ TASKS SECTION ══ */}
            <section style={{ marginBottom: '36px' }}>
                <SectionHeader
                    title="Tasks"
                    count={tasks.length}
                    onAdd={handleAddTask}
                    addLabel="Add task"
                />

                {/* Add / Edit form */}
                {(showAddTask || editingTask) && (
                    <div style={{
                        marginBottom: '14px',
                        border: '1px solid #222',
                        borderRadius: '8px',
                        overflow: 'hidden',
                    }}>
                        <TaskEditor
                            key={editingTask?.id ?? '__new__'}
                            editingTask={editingTask ?? undefined}
                            onDone={() => { setShowAddTask(false); setEditingTask(null); }}
                        />
                    </div>
                )}

                {/* Task list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {tasks.length === 0 && !showAddTask && (
                        <EmptyState message="No tasks yet. Add one above or load a preset." />
                    )}
                    {tasks.map((task) => (
                        <TaskCard
                            key={task.id}
                            task={task}
                            onEdit={handleEditTask}
                            onDelete={removeTask}
                        />
                    ))}
                </div>
            </section>

            {/* ── Divider ── */}
            <div style={{ height: '1px', background: '#1a1a1a', marginBottom: '28px' }} />

            {/* ══ MUTEXES SECTION ══ */}
            <section>
                <SectionHeader
                    title="Mutexes"
                    count={mutexes.length}
                    onAdd={handleAddMutex}
                    addLabel="Add mutex"
                />

                {/* Add / Edit form */}
                {(showAddMutex || editingMutex) && (
                    <div style={{
                        marginBottom: '14px',
                        border: '1px solid #222',
                        borderRadius: '8px',
                        overflow: 'hidden',
                    }}>
                        <MutexEditor
                            key={editingMutex?.id ?? '__new__'}
                            editingMutex={editingMutex ?? undefined}
                            onDone={() => { setShowAddMutex(false); setEditingMutex(null); }}
                        />
                    </div>
                )}

                {/* Mutex list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {mutexes.length === 0 && !showAddMutex && (
                        <EmptyState message="No mutexes yet. Add one above or load a preset." />
                    )}
                    {mutexes.map((mutex) => (
                        <MutexCard
                            key={mutex.id}
                            mutex={mutex}
                            events={eventsForMutex(mutex.id)}
                            onEdit={handleEditMutex}
                            onDelete={removeMutex}
                        />
                    ))}
                </div>
            </section>

            {/* ── Info strip at bottom ── */}
            <div style={{
                marginTop: '40px',
                padding: '12px 16px',
                background: '#0d0d0d',
                border: '1px solid #1a1a1a',
                borderRadius: '6px',
                fontSize: '12px',
                color: '#444',
                lineHeight: '1.6',
            }}>
                <span style={{ color: '#ffcc00' }}>NOTE: </span>
                Priority 1 = highest urgency. Mutex ceiling = lowest priority number among all tasks that lock it.
                Go to <span style={{ color: '#00ff9d' }}>Simulate</span> tab and press RUN to run the scheduler.
            </div>
        </div>
    );
}

function EmptyState({ message }) {
    return (
        <div style={{
            padding: '20px',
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