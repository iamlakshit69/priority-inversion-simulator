// src/components/builder/TaskEditor.jsx
// Form to add or edit a single task.
// Fields: id (text), priority (1–9), arrivalTime (≥0), burstTime (≥1)
// Calls store.addTask() or store.updateTask(id, patch).

import { useState } from 'react';
import { useSimStore } from '../../store/useSimStore.js';

// ─── constants ────────────────────────────────────────────────────────────────
const PRIORITY_COLORS = {
    1: '#00ff9d',
    2: '#66ff99',
    3: '#ffcc00',
    4: '#ffaa00',
    5: '#ff8800',
    6: '#ff6644',
    7: '#ff4d6d',
    8: '#ff4d6d',
    9: '#ff4d6d',
};

const EMPTY_FORM = { id: '', priority: 1, arrivalTime: 0, burstTime: 4 };

// ─── helpers ─────────────────────────────────────────────────────────────────
function fieldError(field, value, existingIds, editingId) {
    if (field === 'id') {
        if (!value.trim()) return 'ID is required';
        if (!/^[A-Za-z0-9_-]+$/.test(value)) return 'Letters, numbers, _ - only';
        if (existingIds.includes(value.trim()) && value.trim() !== editingId)
            return 'ID already exists';
    }
    if (field === 'priority') {
        if (value < 1 || value > 9) return '1 – 9';
    }
    if (field === 'arrivalTime') {
        if (value < 0) return '≥ 0';
    }
    if (field === 'burstTime') {
        if (value < 1) return '≥ 1';
    }
    return null;
}

// ─── Field ────────────────────────────────────────────────────────────────────
function Field({ label, hint, error, children }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <label style={{
                    fontSize: 10,
                    letterSpacing: '0.08em',
                    color: '#555',
                    textTransform: 'uppercase',
                    fontFamily: "'JetBrains Mono', monospace",
                }}>
                    {label}
                </label>
                {hint && !error && (
                    <span style={{ fontSize: 9, color: '#333', fontFamily: 'monospace' }}>{hint}</span>
                )}
                {error && (
                    <span style={{ fontSize: 9, color: '#ff4d6d', fontFamily: 'monospace' }}>{error}</span>
                )}
            </div>
            {children}
        </div>
    );
}

// ─── input style helper ───────────────────────────────────────────────────────
function inputStyle(hasError, accentColor) {
    return {
        width: '100%',
        boxSizing: 'border-box',
        background: '#111',
        border: `1px solid ${hasError ? '#ff4d6d' : accentColor ? accentColor + '44' : '#252525'}`,
        borderRadius: 5,
        color: accentColor ?? '#eee',
        fontFamily: "'JetBrains Mono', 'Fira Mono', monospace",
        fontSize: 13,
        padding: '7px 10px',
        outline: 'none',
        transition: 'border-color 0.15s',
    };
}

// ─── PrioritySelector ────────────────────────────────────────────────────────
function PrioritySelector({ value, onChange }) {
    return (
        <div style={{ display: 'flex', gap: 4 }}>
            {Array.from({ length: 9 }, (_, i) => i + 1).map((p) => {
                const color = PRIORITY_COLORS[p];
                const active = value === p;
                return (
                    <button
                        key={p}
                        type="button"
                        onClick={() => onChange(p)}
                        title={p === 1 ? 'Highest urgency' : p === 9 ? 'Lowest urgency' : `Priority ${p}`}
                        style={{
                            flex: 1,
                            height: 30,
                            borderRadius: 4,
                            border: `1px solid ${active ? color : '#252525'}`,
                            background: active ? color + '22' : '#0d0d0d',
                            color: active ? color : '#333',
                            fontFamily: "'JetBrains Mono', monospace",
                            fontSize: 11,
                            fontWeight: active ? 700 : 400,
                            cursor: 'pointer',
                            transition: 'all 0.12s',
                            boxShadow: active ? `0 0 8px ${color}44` : 'none',
                        }}
                    >
                        {p}
                    </button>
                );
            })}
        </div>
    );
}

// ─── TaskEditor ───────────────────────────────────────────────────────────────

/**
 * TaskEditor
 *
 * Props:
 *   editingTask  object|null  — if set, pre-populates form for editing
 *   onDone       fn           — called after successful add/update or cancel
 */
