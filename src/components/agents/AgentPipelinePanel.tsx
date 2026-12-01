'use client';

import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AgentStepTrace } from '@/types/aegis';

interface AgentPipelinePanelProps {
  traces: AgentStepTrace[];
  isRunning: boolean;
  canRunAgents: boolean;
  onRunAgents: (directive: string) => void;
}

export default function AgentPipelinePanel({
  traces,
  isRunning,
  canRunAgents,
  onRunAgents,
}: AgentPipelinePanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>('prioritisation');
  const [directive, setDirective] = useState<string>('');

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-cyan-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            5-Agent AI Reasoning Pipeline
          </h2>
        </div>
        <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-mono text-cyan-300 border border-cyan-500/30">
          ZOD GUARDED
        </span>
      </div>

      {/* Optional Sanitized Operator Directive */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 space-y-2">
        <input
          type="text"
          value={directive}
          onChange={(e) => setDirective(e.target.value)}
          placeholder="Optional Commander directive (sanitized)..."
          maxLength={200}
          className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={isRunning || !canRunAgents}
          onClick={() => onRunAgents(directive)}
          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            canRunAgents
              ? 'bg-cyan-600 hover:bg-cyan-500 text-slate-950 shadow-sm shadow-cyan-500/30'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          <PlayCircle className="h-3.5 w-3.5" />
          {isRunning
            ? 'Executing 5-Agent Pipeline...'
            : canRunAgents
            ? 'Re-Run 5-Agent Pipeline'
            : 'RBAC: Analyst/Commander Required'}
        </button>
      </div>

      {/* Step-by-Step Reasoning Trace */}
      <div className="space-y-2">
        {traces.map((step) => {
          const isOpen = expandedId === step.agentId;
          return (
            <div
              key={step.agentId}
              className="rounded-lg border border-slate-800 bg-[#080f1d] overflow-hidden transition hover:border-cyan-500/35"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : step.agentId)}
                className="w-full flex items-start justify-between gap-2 p-2.5 text-left"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/20 text-[10px] font-bold text-cyan-300 border border-cyan-500/40">
                    {step.stepOrder}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {step.agentName}
                      </span>
                      {step.guardrailVerified && (
                        <ShieldCheck
                          className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                          aria-label="Structured JSON Guardrail Verified"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">
                      {step.summary}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[10px] text-slate-400">
                    {step.durationMs}ms
                  </span>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-800/80 bg-slate-950/60 px-3 py-2 space-y-2">
                  <ul className="space-y-1">
                    {step.reasoningBullets.map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-1.5 text-[11px] text-slate-300"
                      >
                        <Sparkles className="h-3 w-3 text-cyan-400 mt-0.5 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <pre className="max-h-28 overflow-auto rounded bg-slate-900/90 p-2 font-mono text-[10px] text-emerald-300 border border-slate-800">
                    {JSON.stringify(step.structuredOutput, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
