// src/components/builder/MutexEditor.jsx
// Form to add/edit a mutex and its scheduled acquire/release events.
// Fields: id (text), ceiling (number — lowest priority number among tasks that lock it)
// Plus a list of scheduled events (taskId, mutexId, atTick, type: acquire|release)
// Calls store.addMutex(), store.updateMutex(), store.addScheduledEvent(), store.removeScheduledEvent()

import { useState } from 'react';
import { useSimStore } from '../../store/useSimStore.js';

// ─── constants ────────────────────────────────────────────────────────────────
const EMPTY_MUTEX = { id: '', ceiling: 1 };
const EMPTY_EVENT = { taskId: '', mutexId: '', atTick: 0, type: 'acquire' };

const TYPE_COLOR = { acquire: '#ffcc00', release: '#00ff9d' };

// ─── helpers ──────────────────────────────────────────────────────────────────
function mutexFieldError(field, value, existingIds, editingId) {
    if (field === 'id') {
        if (!value.trim()) return 'required';
        if (!/^[A-Za-z0-9_-]+$/.test(value)) return 'letters/numbers/_ only';
        if (existingIds.includes(value.trim()) && value.trim() !== editingId)
            return 'already exists';
    }
    if (field === 'ceiling') {
        if (value < 1 || value > 9) return '1–9';
    }
    return null;
}

function eventFieldError(field, value, tasks) {
    if (field === 'taskId' && !value.trim()) return 'required';
    if (field === 'taskId' && !tasks.find((t) => t.id === value)) return 'unknown task';
    if (field === 'atTick' && (value < 0 || !Number.isInteger(Number(value)))) return '≥ 0';
    return null;
}

// ─── sub-components ───────────────────────────────────────────────────────────
function Label({ children, hint, error }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.08em', color: '#555', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                {children}
            </span>
            {error
                ? <span style={{ fontSize: 9, color: '#ff4d6d', fontFamily: 'monospace' }}>{error}</span>
                : hint && <span style={{ fontSize: 9, color: '#333', fontFamily: 'monospace' }}>{hint}</span>
            }
        </div>
    );
}

function Input({ value, onChange, error, ...props }) {
    return (
        <input
            value={value}
            onChange={onChange}
            style={{
                width: '100%', boxSizing: 'border-box',
                background: '#111',
                border: `1px solid ${error ? '#ff4d6d' : '#222'}`,
                borderRadius: 5, color: '#ddd',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12, padding: '6px 10px', outline: 'none',
            }}
            {...props}
        />
    );
}

function Select({ value, onChange, children }) {
    return (
        <select
            value={value}
            onChange={onChange}
            style={{
                width: '100%', boxSizing: 'border-box',
                background: '#111', border: '1px solid #222',
                borderRadius: 5, color: '#ddd',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 12, padding: '6px 10px', outline: 'none',
                cursor: 'pointer',
            }}
        >
            {children}
        </select>
    );
}

// ─── EventRow ────────────────────────────────────────────────────────────────
// Renders a single scheduled event in the list with a remove button.
function EventRow({ event, index, onRemove }) {
    const color = TYPE_COLOR[event.type];
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '6px 10px', borderRadius: 5,
            background: '#111', border: '1px solid #1a1a1a',
        }}>
            {/* type pill */}
            <span style={{
                padding: '1px 7px', borderRadius: 3,
                border: `1px solid ${color}55`, color, fontSize: 9,
                fontFamily: 'monospace', letterSpacing: '0.06em',
                textTransform: 'uppercase', flexShrink: 0,
            }}>
                {event.type}
            </span>

            {/* description */}
            <span style={{ flex: 1, fontSize: 11, color: '#888', fontFamily: 'monospace' }}>
                <span style={{ color: '#ccc' }}>{event.taskId}</span>
                <span style={{ color: '#333' }}> → </span>
                <span style={{ color: '#aaa' }}>{event.mutexId}</span>
                <span style={{ color: '#444' }}> @ t=</span>
                <span style={{ color: '#aaa' }}>{event.atTick}</span>
            </span>

            {/* remove */}
            <button
                type="button"
                onClick={() => onRemove(index)}
                style={{
                    background: 'none', border: 'none',
                    color: '#333', cursor: 'pointer', fontSize: 14,
                    padding: '0 2px', lineHeight: 1,
                    transition: 'color 0.12s',
                }}
                onMouseEnter={(e) => (e.target.style.color = '#ff4d6d')}
                onMouseLeave={(e) => (e.target.style.color = '#333')}
                title="Remove event"
            >
                ×
            </button>
        </div>
    );
}

