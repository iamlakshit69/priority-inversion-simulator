/**
 * Toolbar.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Main playback + control bar for the simulator.
 * Sits above the Gantt chart on the Simulate tab.
 *
 * FEATURES:
 *   ▶ Run Simulation    — triggers store.runSimulation()
 *   ◀◀ / ▶▶ Step       — stepBack / stepForward one tick
 *   ⏵ / ⏸ Play/Pause   — store.play() / store.pause()
 *   ⏹ Reset            — store.reset()
 *   Speed selector      — 1x / 2x / 4x
 *   Protocol toggle     — NONE / PIP / PCP (highlighted by current selection)
 *   Undo / Redo         — from useHistory hook
 *   Tick counter        — "tick 12 / 34"
 *   Inversion badge     — flashes red when an inversion is active at playhead
 */

import { useSimStore } from '../../store/useSimStore.js';
import { useHistory } from '../../hooks/useHistory.js';
import { PROTOCOL } from '../../engine/protocols.js';
import { clsx } from 'clsx';

const SPEEDS = [1, 2, 4];
const PROTOCOLS = [
    { value: PROTOCOL.NONE, label: 'NONE', tip: 'No protocol — inversion can occur' },
    { value: PROTOCOL.PIP, label: 'PIP', tip: 'Priority Inheritance Protocol' },
    { value: PROTOCOL.PCP, label: 'PCP', tip: 'Priority Ceiling Protocol' },
];

