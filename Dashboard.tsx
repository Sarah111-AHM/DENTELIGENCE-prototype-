'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';

// Dynamically import STLViewer (WebGL — client only)
const STLViewer = dynamic(() => import('./STLViewer'), { ssr: false });

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_PATIENT = {
  id:        'PT-2024-0841',
  name:      'Rania Al-Masri',
  dob:       '1988-03-14',
  lastScan:  '2025-06-12',
  dentist:   'Dr. Khalid Nasser',
  status:    'Review Needed',
};

const MOCK_ANNOTATIONS = [
  { id: 'a1', position: [0.4,  0.3, 0.6] as [number,number,number], label: 'Mesial caries — #14',   severity: 'high'   as const, type: 'caries'          as const },
  { id: 'a2', position: [-0.5, 0.1, 0.4] as [number,number,number], label: 'Early interproximal',   severity: 'low'    as const, type: 'caries'          as const },
  { id: 'a3', position: [0.1, -0.4, 0.5] as [number,number,number], label: 'Grade II resorption',   severity: 'medium' as const, type: 'bone_resorption'  as const },
];

const MOCK_FINDINGS = [
  { region: 'Upper Left Quadrant', finding: 'Caries — Mesial Surface', tooth: '#14', confidence: 94, severity: 'high'   },
  { region: 'Lower Right Quadrant', finding: 'Bone Resorption Grade II', tooth: '#30', confidence: 87, severity: 'medium' },
  { region: 'Upper Right Quadrant', finding: 'Early Interproximal Lesion', tooth: '#4',  confidence: 72, severity: 'low'    },
];

const STATS = [
  { label: 'Scans Analysed', value: '1,248', delta: '+12%' },
  { label: 'Pathologies Found', value: '3,491', delta: '+8%'  },
  { label: 'Avg. Confidence',  value: '91.4%', delta: '+2%'  },
  { label: 'Cases Pending',    value: '17',    delta: '−3'   },
];

// ─── Severity badge ───────────────────────────────────────────────────────────