// ─── AddEventForm ─────────────────────────────────────────────────────────────
// Inline form to add a new scheduled event.
function AddEventForm({ mutexId, tasks, onAdd }) {
    const [ev, setEv] = useState({ ...EMPTY_EVENT, mutexId });
    const [errors, setErrors] = useState({});

    function change(field, value) {
        const val = field === 'atTick' ? Number(value) : value;
        setEv((e) => ({ ...e, [field]: val }));
        const err = eventFieldError(field, val, tasks);
        setErrors((e) => ({ ...e, [field]: err }));
    }

    function handleAdd() {
        // validate
        const errs = {};
        for (const [f, v] of Object.entries(ev)) {
            const e = eventFieldError(f, v, tasks);
            if (e) errs[f] = e;
        }
        if (!ev.mutexId.trim()) errs.mutexId = 'required';
        setErrors(errs);
        if (Object.values(errs).some(Boolean)) return;
        onAdd({ ...ev });
        setEv({ ...EMPTY_EVENT, mutexId });
        setErrors({});
    }

    const color = TYPE_COLOR[ev.type];

    return (
        <div style={{
            display: 'flex', flexDirection: 'column', gap: 8,
            padding: '12px', borderRadius: 6,
            background: '#0d0d0d', border: '1px dashed #222',
        }}>
            <span style={{ fontSize: 10, color: '#444', letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                Add Event
            </span>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {/* type */}
                <div>
                    <Label>Type</Label>
                    <Select value={ev.type} onChange={(e) => change('type', e.target.value)}>
                        <option value="acquire">acquire</option>
                        <option value="release">release</option>
                    </Select>
                </div>

                {/* task */}
                <div>
                    <Label error={errors.taskId}>Task</Label>
                    {tasks.length > 0
                        ? <Select value={ev.taskId} onChange={(e) => change('taskId', e.target.value)}>
                            <option value="">— pick —</option>
                            {tasks.map((t) => (
                                <option key={t.id} value={t.id}>{t.id} (P{t.priority})</option>
                            ))}
                        </Select>
                        : <Input value={ev.taskId} error={errors.taskId}
                            placeholder="task ID"
                            onChange={(e) => change('taskId', e.target.value)} />
                    }
                </div>

                {/* mutex id (read-only if set) */}
                <div>
                    <Label>Mutex</Label>
                    <Input
                        value={ev.mutexId}
                        readOnly={!!mutexId}
                        placeholder="mutex ID"
                        onChange={(e) => change('mutexId', e.target.value)}
                        style={{
                            width: '100%', boxSizing: 'border-box',
                            background: mutexId ? '#0a0a0a' : '#111',
                            border: '1px solid #222', borderRadius: 5,
                            color: mutexId ? '#444' : '#ddd',
                            fontFamily: 'monospace', fontSize: 12,
                            padding: '6px 10px', outline: 'none',
                        }}
                    />
                </div>

                {/* at tick */}
                <div>
                    <Label hint="tick ≥ 0" error={errors.atTick}>At Tick</Label>
                    <Input
                        type="number" min={0}
                        value={ev.atTick}
                        error={errors.atTick}
                        onChange={(e) => change('atTick', e.target.value)}
                    />
                </div>
            </div>

            {/* preview + add button */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span style={{ flex: 1, fontSize: 10, color: '#333', fontFamily: 'monospace' }}>
                    <span style={{ color }}>{ev.type}</span>
                    {' '}{ev.taskId || '?'} → {ev.mutexId || '?'} @ t={ev.atTick}
                </span>
                <button
                    type="button"
                    onClick={handleAdd}
                    style={{
                        padding: '6px 16px', borderRadius: 4,
                        border: `1px solid ${color}55`,
                        background: color + '11', color,
                        fontFamily: 'monospace', fontSize: 11,
                        fontWeight: 700, cursor: 'pointer',
                        letterSpacing: '0.05em',
                    }}
                >
                    + ADD
                </button>
            </div>
        </div>
    );
}

// ─── MutexEditor ─────────────────────────────────────────────────────────────

/**
 * MutexEditor
 *
 * Props:
 *   editingMutex  object|null  — if set, pre-populates form for editing
 *   onDone        fn           — called after successful add/update or cancel
 */
export function MutexEditor({ editingMutex = null, onDone }) {
    const addMutex = useSimStore((s) => s.addMutex);
    const updateMutex = useSimStore((s) => s.updateMutex);
    const addScheduledEvent = useSimStore((s) => s.addScheduledEvent);
    const removeScheduledEvent = useSimStore((s) => s.removeScheduledEvent);
    const mutexes = useSimStore((s) => s.scenario.mutexes);
    const tasks = useSimStore((s) => s.scenario.tasks);
    const scheduledEvents = useSimStore((s) => s.scenario.scheduledEvents ?? []);

    const isEditing = !!editingMutex;
    const existingIds = mutexes.map((m) => m.id);

    const [form, setForm] = useState(editingMutex ?? EMPTY_MUTEX);
    const [errors, setErrors] = useState({});
    const [saved, setSaved] = useState(false);




    function handleChange(field, raw) {
        const value = field === 'id' ? raw : Number(raw);
        setForm((f) => ({ ...f, [field]: value }));
        const err = mutexFieldError(field, value, existingIds, editingMutex?.id);
        setErrors((e) => ({ ...e, [field]: err }));
        setSaved(false);
    }

    function validate() {
        const errs = {};
        for (const [field, value] of Object.entries(form)) {
            const e = mutexFieldError(field, value, existingIds, editingMutex?.id);
            if (e) errs[field] = e;
        }
        setErrors(errs);
        return Object.keys(errs).length === 0;
    }

    function handleSubmit() {
        if (!validate()) return;
        const mutex = { id: form.id.trim(), ceiling: form.ceiling };
        if (isEditing) updateMutex(editingMutex.id, mutex);
        else addMutex(mutex);
        setSaved(true);
        if (!isEditing) { setForm(EMPTY_MUTEX); setErrors({}); }
        onDone?.();
    }

    function handleReset() {
        setForm(editingMutex ?? EMPTY_MUTEX);
        setErrors({});
        setSaved(false);
        onDone?.();
    }

    function handleAddEvent(ev) {
        addScheduledEvent(ev);
    }

    function handleRemoveEvent(index) {
        // index into the full scheduledEvents array
        removeScheduledEvent(index);
    }

    const hasErrors = Object.values(errors).some(Boolean);

    // ceiling colour mirrors priority colours: lower number = higher urgency
    const ceilingColor =
        form.ceiling <= 2 ? '#00ff9d' :
            form.ceiling <= 4 ? '#ffcc00' :
                '#ff4d6d';

    return (
        <div style={{
            background: '#0d0d0d',
            border: `1px solid ${ceilingColor}33`,
            borderRadius: 8, padding: '18px 20px',
            display: 'flex', flexDirection: 'column', gap: 16,
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'border-color 0.2s',
        }}>

            {/* header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, letterSpacing: '0.1em', color: ceilingColor, textTransform: 'uppercase' }}>
                    {isEditing ? `Edit Mutex · ${editingMutex.id}` : '+ New Mutex'}
                </span>
                {saved && (
                    <span style={{ fontSize: 10, color: '#00ff9d', letterSpacing: '0.06em' }}>✓ saved</span>
                )}
            </div>

            {/* mutex ID + ceiling */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                    <Label hint="unique label, e.g. MX1" error={errors.id}>Mutex ID</Label>
                    <Input
                        value={form.id} maxLength={8} placeholder="e.g. MX1"
                        error={errors.id}
                        onChange={(e) => handleChange('id', e.target.value)}
                    />
                </div>
                <div>
                    <Label hint="lowest priority number of tasks that use this mutex" error={errors.ceiling}>
                        Ceiling
                    </Label>
                    <input
                        type="number" min={1} max={9}
                        value={form.ceiling}
                        onChange={(e) => handleChange('ceiling', e.target.value)}
                        style={{
                            width: '100%', boxSizing: 'border-box',
                            background: '#111',
                            border: `1px solid ${errors.ceiling ? '#ff4d6d' : ceilingColor + '44'}`,
                            borderRadius: 5, color: ceilingColor,
                            fontFamily: 'monospace', fontSize: 13,
                            padding: '6px 10px', outline: 'none', fontWeight: 700,
                        }}
                    />
                </div>
            </div>

            {/* ceiling explainer */}
            <div style={{
                padding: '8px 12px', background: '#111', borderRadius: 5,
                border: '1px solid #1a1a1a', fontSize: 10, color: '#444',
                lineHeight: 1.6,
            }}>
                <span style={{ color: '#555' }}>Ceiling rule: </span>
                set ceiling = the <span style={{ color: '#ffcc00' }}>lowest number</span> (highest urgency)
                among all tasks that will lock this mutex.
                {tasks.length > 0 && (
                    <span style={{ color: '#333' }}>
                        {' '}Current tasks: {tasks.map((t) => `${t.id}(P${t.priority})`).join(', ')}
                    </span>
                )}
            </div>

            {/* mutex preview */}
            <div style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '7px 12px', background: '#111',
                borderRadius: 5, border: '1px solid #1a1a1a',
            }}>
                <div style={{
                    padding: '2px 10px', borderRadius: 4,
                    border: `1px solid ${ceilingColor}`,
                    color: ceilingColor, fontSize: 12, fontWeight: 700,
                }}>
                    {form.id || '?'}
                </div>
                <span style={{ fontSize: 10, color: '#444' }}>
                    ceiling = {form.ceiling} · {form.id ? `${form.id} can only be locked by tasks with P ≤ ${form.ceiling}` : '—'}
                </span>
            </div>

            {/* action buttons */}
            <div style={{ display: 'flex', gap: 8 }}>
                <button
                    type="button" onClick={handleSubmit} disabled={hasErrors}
                    style={{
                        flex: 1, padding: '8px 0', borderRadius: 5, border: 'none',
                        background: hasErrors ? '#1a1a1a' : ceilingColor,
                        color: hasErrors ? '#333' : '#000',
                        fontFamily: 'monospace', fontSize: 12, fontWeight: 700,
                        letterSpacing: '0.06em', cursor: hasErrors ? 'not-allowed' : 'pointer',
                        transition: 'background 0.15s',
                    }}
                >
                    {isEditing ? 'UPDATE' : 'ADD MUTEX'}
                </button>
                <button
                    type="button" onClick={handleReset}
                    style={{
                        padding: '8px 14px', borderRadius: 5,
                        border: '1px solid #252525', background: 'transparent',
                        color: '#444', fontFamily: 'monospace', fontSize: 12, cursor: 'pointer',
                    }}
                >
                    {isEditing ? 'CANCEL' : 'RESET'}
                </button>
            </div>

            {/* ── divider ── */}
            <div style={{ borderTop: '1px solid #1a1a1a', paddingTop: 16 }}>
                <span style={{ fontSize: 10, letterSpacing: '0.08em', color: '#444', textTransform: 'uppercase' }}>
                    Scheduled Events
                </span>
            </div>

            {/* event list */}
            {scheduledEvents.length === 0 ? (
                <div style={{ fontSize: 11, color: '#2a2a2a', fontFamily: 'monospace', textAlign: 'center', padding: '8px 0' }}>
                    No events yet
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {scheduledEvents.map((ev, i) => (
                        <EventRow key={i} event={ev} index={i} onRemove={handleRemoveEvent} />
                    ))}
                </div>
            )}

            {/* add event form */}
            <AddEventForm
                mutexId={isEditing ? editingMutex.id : form.id.trim()}
                tasks={tasks}
                onAdd={handleAddEvent}
            />
        </div>
    );
}