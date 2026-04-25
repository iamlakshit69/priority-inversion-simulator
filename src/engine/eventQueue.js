/**
 * eventQueue.js
 * Min-heap priority queue — the backbone of the discrete-event scheduler.
 * Lower priority number = higher urgency (priority 1 beats priority 3).
 * Ties broken by arrivalTime, then by insertion order (FIFO).
 */

export class EventQueue {
    constructor() {
        this._heap = [];
        this._counter = 0; // insertion-order tiebreaker
    }

    get size() {
        return this._heap.length;
    }

    isEmpty() {
        return this._heap.length === 0;
    }

    /**
     * Insert a task snapshot into the queue.
     * @param {object} task - must have { id, priority, arrivalTime, effectivePriority? }
     */
    push(task) {
        const node = {
            ...task,
            effectivePriority: task.effectivePriority ?? task.priority,
            _seq: this._counter++,
        };
        this._heap.push(node);
        this._bubbleUp(this._heap.length - 1);
    }

    /**
     * Remove and return the highest-urgency task.
     */
    pop() {
        if (this.isEmpty()) return null;
        const top = this._heap[0];
        const last = this._heap.pop();
        if (this._heap.length > 0) {
            this._heap[0] = last;
            this._siftDown(0);
        }
        return top;
    }

    /**
     * Peek without removing.
     */
    peek() {
        return this._heap[0] ?? null;
    }

    /**
     * Update a task's effectivePriority in-place (needed for PIP boosts).
     * O(n) find + O(log n) reheap — acceptable for small task counts.
     */
    updatePriority(taskId, newEffectivePriority) {
        const idx = this._heap.findIndex((n) => n.id === taskId);
        if (idx === -1) return false;
        this._heap[idx] = { ...this._heap[idx], effectivePriority: newEffectivePriority };
        // Reheap both directions — we don't know if it went up or down
        this._bubbleUp(idx);
        this._siftDown(this._heap.findIndex((n) => n.id === taskId));
        return true;
    }

    /**
     * Remove a specific task by id (e.g. when it acquires a mutex and leaves the ready queue).
     */
    remove(taskId) {
        const idx = this._heap.findIndex((n) => n.id === taskId);
        if (idx === -1) return false;
        const last = this._heap.pop();
        if (idx < this._heap.length) {
            this._heap[idx] = last;
            this._bubbleUp(idx);
            this._siftDown(this._heap.findIndex((n) => n.id === last.id));
        }
        return true;
    }

    /**
     * Return a sorted snapshot (does NOT mutate the heap).
     */
    toSortedArray() {
        return [...this._heap].sort((a, b) => this._cmp(a, b));
    }

    // ─── internal ────────────────────────────────────────────────────────────────

    _cmp(a, b) {
        // Lower effectivePriority number wins
        if (a.effectivePriority !== b.effectivePriority)
            return a.effectivePriority - b.effectivePriority;
        // Earlier arrival wins
        if (a.arrivalTime !== b.arrivalTime)
            return a.arrivalTime - b.arrivalTime;
        // Insertion order (FIFO)
        return a._seq - b._seq;
    }

    _parent(i) { return Math.floor((i - 1) / 2); }
    _left(i) { return 2 * i + 1; }
    _right(i) { return 2 * i + 2; }

    _swap(i, j) {
        [this._heap[i], this._heap[j]] = [this._heap[j], this._heap[i]];
    }

    _bubbleUp(i) {
        while (i > 0) {
            const p = this._parent(i);
            if (this._cmp(this._heap[i], this._heap[p]) < 0) {
                this._swap(i, p);
                i = p;
            } else break;
        }
    }

    _siftDown(i) {
        const n = this._heap.length;
        while (true) {
            let smallest = i;
            const l = this._left(i);
            const r = this._right(i);
            if (l < n && this._cmp(this._heap[l], this._heap[smallest]) < 0) smallest = l;
            if (r < n && this._cmp(this._heap[r], this._heap[smallest]) < 0) smallest = r;
            if (smallest !== i) { this._swap(i, smallest); i = smallest; }
            else break;
        }
    }
}