import { useState } from 'react';
import { useSimulation } from './hooks/useSimulation.js';
import { useHistory } from './hooks/useHistory.js';
import { Toolbar } from './components/shared/Toolbar.jsx';
import { GanttChart } from './components/scheduler/GanttChart.jsx';
import { ScenarioBuilder } from './components/builder/ScenarioBuilder.jsx';
import { MetricsDashboard } from './components/analytics/MetricsDashboard.jsx';
import { ProtocolComparison } from './components/analytics/ProtocolComparison.jsx';
import './styles/theme.css';

const TABS = [
  { id: 'simulate', label: 'Simulate', icon: '▶' },
  { id: 'build', label: 'Build', icon: '⬡' },
  { id: 'analytics', label: 'Analytics', icon: '◈' },
];

export default function App() {
  useSimulation();   // mount rAF playback loop once
  useHistory();      // mount Ctrl+Z / Ctrl+Y keyboard shortcuts once

  const [tab, setTab] = useState('simulate');

  return (
    <div style={{
      background: '#0a0a0a',
      minHeight: '100vh',
      color: '#eee',
      fontFamily: 'var(--font-mono, "JetBrains Mono", "Fira Mono", monospace)',
    }}>

      {/* ── App header ── */}
      <header style={{
        borderBottom: '1px solid #1a1a1a',
        background: '#0a0a0a',
        position: 'sticky',
        top: 0,
        zIndex: 100,
      }}>
        {/* Title bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          height: '48px',
          borderBottom: '1px solid #111',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Logo mark */}
            <div style={{
              width: '22px',
              height: '22px',
              background: 'transparent',
              border: '2px solid #00ff9d',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              color: '#00ff9d',
              fontWeight: 700,
              flexShrink: 0,
            }}>P</div>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#ccc', letterSpacing: '0.03em' }}>
              Priority Inversion Simulator
            </span>
          </div>

          {/* Meta info */}
          <div style={{
            fontSize: '10px',
            color: '#333',
            letterSpacing: '0.06em',
            textAlign: 'right',
            lineHeight: 1.6,
          }}>
            <span style={{ color: '#2a2a2a' }}>OS CA2 · 2E046 · Lakshit Singh &amp; Alan Kumar</span>
          </div>
        </div>

        {/* Tab bar */}
        <nav style={{
          display: 'flex',
          gap: '0',
          padding: '0 20px',
          height: '40px',
          alignItems: 'stretch',
        }}>
          {TABS.map(({ id, label, icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: active ? '2px solid #00ff9d' : '2px solid transparent',
                  color: active ? '#00ff9d' : '#555',
                  padding: '0 18px',
                  fontSize: '12px',
                  fontWeight: active ? 700 : 400,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  letterSpacing: '0.05em',
                  transition: 'color 0.15s',
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ fontSize: '10px', opacity: active ? 1 : 0.5 }}>{icon}</span>
                {label.toUpperCase()}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ── Tab content ── */}
      <main>
        {/* Simulate tab: Toolbar + GanttChart */}
        <div style={{ display: tab === 'simulate' ? 'block' : 'none' }}>
          <Toolbar />
          <GanttChart />
        </div>

        {/* Build tab: ScenarioBuilder */}
        {tab === 'build' && <ScenarioBuilder />}

        {/* Analytics tab: MetricsDashboard + ProtocolComparison */}
        {tab === 'analytics' && (
          <div>
            <MetricsDashboard />
            <div style={{ height: '1px', background: '#111' }} />
            <ProtocolComparison />
          </div>
        )}
      </main>

      {/* ── Footer ── */}
      <footer style={{
        borderTop: '1px solid #111',
        padding: '10px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontSize: '10px',
        color: '#2a2a2a',
        fontFamily: 'inherit',
      }}>
        <span>Priority Inversion Simulator · OS Project CA2 · Section 2E046</span>
        <span style={{ display: 'flex', gap: '16px' }}>
          <KbShortcut keys={['Ctrl', 'Z']} label="undo" />
          <KbShortcut keys={['Ctrl', 'Y']} label="redo" />
          <KbShortcut keys={['←', '→']} label="step" />
        </span>
      </footer>
    </div>
  );
}

function KbShortcut({ keys, label }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
      {keys.map((k, i) => (
        <span key={i} style={{
          background: '#111',
          border: '1px solid #1e1e1e',
          borderRadius: '3px',
          padding: '1px 5px',
          fontSize: '9px',
          color: '#333',
          fontFamily: 'inherit',
        }}>{k}</span>
      ))}
      <span style={{ color: '#222', marginLeft: '2px' }}>{label}</span>
    </span>
  );
}