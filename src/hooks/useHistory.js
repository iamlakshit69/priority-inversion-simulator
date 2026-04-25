/**
 * useHistory.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Exposes undo/redo state and wires up Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z
 * keyboard shortcuts globally.
 *
 * USAGE:
 *   // Mount once near the top of the app (e.g. in App.jsx)
 *   import { useHistory } from '../hooks/useHistory';
 *   useHistory();
 *
 *   // Or use the returned values to drive Toolbar buttons:
 *   const { canUndo, canRedo, undo, redo } = useHistory();
 */

import { useEffect } from 'react';
import { useSimStore } from '../store/useSimStore.js';

export function useHistory() {
    const undo = useSimStore((s) => s.undo);
    const redo = useSimStore((s) => s.redo);
    const stepBack = useSimStore((s) => s.stepBack);
    const stepForward = useSimStore((s) => s.stepForward);
    const canUndo = useSimStore((s) => s.undoStack.length > 0);
    const canRedo = useSimStore((s) => s.redoStack.length > 0);

    useEffect(() => {
        function handleKeyDown(e) {
            const ctrl = e.ctrlKey || e.metaKey; // support Mac ⌘

            // Ctrl+Z / Ctrl+Y — undo/redo scenario changes
            if (ctrl) {
                if (e.key === 'z' && !e.shiftKey) {
                    e.preventDefault();
                    undo();
                } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
                    e.preventDefault();
                    redo();
                }
                return;
            }

            // ← / → — step playhead back/forward (only when not in an input)
            const tag = e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                stepBack();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                stepForward();
            }
        }

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo, stepBack, stepForward]);

    return { canUndo, canRedo, undo, redo };
}