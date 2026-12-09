import { FormEvent, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getStepMarker, TaskStep, TaskWorkflow } from '../types/jarvis';
import { copyToClipboard } from '../utils/skills';

interface TaskManagerProps {
  workflows: TaskWorkflow[];
  activeWorkflowId: string | null;
  planningGoal: boolean;
  onPlanGoalWithAi: (goal: string) => Promise<void>;
  onCreateWorkflow: (title: string, rawSteps: string[]) => void;
  onDeleteWorkflow: (workflowId: string) => void;
  onToggleStepDone: (workflowId: string, stepId: string) => void;
  onResetWorkflow: (workflowId: string) => void;
  onAddStep: (workflowId: string, label: string) => void;
  onRemoveStep: (workflowId: string, stepId: string) => void;
  onRunWorkflow: (workflow: TaskWorkflow) => void;
}

function stepKindText(kind: TaskStep['kind']): string {
  switch (kind) {
    case 'ai_execute':
      return 'JARVIS AI';
    case 'open_link':
      return 'Open Link';
    case 'copy_text':
      return 'Draft & Copy';
    case 'manual':
      return 'Manual';
  }
}

export function TaskManager({
  workflows,
  activeWorkflowId,
  planningGoal,
  onPlanGoalWithAi,
  onCreateWorkflow,
  onDeleteWorkflow,
  onToggleStepDone,
  onResetWorkflow,
  onAddStep,
  onRemoveStep,
  onRunWorkflow,
}: TaskManagerProps) {
  const [goalInput, setGoalInput] = useState('');
  const [showManualBuilder, setShowManualBuilder] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSteps, setNewSteps] = useState<string[]>(['', '', '']);
  const [addingStepFor, setAddingStepFor] = useState<string | null>(null);
  const [inlineStepText, setInlineStepText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handlePlanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const goal = goalInput.trim();
    if (!goal || planningGoal) return;
    setGoalInput('');
    await onPlanGoalWithAi(goal);
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const valid = newSteps.map((s) => s.trim()).filter(Boolean);
    if (!newTitle.trim() || valid.length === 0) return;
    onCreateWorkflow(newTitle.trim(), valid);
    setNewTitle('');
    setNewSteps(['', '', '']);
    setShowManualBuilder(false);
  };

  const handleInlineAddStep = (e: FormEvent, workflowId: string) => {
    e.preventDefault();
    if (!inlineStepText.trim()) return;
    onAddStep(workflowId, inlineStepText.trim());
    setInlineStepText('');
    setAddingStepFor(null);
  };

  const handleCopyOutput = async (stepId: string, text: string) => {
    await copyToClipboard(text);
    setCopiedId(stepId);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === stepId ? null : cur));
    }, 2000);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Header + Manual Builder Toggle */}
      <div className="flex items-center justify-between gap-3">
        <h2
          className="text-sm font-semibold tracking-wider uppercase text-slate-200"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Task Flows
        </h2>

        <button
          type="button"
          onClick={() => setShowManualBuilder((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showManualBuilder
              ? 'border-slate-700 bg-slate-800 text-slate-200'
              : 'border-slate-700 bg-[#060B13] text-slate-200 hover:border-cyan-500/50'
          }`}
        >
          {showManualBuilder ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showManualBuilder ? 'Close' : 'New Flow'}</span>
        </button>
      </div>

      {/* Quick AI Flow Planner Bar */}
      <form
        onSubmit={handlePlanSubmit}
        className="flex items-center gap-2"
      >
        <label htmlFor="ai-flow-goal" className="sr-only">
          Plan a task flow
        </label>
        <input
          id="ai-flow-goal"
          type="text"
          value={goalInput}
          onChange={(e) => setGoalInput(e.target.value)}
          disabled={planningGoal}
          placeholder="Plan X → Y → Z flow…"
          className="flex-1 min-w-0 bg-[#060B13] text-slate-100 placeholder:text-slate-500 border border-slate-800 focus:border-cyan-500/70 rounded-lg px-3 py-2 text-sm focus-visible:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={planningGoal || !goalInput.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          {planningGoal ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Planning</span>
            </>
          ) : (
            <span>Plan &amp; Run</span>
          )}
        </button>
      </form>

      {/* Optional Manual X -> Y -> Z Builder */}
      {showManualBuilder && (
        <form
          onSubmit={handleManualSubmit}
          className="p-4 rounded-xl bg-[#060B13] border border-cyan-500/40 space-y-3"
        >
          <div>
            <label htmlFor="manual-wf-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              Flow Name
            </label>
            <input
              id="manual-wf-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Product Launch Prep"
              className="w-full bg-[#0A101B] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/70 rounded-lg px-3 py-2 text-sm focus-visible:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Ordered Steps</span>
            {newSteps.map((stepVal, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 text-center font-mono text-xs font-semibold text-cyan-400 shrink-0">
                  {getStepMarker(idx)}
                </span>
                <input
                  type="text"
                  value={stepVal}
                  onChange={(e) => {
                    const updated = [...newSteps];
                    updated[idx] = e.target.value;
                    setNewSteps(updated);
                  }}
                  placeholder={`Step ${getStepMarker(idx)} instruction…`}
                  className="flex-1 min-w-0 bg-[#0A101B] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/70 rounded-lg px-3 py-2 text-sm focus-visible:outline-none"
                />
                {newSteps.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setNewSteps((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-slate-500 hover:text-slate-200 cursor-pointer"
                    aria-label={`Remove step ${getStepMarker(idx)}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setNewSteps((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Step</span>
            </button>

            <button
              type="submit"
              disabled={!newTitle.trim() || newSteps.every((s) => !s.trim())}
              className="px-4 py-2 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              Save Flow
            </button>
          </div>
        </form>
      )}

      {/* Saved Flows */}
      <div className="space-y-4">
        {workflows.map((wf) => {
          const doneCount = wf.steps.filter((s) => s.status === 'done').length;
          const isActive = activeWorkflowId === wf.id;

          return (
            <div
              key={wf.id}
              className={`rounded-xl border bg-[#060B13] overflow-hidden transition-colors ${
                isActive ? 'border-cyan-500/60' : 'border-slate-800'
              }`}
            >
              {/* Flow Header */}
              <div className="px-4 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 bg-[#080E18]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-100 truncate">
                    {wf.title}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {doneCount}/{wf.steps.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunWorkflow(wf)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Run Flow</span>
                  </button>

                  {doneCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onResetWorkflow(wf.id)}
                      title="Reset flow"
                      className="p-1.5 text-slate-400 hover:text-slate-200 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteWorkflow(wf.id)}
                    title="Delete flow"
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Ordered Steps X -> Y -> Z */}
              <div className="divide-y divide-slate-800/70">
                {wf.steps.map((step, idx) => (
                  <div key={step.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleStepDone(wf.id, step.id)}
                          aria-label={step.status === 'done' ? 'Mark incomplete' : 'Mark complete'}
                          className="text-slate-400 hover:text-cyan-400 transition-colors shrink-0 cursor-pointer"
                        >
                          {step.status === 'done' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          ) : step.status === 'running' ? (
                            <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>

                        <span className="font-mono text-xs font-semibold text-cyan-400/90 shrink-0">
                          {getStepMarker(idx)}
                        </span>

                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              step.status === 'done'
                                ? 'text-slate-500 line-through'
                                : 'text-slate-100'
                            }`}
                          >
                            {step.label}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500">
                            <span>{stepKindText(step.kind)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{step.status}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {step.url && (
                          <a
                            href={step.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-cyan-300 hover:text-cyan-200 border border-slate-700 hover:border-cyan-500/50 rounded-md whitespace-nowrap"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                        {wf.steps.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveStep(wf.id, step.id)}
                            aria-label="Remove step"
                            className="p-1 text-slate-600 hover:text-slate-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Show saved JARVIS execution result for this step */}
                    {step.output && (
                      <div className="ml-7 px-3 py-2 rounded-md bg-[#0A101B] border border-slate-800/90 flex items-start justify-between gap-2.5">
                        <p className="text-xs text-slate-300 leading-relaxed break-words">
                          {step.output}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyOutput(step.id, step.output!)}
                          className="text-slate-400 hover:text-slate-200 shrink-0 p-1 cursor-pointer"
                          title="Copy output"
                        >
                          {copiedId === step.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Step Footer */}
              <div className="px-4 py-2.5 border-t border-slate-800/70 bg-[#080E18]/60">
                {addingStepFor === wf.id ? (
                  <form
                    onSubmit={(e) => handleInlineAddStep(e, wf.id)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={inlineStepText}
                      onChange={(e) => setInlineStepText(e.target.value)}
                      placeholder="Add next step in the sequence…"
                      autoFocus
                      className="flex-1 min-w-0 bg-[#060B13] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/60 rounded-md px-2.5 py-1.5 text-xs focus-visible:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#041017] bg-cyan-400 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingStepFor(null);
                        setInlineStepText('');
                      }}
                      className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingStepFor(wf.id);
                      setInlineStepText('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add step</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