export function Toolbar() {
    const scenario = useSimStore((s) => s.scenario);
    const history = useSimStore((s) => s.history);
    const playhead = useSimStore((s) => s.playhead);
    const isPlaying = useSimStore((s) => s.isPlaying);
    const speed = useSimStore((s) => s.speed);
    const hasRun = useSimStore((s) => s.hasRun);
    const error = useSimStore((s) => s.error);
    const isInvActive = useSimStore((s) =>
        s.anomalies.inversions.some(
            (inv) => s.playhead >= inv.startTick && (inv.endTick === null || s.playhead < inv.endTick)
        )
    );

    const runSimulation = useSimStore((s) => s.runSimulation);
    const play = useSimStore((s) => s.play);
    const pause = useSimStore((s) => s.pause);
    const stepForward = useSimStore((s) => s.stepForward);
    const stepBack = useSimStore((s) => s.stepBack);
    const reset = useSimStore((s) => s.reset);
    const setSpeed = useSimStore((s) => s.setSpeed);
    const setProtocol = useSimStore((s) => s.setProtocol);

    const { canUndo, canRedo, undo, redo } = useHistory();

    const totalTicks = history.length;
    const atEnd = playhead >= totalTicks - 1;
    const canStep = hasRun && totalTicks > 0;

    return (
        <>
            <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&display=swap');

        .toolbar {
          display:          flex;
          align-items:      center;
          gap:              8px;
          padding:          10px 16px;
          background:       #0d0d0d;
          border-bottom:    1.5px solid #1e1e1e;
          flex-wrap:        wrap;
          font-family:      'JetBrains Mono', monospace;
          position:         relative;
          overflow:         hidden;
        }

        /* subtle scanline texture */
        .toolbar::before {
          content:    '';
          position:   absolute;
          inset:      0;
          background: repeating-linear-gradient(
            0deg,
            transparent,
            transparent 2px,
            rgba(255,255,255,0.012) 2px,
            rgba(255,255,255,0.012) 4px
          );
          pointer-events: none;
        }

        .toolbar__divider {
          width:        1px;
          height:       24px;
          background:   #2a2a2a;
          flex-shrink:  0;
        }

        /* ── Buttons ── */
        .tb-btn {
          display:         inline-flex;
          align-items:     center;
          gap:             5px;
          padding:         5px 10px;
          background:      transparent;
          border:          1.5px solid #2a2a2a;
          border-radius:   3px;
          color:           #888;
          font-family:     inherit;
          font-size:       11px;
          font-weight:     600;
          letter-spacing:  0.06em;
          cursor:          pointer;
          transition:      color 0.15s, border-color 0.15s, background 0.15s;
          white-space:     nowrap;
        }
        .tb-btn:hover:not(:disabled) {
          color:         #eee;
          border-color:  #444;
        }
        .tb-btn:active:not(:disabled) {
          background: #1a1a1a;
        }
        .tb-btn:disabled {
          opacity: 0.3;
          cursor:  not-allowed;
        }

        /* run button — accent green */
        .tb-btn--run {
          color:        #00ff9d;
          border-color: #00ff9d44;
        }
        .tb-btn--run:hover:not(:disabled) {
          background:   #00ff9d18;
          border-color: #00ff9d;
          color:        #00ff9d;
        }

        /* play/pause — accent */
        .tb-btn--play {
          color:        #80dfff;
          border-color: #80dfff44;
        }
        .tb-btn--play:hover:not(:disabled) {
          background:   #80dfff18;
          border-color: #80dfff;
        }

        /* danger / reset */
        .tb-btn--reset:hover:not(:disabled) {
          color:        #ff6b6b;
          border-color: #ff6b6b66;
        }

        /* ── Protocol toggle group ── */
        .protocol-group {
          display:      flex;
          gap:          0;
          border:       1.5px solid #2a2a2a;
          border-radius: 3px;
          overflow:     hidden;
        }
        .protocol-btn {
          padding:        4px 10px;
          background:     transparent;
          border:         none;
          border-right:   1.5px solid #2a2a2a;
          color:          #555;
          font-family:    inherit;
          font-size:      11px;
          font-weight:    700;
          letter-spacing: 0.08em;
          cursor:         pointer;
          transition:     color 0.15s, background 0.15s;
        }
        .protocol-btn:last-child { border-right: none; }
        .protocol-btn:hover:not(.active) {
          color:      #aaa;
          background: #1a1a1a;
        }
        .protocol-btn.active.none {
          color:       #ff4d6d;
          background:  #ff4d6d14;
        }
        .protocol-btn.active.pip {
          color:       #ffcc00;
          background:  #ffcc0014;
        }
        .protocol-btn.active.pcp {
          color:       #00ff9d;
          background:  #00ff9d14;
        }

        /* ── Speed selector ── */
        .speed-group {
          display:      flex;
          gap:          0;
          border:       1.5px solid #2a2a2a;
          border-radius: 3px;
          overflow:     hidden;
        }
        .speed-btn {
          padding:        4px 8px;
          background:     transparent;
          border:         none;
          border-right:   1.5px solid #2a2a2a;
          color:          #555;
          font-family:    inherit;
          font-size:      11px;
          font-weight:    700;
          cursor:         pointer;
          transition:     color 0.15s, background 0.15s;
        }
        .speed-btn:last-child { border-right: none; }
        .speed-btn.active {
          color:       #80dfff;
          background:  #80dfff14;
        }

        /* ── Tick counter ── */
        .tick-counter {
          font-size:      11px;
          color:          #555;
          letter-spacing: 0.05em;
          white-space:    nowrap;
        }
        .tick-counter span {
          color: #888;
        }

        /* ── Inversion alert ── */
        @keyframes inv-flash {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        .inv-alert {
          display:         inline-flex;
          align-items:     center;
          gap:             5px;
          padding:         3px 9px;
          border:          1.5px solid #ff4d6d;
          border-radius:   3px;
          color:           #ff4d6d;
          font-size:       10px;
          font-weight:     700;
          letter-spacing:  0.1em;
          animation:       inv-flash 0.8s ease-in-out infinite;
          background:      #ff4d6d10;
        }
        .inv-dot {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #ff4d6d;
        }

        /* ── Error strip ── */
        .toolbar__error {
          width:       100%;
          font-size:   10px;
          color:       #ff4d6d;
          padding-top: 4px;
          letter-spacing: 0.04em;
        }

        /* ── Label ── */
        .tb-label {
          font-size:      10px;
          color:          #444;
          letter-spacing: 0.1em;
          text-transform: uppercase;
        }
      `}</style>

            <div className="toolbar">

                {/* ── Run button ─────────────────────────────────── */}
                <button
                    className="tb-btn tb-btn--run"
                    onClick={runSimulation}
                    title="Run full simulation (re-runs on any scenario change)"
                >
                    ⚡ RUN
                </button>

                <div className="toolbar__divider" />

                {/* ── Undo / Redo ────────────────────────────────── */}
                <button
                    className="tb-btn"
                    onClick={undo}
                    disabled={!canUndo}
                    title="Undo last scenario change (Ctrl+Z)"
                >
                    ↩ UNDO
                </button>
                <button
                    className="tb-btn"
                    onClick={redo}
                    disabled={!canRedo}
                    title="Redo (Ctrl+Y)"
                >
                    REDO ↪
                </button>

                <div className="toolbar__divider" />

                {/* ── Protocol toggle ─────────────────────────────── */}
                <span className="tb-label">PROTOCOL</span>
                <div className="protocol-group" role="group" aria-label="Protocol selector">
                    {PROTOCOLS.map(({ value, label, tip }) => {
                        const isActive = scenario.protocol === value;
                        const cls = label.toLowerCase();
                        return (
                            <button
                                key={value}
                                className={clsx('protocol-btn', cls, isActive && 'active')}
                                onClick={() => setProtocol(value)}
                                title={tip}
                            >
                                {label}
                            </button>
                        );
                    })}
                </div>

                <div className="toolbar__divider" />

                {/* ── Playback controls ───────────────────────────── */}
                <button
                    className="tb-btn"
                    onClick={stepBack}
                    disabled={!canStep || playhead <= 0}
                    title="Step back one tick (←)"
                >
                    ◀ STEP
                </button>

                <button
                    className={clsx('tb-btn tb-btn--play')}
                    onClick={isPlaying ? pause : play}
                    disabled={!canStep || (!isPlaying && atEnd)}
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                >
                    {isPlaying ? '⏸ PAUSE' : '▶ PLAY'}
                </button>

                <button
                    className="tb-btn"
                    onClick={stepForward}
                    disabled={!canStep || atEnd}
                    title="Step forward one tick (→)"
                >
                    STEP ▶
                </button>

                <button
                    className="tb-btn tb-btn--reset"
                    onClick={reset}
                    disabled={!canStep}
                    title="Reset playhead to tick 0"
                >
                    ⏹ RESET
                </button>

                <div className="toolbar__divider" />

                {/* ── Speed ───────────────────────────────────────── */}
                <span className="tb-label">SPEED</span>
                <div className="speed-group" role="group" aria-label="Playback speed">
                    {SPEEDS.map((s) => (
                        <button
                            key={s}
                            className={clsx('speed-btn', speed === s && 'active')}
                            onClick={() => setSpeed(s)}
                            title={`${s}x speed`}
                        >
                            {s}×
                        </button>
                    ))}
                </div>

                <div className="toolbar__divider" />

                {/* ── Tick counter ─────────────────────────────────── */}
                {hasRun && totalTicks > 0 && (
                    <div className="tick-counter">
                        TICK <span>{playhead}</span> / <span>{totalTicks - 1}</span>
                    </div>
                )}

                {/* ── Inversion alert ──────────────────────────────── */}
                {isInvActive && (
                    <div className="inv-alert" title="Priority inversion active at this tick">
                        <span className="inv-dot" />
                        INVERSION ACTIVE
                    </div>
                )}

                {/* ── Error ────────────────────────────────────────── */}
                {error && (
                    <div className="toolbar__error">⚠ {error}</div>
                )}

            </div>
        </>
    );
}