export function TaskEditor({ editingTask = null, onDone }) {
    const addTask = useSimStore((s) => s.addTask);
    const updateTask = useSimStore((s) => s.updateTask);
    const tasks = useSimStore((s) => s.scenario.tasks);

    const existingIds = tasks.map((t) => t.id);
    const isEditing = !!editingTask;

    const [form, setForm] = useState(editingTask ?? EMPTY_FORM);
    const [errors, setErrors] = useState({});
    const [saved, setSaved] = useState(false);

    // ── field change ────────────────────────────────────────────────────────────
    function handleChange(field, raw) {
        const value = field === 'id' ? raw : Number(raw);
        setForm((f) => ({ ...f, [field]: value }));
        const err = fieldError(field, value, existingIds, editingTask?.id);
        setErrors((e) => ({ ...e, [field]: err }));
        setSaved(false);
    }

    // ── validate all ────────────────────────────────────────────────────────────
    function validate() {
        const newErrors = {};
        for (const [field, value] of Object.entries(form)) {
            const err = fieldError(field, value, existingIds, editingTask?.id);
            if (err) newErrors[field] = err;
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    }

    // ── submit ──────────────────────────────────────────────────────────────────
    function handleSubmit() {
        if (!validate()) return;
        const task = {
            id: form.id.trim(),
            priority: form.priority,
            arrivalTime: form.arrivalTime,
            burstTime: form.burstTime,
        };

        if (isEditing) {
            updateTask(editingTask.id, task);
        } else {
            addTask(task);
            setForm(EMPTY_FORM);
            setErrors({});
        }
        setSaved(true);
        onDone?.();
    }

    // ── reset ───────────────────────────────────────────────────────────────────
    function handleReset() {
        setForm(editingTask ?? EMPTY_FORM);
        setErrors({});
        setSaved(false);
        onDone?.();
    }

    const accentColor = PRIORITY_COLORS[form.priority] ?? '#00ff9d';
    const hasErrors = Object.values(errors).some(Boolean);

    return (
        <div style={{
            background: '#0d0d0d',
            border: `1px solid ${accentColor}33`,
            borderRadius: 8,
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            fontFamily: "'JetBrains Mono', monospace",
            transition: 'border-color 0.2s',
        }}>

            {/* header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{
                    fontSize: 11,
                    letterSpacing: '0.1em',
                    color: accentColor,
                    textTransform: 'uppercase',
                }}>
                    {isEditing ? `Edit Task · ${editingTask.id}` : '+ New Task'}
                </span>
                {saved && (
                    <span style={{ fontSize: 10, color: '#00ff9d', letterSpacing: '0.06em' }}>
                        ✓ saved
                    </span>
                )}
            </div>

            {/* task ID */}
            <Field label="Task ID" hint="unique label, e.g. H M L" error={errors.id}>
                <input
                    type="text"
                    value={form.id}
                    maxLength={8}
                    placeholder="e.g. H"
                    onChange={(e) => handleChange('id', e.target.value)}
                    style={inputStyle(!!errors.id, accentColor)}
                />
            </Field>

            {/* priority selector */}
            <Field
                label="Priority"
                hint="1 = highest urgency · 9 = lowest"
                error={errors.priority}
            >
                <PrioritySelector
                    value={form.priority}
                    onChange={(p) => handleChange('priority', p)}
                />
            </Field>

            {/* arrival + burst on same row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Field label="Arrival Time" hint="tick ≥ 0" error={errors.arrivalTime}>
                    <input
                        type="number"
                        value={form.arrivalTime}
                        min={0}
                        onChange={(e) => handleChange('arrivalTime', e.target.value)}
                        style={inputStyle(!!errors.arrivalTime, null)}
                    />
                </Field>
                <Field label="Burst Time" hint="ticks ≥ 1" error={errors.burstTime}>
                    <input
                        type="number"
                        value={form.burstTime}
                        min={1}
                        onChange={(e) => handleChange('burstTime', e.target.value)}
                        style={inputStyle(!!errors.burstTime, null)}
                    />
                </Field>
            </div>

            {/* task preview badge */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 12px',
                background: '#111',
                borderRadius: 5,
                border: '1px solid #1a1a1a',
            }}>
                <div style={{
                    padding: '2px 10px',
                    borderRadius: 4,
                    border: `1px solid ${accentColor}`,
                    color: accentColor,
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                }}>
                    {form.id || '?'}
                </div>
                <span style={{ fontSize: 10, color: '#444' }}>
                    P{form.priority} · arrives t={form.arrivalTime} · burst {form.burstTime}t
                </span>
            </div>

            {/* actions */}
            <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={hasErrors}
                    style={{
                        flex: 1,
                        padding: '8px 0',
                        borderRadius: 5,
                        border: 'none',
                        background: hasErrors ? '#1a1a1a' : accentColor,
                        color: hasErrors ? '#333' : '#000',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        cursor: hasErrors ? 'not-allowed' : 'pointer',
                        transition: 'background 0.15s, color 0.15s',
                    }}
                >
                    {isEditing ? 'UPDATE' : 'ADD TASK'}
                </button>
                <button
                    type="button"
                    onClick={handleReset}
                    style={{
                        padding: '8px 14px',
                        borderRadius: 5,
                        border: '1px solid #252525',
                        background: 'transparent',
                        color: '#444',
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: 12,
                        cursor: 'pointer',
                    }}
                >
                    {isEditing ? 'CANCEL' : 'RESET'}
                </button>
            </div>
        </div>
    );
}