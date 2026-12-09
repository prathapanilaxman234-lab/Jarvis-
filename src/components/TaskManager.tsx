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
import { copyToClipboard, sanitizeSafeUrl } from '../utils/skills';

interface TaskManagerProps {
  workflows: TaskWorkflow[];
  activeWorkflowId: string | null;
  planningGoal: boolean;
  planError: string | null;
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
  planError,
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
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2
          className="text-sm font-semibold tracking-[0.18em] uppercase text-zinc-200"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Task Flows
        </h2>

        <button
          type="button"
          onClick={() => setShowManualBuilder((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider rounded border border-white/15 bg-[#09090d] text-zinc-200 hover:border-[#ff2a42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showManualBuilder ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5 text-[#ff2a42]" />}
          <span>{showManualBuilder ? 'Close' : 'New Flow'}</span>
        </button>
      </div>

      <form onSubmit={handlePlanSubmit} className="flex items-center gap-2">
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
          className="flex-1 min-w-0 bg-[#09090d] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3 py-2 text-sm font-mono focus-visible:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={planningGoal || !goalInput.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ff2a42] hover:bg-[#e11d36] disabled:bg-zinc-900 disabled:text-zinc-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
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

      {planError && (
        <div
          role="alert"
          className="px-3 py-2 rounded border border-[#ff2a42]/60 bg-[#ff2a42]/10 text-xs font-mono text-red-200"
        >
          {planError}
        </div>
      )}

      {showManualBuilder && (
        <form
          onSubmit={handleManualSubmit}
          className="p-4 rounded bg-[#09090d] border border-[#ff2a42]/60 space-y-3"
        >
          <div>
            <label htmlFor="manual-wf-title" className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
              Flow Name
            </label>
            <input
              id="manual-wf-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Sequence name"
              className="w-full bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3 py-2 text-sm focus-visible:outline-none"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-mono uppercase tracking-wider text-zinc-400">
              Steps
            </span>
            {newSteps.map((stepVal, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 text-center font-mono text-xs font-semibold text-[#ff2a42] shrink-0">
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
                  placeholder={`Step ${getStepMarker(idx)}`}
                  className="flex-1 min-w-0 bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3 py-2 text-sm focus-visible:outline-none"
                />
                {newSteps.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setNewSteps((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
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
              className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-[#ff2a42] hover:text-red-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Step</span>
            </button>

            <button
              type="submit"
              disabled={!newTitle.trim() || newSteps.every((s) => !s.trim())}
              className="px-4 py-2 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ff2a42] hover:bg-[#e11d36] disabled:bg-zinc-900 disabled:text-zinc-600 rounded transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              Save
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3.5">
        {workflows.map((wf) => {
          const doneCount = wf.steps.filter((s) => s.status === 'done').length;
          const isActive = activeWorkflowId === wf.id;

          return (
            <div
              key={wf.id}
              className={`rounded border bg-[#09090d] overflow-hidden transition-colors ${
                isActive ? 'border-[#ff2a42]/75' : 'border-white/12'
              }`}
            >
              <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/[0.02]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <h3 className="text-sm font-medium text-zinc-100 truncate">
                    {wf.title}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                    {doneCount}/{wf.steps.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRunWorkflow(wf)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ff2a42] hover:bg-[#e11d36] rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Run</span>
                  </button>

                  {doneCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onResetWorkflow(wf.id)}
                      title="Reset flow"
                      className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteWorkflow(wf.id)}
                    title="Delete flow"
                    className="p-1.5 text-zinc-500 hover:text-[#ff2a42] rounded hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.07]">
                {wf.steps.map((step, idx) => (
                  <div key={step.id} className="px-4 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleStepDone(wf.id, step.id)}
                          aria-label={step.status === 'done' ? 'Mark incomplete' : 'Mark complete'}
                          className="text-zinc-500 hover:text-[#ff2a42] transition-colors shrink-0 cursor-pointer"
                        >
                          {step.status === 'done' ? (
                            <CheckCircle2 className="w-4 h-4 text-white" />
                          ) : step.status === 'running' ? (
                            <Loader2 className="w-4 h-4 text-[#ff2a42] animate-spin" />
                          ) : (
                            <Circle className="w-4 h-4" />
                          )}
                        </button>

                        <span className="font-mono text-xs font-semibold text-[#ff2a42] shrink-0">
                          {getStepMarker(idx)}
                        </span>

                        <div className="min-w-0">
                          <p
                            className={`text-sm truncate ${
                              step.status === 'done'
                                ? 'text-zinc-600 line-through'
                                : 'text-zinc-100'
                            }`}
                          >
                            {step.label}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500">
                            <span>{stepKindText(step.kind)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="uppercase">{step.status}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {sanitizeSafeUrl(step.url, true) && (
                          <a
                            href={sanitizeSafeUrl(step.url, true)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono text-zinc-200 hover:text-white border border-white/15 hover:border-[#ff2a42] rounded whitespace-nowrap"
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
                            className="p-1 text-zinc-600 hover:text-zinc-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {step.output && (
                      <div className="ml-7 px-3 py-2 rounded bg-[#040406] border border-white/10 flex items-start justify-between gap-2.5">
                        <p className="text-xs text-zinc-300 leading-relaxed break-words">
                          {step.output}
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyOutput(step.id, step.output!)}
                          className="text-zinc-500 hover:text-zinc-200 shrink-0 p-1 cursor-pointer"
                          title="Copy output"
                        >
                          {copiedId === step.id ? (
                            <Check className="w-3.5 h-3.5 text-[#ff2a42]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="px-4 py-2 border-t border-white/[0.07] bg-white/[0.015]">
                {addingStepFor === wf.id ? (
                  <form
                    onSubmit={(e) => handleInlineAddStep(e, wf.id)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={inlineStepText}
                      onChange={(e) => setInlineStepText(e.target.value)}
                      placeholder="Next step…"
                      autoFocus
                      className="flex-1 min-w-0 bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-2.5 py-1.5 text-xs focus-visible:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 text-xs font-mono uppercase font-semibold text-white bg-[#ff2a42] rounded whitespace-nowrap cursor-pointer"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingStepFor(null);
                        setInlineStepText('');
                      }}
                      className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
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
                    className="inline-flex items-center gap-1 text-xs font-mono text-zinc-500 hover:text-[#ff2a42] transition-colors cursor-pointer"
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
