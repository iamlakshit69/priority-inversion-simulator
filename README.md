<p align="center">
  <img src="docs/images/banner.png" alt="Priority Inversion Simulator" width="100%" />
</p>

<p align="center">
  <strong>Visualize, understand, and solve real-time scheduling bugs</strong>
</p>

<p align="center">
  <a href="#-features"><img src="https://img.shields.io/badge/Features-00ff9d?style=for-the-badge&logo=checkmarx&logoColor=black" alt="Features" /></a>
  <a href="#-quick-start"><img src="https://img.shields.io/badge/Quick_Start-ffcc00?style=for-the-badge&logo=rocket&logoColor=black" alt="Quick Start" /></a>
  <a href="#-how-it-works"><img src="https://img.shields.io/badge/How_It_Works-ff4d6d?style=for-the-badge&logo=bookstack&logoColor=white" alt="How It Works" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Zustand-5-443e38?style=flat-square&logo=npm&logoColor=white" alt="Zustand" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="License" />
</p>

---

## 🧠 What is Priority Inversion?

> **The bug that crashed NASA's Mars Pathfinder in 1997.**

Priority inversion occurs when a **high-priority task** is blocked by a **low-priority task** holding a shared resource (mutex), while **medium-priority tasks** run freely — effectively inverting the priority order. This simulator lets you **see it happen in real-time** and compare the protocols designed to prevent it.

---

## ✨ Features

<table>
<tr>
<td width="50%">

### 🎯 Simulation Engine
- **Discrete-event scheduler** with preemptive priority scheduling
- **Three protocols**: NONE, PIP (Priority Inheritance), PCP (Priority Ceiling)
- Mutex acquire/release with blocking & wait queues
- Automatic anomaly detection for inversion windows

</td>
<td width="50%">

### 📊 Visual Analytics
- **Gantt chart** with tick-by-tick playback & animated playhead
- **Inversion highlighting** with severity classification
- **Protocol comparison** dashboard — NONE vs PIP vs PCP side-by-side
- Waiting time & turnaround charts with per-task breakdowns

</td>
</tr>
<tr>
<td>

### 🛠️ Scenario Builder
- Add/edit/delete tasks with priority (1–9), arrival & burst times
- Configure mutexes with ceiling priorities
- Schedule acquire/release events at specific ticks
- **5 built-in presets** including the Mars Pathfinder scenario

</td>
<td>

### ⌨️ Power User Controls
- **▶ Play / ⏸ Pause** — automatic tick-by-tick playback
- **← → Arrow keys** — step forward/backward
- **Ctrl+Z / Ctrl+Y** — undo/redo scenario changes
- Live protocol switching with instant re-simulation

</td>
</tr>
</table>

---

## 📸 Screenshots

<p align="center">
  <img src="docs/images/gantt-preview.png" alt="Gantt Chart Visualization" width="80%" />
  <br />
  <em>Gantt chart with priority inversion zone highlighted in red</em>
</p>

<p align="center">
  <img src="docs/images/analytics-preview.png" alt="Analytics Dashboard" width="80%" />
  <br />
  <em>Analytics dashboard comparing NONE, PIP, and PCP protocols</em>
</p>

---

## 🚀 Quick Start

```bash
# Clone the repo
git clone https://github.com/iamlakshit69/priority-inversion-simulator.git
cd priority-inversion-simulator

# Install dependencies
npm install

# Start the dev server
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## 🔬 How It Works

### The Three Protocols

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                 │
│  NONE        No protection. Priority inversion runs wild.       │
│  ────        H blocks on mutex → M preempts L → H starves.     │
│              ⚠️  This is the bug.                                │
│                                                                 │
│  PIP         Priority Inheritance Protocol.                     │
│  ───         When H blocks, L inherits H's priority.            │
│              L can't be preempted by M → bounded inversion.     │
│              ✅ Prevents unbounded inversion.                    │
│              ❌ Cannot prevent deadlock.                         │
│                                                                 │
│  PCP         Priority Ceiling Protocol.                         │
│  ───         Each mutex has a ceiling = highest priority user.   │
│              Task can only lock if priority > all ceilings.      │
│              ✅ Prevents both inversion AND deadlock.            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Architecture

```
src/
├── engine/                  # Pure JS simulation engine (framework-agnostic)
│   ├── scheduler.js         # Discrete-event simulation core
│   ├── protocols.js         # NONE / PIP / PCP implementations
│   ├── eventQueue.js        # Min-heap priority queue
│   └── anomalyDetector.js   # Post-processing inversion detection
│
├── store/
│   └── useSimStore.js       # Zustand global state + undo/redo
│
├── components/
│   ├── scheduler/           # Gantt chart + task timeline
│   ├── builder/             # Scenario editor (tasks, mutexes, events)
│   ├── analytics/           # Metrics dashboard + protocol comparison
│   └── shared/              # Toolbar, badges, reusable UI
│
├── hooks/                   # useSimulation, useHistory
├── presets/                  # Built-in scenarios (Mars Pathfinder, etc.)
└── styles/                  # Dark theme CSS variables + animations
```

---

## 📦 Built-in Scenarios

| Scenario | Description |
|----------|-------------|
| 🚀 **Mars Pathfinder 1997** | The classic bug — H, M, L tasks with a shared mutex |
| 🔄 **Transitive Inversion** | Chain of 4 tasks with cascading priority inversion |
| 🔒 **Deadlock (2 Mutexes)** | Two tasks locking mutexes in opposite order |
| ⚡ **No Contention** | Baseline — tasks with no shared resources |
| 🧪 **PCP Showcase** | Demonstrates how PCP prevents all inversions |

---

## 🛠️ Tech Stack

| Technology | Purpose |
|-----------|---------|
| **React 19** | Component UI with hooks |
| **Vite 8** | Build tooling & dev server |
| **Zustand** | Lightweight global state management |
| **Recharts** | Bar charts for analytics |
| **Pure JS Engine** | Framework-agnostic simulation core |

---

## 📝 Usage Guide

1. **Build** — Go to the Build tab. Add tasks (H, M, L with priorities 1-3), add mutexes, and schedule acquire/release events. Or just load a preset.

2. **Simulate** — Switch to the Simulate tab. Select a protocol (NONE/PIP/PCP) and hit ⚡ RUN. Watch the Gantt chart build tick by tick, or use Step controls.

3. **Analyze** — Check the Analytics tab for side-by-side protocol comparison with waiting time charts and inversion counts.

---

## 📄 License

MIT — use it for your OS course, your research, or your next Mars rover. 🚀

---

<p align="center">
  <sub>Built for <strong>CSE316 — Operating Systems</strong></sub>
  <br />
  <sub>Made with 🖤 and a healthy fear of priority inversion</sub>
</p>