function SeverityBadge({ sev }: { sev: string }) {
  const map: Record<string, string> = {
    high:   'bg-crimson-500/10 text-crimson-500 border-crimson-500/20',
    medium: 'bg-amber-100 text-amber-700 border-amber-200',
    low:    'bg-butter-200 text-butter-500 border-butter-300',
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-academic border text-xs font-sans font-medium capitalize ${map[sev] ?? ''}`}>
      {sev}
    </span>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, delta }: { label: string; value: string; delta: string }) {
  const positive = delta.startsWith('+');
  return (
    <div className="bg-ivory border border-butter-200 rounded-panel p-5 shadow-card">
      <p className="text-xs font-sans font-medium text-slate-dental/50 uppercase tracking-widest mb-2">{label}</p>
      <p className="font-display text-display-md text-slate-dental leading-none mb-1">{value}</p>
      <p className={`text-xs font-sans font-medium ${positive ? 'text-emerald-600' : 'text-crimson-500'}`}>
        {delta} <span className="text-slate-dental/30 font-normal">vs last month</span>
      </p>
    </div>
  );
}

// ─── Nav Item ─────────────────────────────────────────────────────────────────

function NavItem({ icon, label, active = false }: { icon: string; label: string; active?: boolean }) {
  return (
    <button className={`flex items-center gap-3 w-full px-4 py-2.5 rounded-academic text-sm font-sans transition-all duration-150 ${
      active
        ? 'bg-crimson-500 text-white font-medium'
        : 'text-slate-dental/60 hover:text-slate-dental hover:bg-butter-200'
    }`}>
      <span className="text-base">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<'3d' | 'findings'>('3d');

  return (
    <div className="min-h-screen bg-butter-100 font-sans text-slate-dental flex">

      {/* ── Sidebar ── */}
      <aside className="w-60 min-h-screen bg-ivory border-r border-butter-200 flex flex-col py-6 px-3 flex-shrink-0">
        {/* Logo */}
        <div className="px-4 mb-8">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-7 h-7 rounded-academic bg-crimson-500 flex items-center justify-center">
              <span className="text-white text-xs font-serif font-bold">Δ</span>
            </div>
            <span className="font-display text-lg text-slate-dental font-semibold tracking-tight">DentaAI</span>
          </div>
          <p className="text-xs text-slate-dental/40 font-sans pl-9 tracking-wide">Diagnostic Suite v2.0</p>
        </div>

        {/* Navigation */}
        <nav className="flex flex-col gap-1 flex-1">
          <p className="text-xs font-medium text-slate-dental/30 uppercase tracking-widest px-4 mb-2">Workspace</p>
          <NavItem icon="⬡" label="Dashboard"    active />
          <NavItem icon="◎" label="3D Analysis"  />
          <NavItem icon="⊞" label="Patient Files" />
          <NavItem icon="◈" label="Reports"       />

          <p className="text-xs font-medium text-slate-dental/30 uppercase tracking-widest px-4 mb-2 mt-6">AI Engine</p>
          <NavItem icon="⟠" label="Model Training" />
          <NavItem icon="⊛" label="Synthetic Data"  />
          <NavItem icon="⊕" label="Evaluation"      />
        </nav>

        {/* User */}
        <div className="border-t border-butter-200 pt-4 px-4">
          <p className="text-xs font-medium text-slate-dental">{MOCK_PATIENT.dentist}</p>
          <p className="text-xs text-slate-dental/40">Oral Radiology</p>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <main className="flex-1 overflow-auto">

        {/* Header */}
        <header className="sticky top-0 z-20 bg-butter-100/80 backdrop-blur-md border-b border-butter-200 px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="font-display text-xl text-slate-dental font-semibold">Case Review</h1>
            <p className="text-xs text-slate-dental/50 font-sans mt-0.5">
              Patient ID: <span className="font-mono">{MOCK_PATIENT.id}</span> · {MOCK_PATIENT.name}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-crimson-500/10 text-crimson-500 text-xs font-sans font-medium rounded-academic border border-crimson-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-crimson-500 animate-pulse" />
              {MOCK_PATIENT.status}
            </span>
            <button className="px-4 py-2 bg-crimson-500 hover:bg-crimson-600 text-white text-sm font-sans font-medium rounded-academic transition-colors duration-150 shadow-sm">
              Generate Report
            </button>
          </div>
        </header>

        <div className="p-8 space-y-8">

          {/* Stats Row */}
          <section>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {STATS.map(s => <StatCard key={s.label} {...s} />)}
            </div>
          </section>

          {/* Patient Info Bar */}
          <section className="bg-ivory border border-butter-200 rounded-panel px-6 py-4 shadow-card flex flex-wrap gap-6">
            {[
              ['Patient',      MOCK_PATIENT.name],
              ['Date of Birth', MOCK_PATIENT.dob],
              ['Last Scan',     MOCK_PATIENT.lastScan],
              ['Clinician',     MOCK_PATIENT.dentist],
            ].map(([label, val]) => (
              <div key={label}>
                <p className="text-xs text-slate-dental/40 font-sans uppercase tracking-widest mb-0.5">{label}</p>
                <p className="text-sm font-sans font-medium text-slate-dental">{val}</p>
              </div>
            ))}
          </section>

          {/* Tab Switch */}
          <div className="flex gap-1 border-b border-butter-200 pb-0">
            {(['3d', 'findings'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-2.5 text-sm font-sans font-medium capitalize border-b-2 transition-all duration-150 -mb-px ${
                  activeTab === tab
                    ? 'border-crimson-500 text-crimson-500'
                    : 'border-transparent text-slate-dental/50 hover:text-slate-dental'
                }`}
              >
                {tab === '3d' ? '3D Mesh Viewer' : 'AI Findings'}
              </button>
            ))}
          </div>

          {/* 3D Viewer Panel */}
          {activeTab === '3d' && (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Viewer */}
              <div className="lg:col-span-2 h-[520px]">
                <STLViewer
                  url="/models/sample_jaw.stl"
                  annotations={MOCK_ANNOTATIONS}
                />
              </div>

              {/* Side Panel */}
              <div className="space-y-4">
                <div className="bg-ivory border border-butter-200 rounded-panel p-5 shadow-card">
                  <h3 className="font-serif text-base text-slate-dental font-semibold mb-4">Mesh Analysis</h3>
                  {[
                    ['Mesh Quality',   'Grade A'],
                    ['Bone Density',   'Moderate'],
                    ['Root Structure', 'Intact'],
                    ['Gingival Line',  'Receding'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between items-center py-2.5 border-b border-butter-100 last:border-0">
                      <span className="text-xs text-slate-dental/50 font-sans">{k}</span>
                      <span className="text-xs font-sans font-medium text-slate-dental">{v}</span>
                    </div>
                  ))}
                </div>

                <div className="bg-ivory border border-butter-200 rounded-panel p-5 shadow-card">
                  <h3 className="font-serif text-base text-slate-dental font-semibold mb-3">Detected Regions</h3>
                  <div className="space-y-2">
                    {MOCK_ANNOTATIONS.map(ann => (
                      <div key={ann.id} className="flex items-start gap-2.5 py-2 border-b border-butter-100 last:border-0">
                        <span
                          className="w-2 h-2 rounded-full mt-1 flex-shrink-0"
                          style={{ background: ann.severity === 'high' ? '#8B0000' : ann.severity === 'medium' ? '#CC4400' : '#FFC933' }}
                        />
                        <div>
                          <p className="text-xs font-sans font-medium text-slate-dental">{ann.label}</p>
                          <p className="text-xs text-slate-dental/40 capitalize">{ann.type.replace('_', ' ')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Findings Table */}
          {activeTab === 'findings' && (
            <section className="bg-ivory border border-butter-200 rounded-panel shadow-card overflow-hidden">
              <div className="px-6 py-4 border-b border-butter-200 flex items-center justify-between">
                <h3 className="font-serif text-base font-semibold text-slate-dental">AI Diagnostic Findings</h3>
                <span className="text-xs text-slate-dental/40 font-sans">Model: DentaNet-v3 · Threshold: 70%</span>
              </div>
              <table className="w-full text-sm font-sans">
                <thead>
                  <tr className="border-b border-butter-200">
                    {['Region', 'Finding', 'Tooth', 'Confidence', 'Severity'].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-slate-dental/40 uppercase tracking-widest">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MOCK_FINDINGS.map((f, i) => (
                    <tr key={i} className="border-b border-butter-100 last:border-0 hover:bg-butter-100/60 transition-colors">
                      <td className="px-6 py-4 text-slate-dental/70">{f.region}</td>
                      <td className="px-6 py-4 font-medium text-slate-dental">{f.finding}</td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-dental/60">{f.tooth}</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-butter-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-crimson-500 rounded-full"
                              style={{ width: `${f.confidence}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono text-slate-dental">{f.confidence}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4"><SeverityBadge sev={f.severity} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
