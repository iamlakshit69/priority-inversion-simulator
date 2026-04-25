/**
 * useSimulation.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Drives the Gantt chart playback using requestAnimationFrame.
 * Reads isPlaying and speed from the store, advances the playhead each frame
 * based on elapsed real time — NOT one tick per frame (that would be too fast).
 *
 * TIMING MODEL:
 *   speed 1x  →  1 tick per 600ms
 *   speed 2x  →  1 tick per 300ms
 *   speed 4x  →  1 tick per 150ms
 *
 * USAGE:
 *   // Mount once near the top of the app (e.g. in App.jsx)
 *   import { useSimulation } from '../hooks/useSimulation';
 *   useSimulation();
 *
 *   // All playback state is in the store — components read from there.
 */

import { useEffect, useRef } from 'react';
import { useSimStore } from '../store/useSimStore.js';

const MS_PER_TICK_BASE = 600; // milliseconds per tick at speed 1x

export function useSimulation() {
    const isPlaying = useSimStore((s) => s.isPlaying);
    const speed = useSimStore((s) => s.speed);
    const _tickPlayhead = useSimStore((s) => s._tickPlayhead);

    // Refs so the rAF callback always has fresh values without re-registering
    const isPlayingRef = useRef(isPlaying);
    const speedRef = useRef(speed);
    const rafRef = useRef(null);
    const lastTickRef = useRef(null); // timestamp of the last tick advance

    // Keep refs in sync with store state
    useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
    useEffect(() => { speedRef.current = speed; }, [speed]);

    useEffect(() => {
        function loop(timestamp) {
            rafRef.current = requestAnimationFrame(loop);

            if (!isPlayingRef.current) {
                lastTickRef.current = null; // reset so next play starts cleanly
                return;
            }

            const msPerTick = MS_PER_TICK_BASE / speedRef.current;

            if (lastTickRef.current === null) {
                // First frame after play() — initialise the clock
                lastTickRef.current = timestamp;
                return;
            }

            const elapsed = timestamp - lastTickRef.current;

            if (elapsed >= msPerTick) {
                _tickPlayhead();
                // Advance by exactly msPerTick to avoid drift accumulation
                lastTickRef.current = timestamp - (elapsed % msPerTick);
            }
        }

        rafRef.current = requestAnimationFrame(loop);

        return () => {
            if (rafRef.current !== null) {
                cancelAnimationFrame(rafRef.current);
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Mount once — refs handle live values
}