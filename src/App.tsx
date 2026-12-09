import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LayoutGrid,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  Play,
  Power,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AcousticWave } from './components/AcousticWave';
import { AppLauncher } from './components/AppLauncher';
import { JarvisBot } from './components/JarvisBot';
import { TaskManager } from './components/TaskManager';
import { CustomCommandInterceptorResult, useJarvis } from './hooks/useJarvis';
import { PlannedStepInput, useTaskWorkflows } from './hooks/useTaskWorkflows';
import {
  DEFAULT_TITLE,
  getStepMarker,
  LANGUAGES,
  STATE_META,
  TaskStep,
  TaskWorkflow,
} from './types/jarvis';
import { copyToClipboard, isMultiStepFlowPrompt, triggerExternalUrl } from './utils/skills';

function formatClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [viewMode, setViewMode] = useState<'core' | 'apps' | 'tasks'>('core');
  const [inputText, setInputText] = useState('');
  const [clock, setClock] = useState<string>(() => formatClock());
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [planningGoal, setPlanningGoal] = useState(false);
  const [flowBusy, setFlowBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    workflows,
    activeWorkflow,
    activeWorkflowId,
    createWorkflow,
    addPlannedWorkflow,
    deleteWorkflow,
    updateStep,
    toggleStepDone,
    resetWorkflow,
    addStepToWorkflow,
    removeStepFromWorkflow,
    startWorkflow,
    stopWorkflow,
  } = useTaskWorkflows();

  const workflowsRef = useRef(workflows);
  useEffect(() => {
    workflowsRef.current = workflows;
  }, [workflows]);

  const activeWorkflowRef = useRef(activeWorkflow);
  useEffect(() => {
    activeWorkflowRef.current = activeWorkflow;
  }, [activeWorkflow]);

  const jarvisVoiceRef = useRef<{
    announce: (text: string) => Promise<void>;
    setThinkingCaption: (text: string) => void;
    language: string;
  }>({
    announce: async () => {},
    setThinkingCaption: () => {},
    language: 'en-US',
  });

  const workFlowFromStep = useCallback(
    async (workflowSnapshot: TaskWorkflow, startIndex: number) => {
      setFlowBusy(true);
      const workingSteps: TaskStep[] = workflowSnapshot.steps.map((s) => ({ ...s }));

      try {
        for (let idx = startIndex; idx < workingSteps.length; idx++) {
          const step = workingSteps[idx];
          if (step.status === 'done') continue;

          const marker = getStepMarker(idx);

          if (step.kind === 'ai_execute') {
            updateStep(workflowSnapshot.id, step.id, { status: 'running' });
            jarvisVoiceRef.current.setThinkingCaption(`${marker}: ${step.label}`);

            const previousOutputs = workingSteps
              .slice(0, idx)
              .filter((s) => s.output)
              .map((s) => ({ label: s.label, output: s.output! }));

            const res = await fetch('/api/jarvis/execute-step', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                workflowTitle: workflowSnapshot.title,
                stepLabel: step.label,
                stepPayload: step.payload,
                stepKind: 'ai_execute',
                previousOutputs,
                title: DEFAULT_TITLE,
                language: jarvisVoiceRef.current.language,
              }),
            });

            const data = (await res.json().catch(() => ({}))) as {
              output?: string;
              error?: string;
            };

            if (!res.ok || !data.output) {
              const errMsg =
                data.error || `I couldn't complete step ${marker} right now, ${DEFAULT_TITLE}.`;
              updateStep(workflowSnapshot.id, step.id, { status: 'waiting', output: errMsg });
              await jarvisVoiceRef.current.announce(errMsg);
              return;
            }

            workingSteps[idx] = { ...step, status: 'done', output: data.output };
            updateStep(workflowSnapshot.id, step.id, { status: 'done', output: data.output });
            await jarvisVoiceRef.current.announce(`Step ${marker} complete. ${data.output}`);
            continue;
          }

          if (step.kind === 'copy_text') {
            updateStep(workflowSnapshot.id, step.id, { status: 'running' });
            jarvisVoiceRef.current.setThinkingCaption(`${marker}: ${step.label}`);

            const previousOutputs = workingSteps
              .slice(0, idx)
              .filter((s) => s.output)
              .map((s) => ({ label: s.label, output: s.output! }));

            let draft = step.output?.trim() || '';
            if (!draft) {
              const res = await fetch('/api/jarvis/execute-step', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  workflowTitle: workflowSnapshot.title,
                  stepLabel: step.label,
                  stepPayload: step.payload,
                  stepKind: 'copy_text',
                  previousOutputs,
                  title: DEFAULT_TITLE,
                  language: jarvisVoiceRef.current.language,
                }),
              });
              const data = (await res.json().catch(() => ({}))) as { output?: string };
              draft = data.output?.trim() || step.payload?.trim() || step.label;
            }

            await copyToClipboard(draft);
            workingSteps[idx] = { ...step, status: 'waiting', output: draft };
            updateStep(workflowSnapshot.id, step.id, { status: 'waiting', output: draft });

            await jarvisVoiceRef.current.announce(
              `Step ${marker} ready, ${DEFAULT_TITLE}. Copied "${draft}".`
            );
            return;
          }

          if (step.kind === 'open_link') {
            if (step.url) {
              triggerExternalUrl(step.url);
            }
            workingSteps[idx] = { ...step, status: 'waiting' };
            updateStep(workflowSnapshot.id, step.id, { status: 'waiting' });
            await jarvisVoiceRef.current.announce(`Step ${marker}: ${step.label}, ${DEFAULT_TITLE}.`);
            return;
          }

          workingSteps[idx] = { ...step, status: 'waiting' };
          updateStep(workflowSnapshot.id, step.id, { status: 'waiting' });
          await jarvisVoiceRef.current.announce(`Step ${marker}: ${step.label}, ${DEFAULT_TITLE}.`);
          return;
        }

        await jarvisVoiceRef.current.announce(
          `${workflowSnapshot.title} complete, ${DEFAULT_TITLE}.`
        );
      } finally {
        setFlowBusy(false);
      }
    },
    [updateStep]
  );

  const planAndRunGoal = useCallback(
    async (goal: string): Promise<TaskWorkflow | null> => {
      setPlanningGoal(true);
      jarvisVoiceRef.current.setThinkingCaption(`Planning “${goal}”…`);
      try {
        const res = await fetch('/api/jarvis/plan-flow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal,
            language: jarvisVoiceRef.current.language,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          title?: string;
          steps?: PlannedStepInput[];
          error?: string;
        };

        if (!res.ok || !Array.isArray(data.steps) || data.steps.length === 0) {
          await jarvisVoiceRef.current.announce(
            data.error || `I couldn't plan that flow right now, ${DEFAULT_TITLE}.`
          );
          return null;
        }

        const created = addPlannedWorkflow(data.title || 'Task Flow', data.steps);
        startWorkflow(created.id);
        setViewMode('core');
        await workFlowFromStep(created, 0);
        return created;
      } finally {
        setPlanningGoal(false);
      }
    },
    [addPlannedWorkflow, startWorkflow, workFlowFromStep]
  );

  const handleFlowCommand = useCallback(
    async (rawText: string): Promise<CustomCommandInterceptorResult | null> => {
      const lower = rawText.toLowerCase().trim();

      if (/^(open|show)\s+(apps|all apps|device apps|app launcher)$/.test(lower)) {
        setViewMode('apps');
        return { reply: `Opening your device apps, ${DEFAULT_TITLE}.` };
      }

      if (/^(open|show)\s+(tasks|task flows|task manager|workflows|flows)$/.test(lower)) {
        setViewMode('tasks');
        return { reply: `Opening your task flows, ${DEFAULT_TITLE}.` };
      }

      if (/^(stop|pause|close|cancel)\s+(?:the\s+)?(?:flow|task|workflow|sequence)$/.test(lower)) {
        stopWorkflow();
        return { reply: `Flow paused, ${DEFAULT_TITLE}.` };
      }

      if (
        activeWorkflowRef.current &&
        /^(next|next step|continue|proceed|done|completed|mark done|work on next|finish step)$/.test(lower)
      ) {
        const wf = activeWorkflowRef.current;
        const currentIdx = wf.steps.findIndex((s) => s.status !== 'done');
        if (currentIdx === -1) {
          return { reply: `${wf.title} is complete, ${DEFAULT_TITLE}.` };
        }

        const updatedSteps = wf.steps.map((s, i) =>
          i === currentIdx &&
          (s.status === 'waiting' || /^(done|completed|mark done|finish step)$/.test(lower))
            ? { ...s, status: 'done' as const }
            : s
        );
        if (updatedSteps[currentIdx].status === 'done') {
          updateStep(wf.id, wf.steps[currentIdx].id, { status: 'done' });
        }

        const nextIdx = updatedSteps.findIndex((s) => s.status !== 'done');
        const nextSnapshot: TaskWorkflow = { ...wf, steps: updatedSteps };

        if (nextIdx === -1) {
          return { reply: `${wf.title} complete, ${DEFAULT_TITLE}.` };
        }

        setViewMode('core');
        await workFlowFromStep(nextSnapshot, nextIdx);
        return { handledSilently: true };
      }

      const runFlowMatch = lower.match(
        /^(?:run|start|execute|work on)\s+(?:the\s+)?(?:(?:flow|workflow|task|sequence)\s*)?(.+)?$/
      );
      if (
        runFlowMatch &&
        (/\b(flow|workflow|task|sequence)\b/.test(lower) ||
          workflowsRef.current.some((w) =>
            runFlowMatch[1] ? w.title.toLowerCase().includes(runFlowMatch[1].trim()) : false
          ))
      ) {
        const query = (runFlowMatch[1] || '')
          .replace(/\b(flow|workflow|task|sequence)\b/g, '')
          .trim();

        const target =
          (query
            ? workflowsRef.current.find((w) => w.title.toLowerCase().includes(query))
            : activeWorkflowRef.current || workflowsRef.current[0]) ?? null;

        if (target) {
          const allDone = target.steps.every((s) => s.status === 'done');
          const freshTarget: TaskWorkflow = allDone
            ? {
                ...target,
                steps: target.steps.map((s) => ({ ...s, status: 'pending', output: undefined })),
              }
            : target;
          if (allDone) resetWorkflow(target.id);
          startWorkflow(target.id);
          setViewMode('core');
          const startIdx = freshTarget.steps.findIndex((s) => s.status !== 'done');
          await workFlowFromStep(freshTarget, startIdx >= 0 ? startIdx : 0);
          return { handledSilently: true };
        }
      }

      if (isMultiStepFlowPrompt(rawText)) {
        await planAndRunGoal(rawText);
        return { handledSilently: true };
      }

      return null;
    },
    [planAndRunGoal, resetWorkflow, startWorkflow, stopWorkflow, updateStep, workFlowFromStep]
  );

  const {
    booted,
    awake,
    state,
    caption,
    language,
    voiceMuted,
    micEnabled,
    speechSupported,
    activeAction,
    isProcessing,
    speechPulse,
    powerOn,
    handleBotInteract,
    toggleAwake,
    runCommand,
    announce,
    setThinkingCaption,
    changeLanguage,
    toggleMic,
    toggleVoiceMuted,
  } = useJarvis({ onCustomCommand: handleFlowCommand });

  useEffect(() => {
    jarvisVoiceRef.current = {
      announce: (text: string) => announce(text, null),
      setThinkingCaption,
      language,
    };
  }, [announce, setThinkingCaption, language]);

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const stateMeta = STATE_META[state];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = inputText.trim();
    if (!value || isProcessing || flowBusy || planningGoal) return;
    setInputText('');
    setViewMode('core');
    void runCommand(value, { userInitiated: true });
  };

  const handleStartWorkflow = (wf: TaskWorkflow) => {
    const allDone = wf.steps.every((s) => s.status === 'done');
    const freshWf: TaskWorkflow = allDone
      ? {
          ...wf,
          steps: wf.steps.map((s) => ({ ...s, status: 'pending', output: undefined })),
        }
      : wf;
    if (allDone) {
      resetWorkflow(wf.id);
    }
    startWorkflow(wf.id);
    setViewMode('core');
    const startIdx = freshWf.steps.findIndex((s) => s.status !== 'done');
    void workFlowFromStep(freshWf, startIdx >= 0 ? startIdx : 0);
  };

  const handleCompleteWaitingStepAndAdvance = (wf: TaskWorkflow, step: TaskStep) => {
    const updatedSteps = wf.steps.map((s) =>
      s.id === step.id ? { ...s, status: 'done' as const } : s
    );
    updateStep(wf.id, step.id, { status: 'done' });
    const nextIdx = updatedSteps.findIndex((s) => s.status !== 'done');
    const updatedWf: TaskWorkflow = { ...wf, steps: updatedSteps };
    if (nextIdx >= 0) {
      void workFlowFromStep(updatedWf, nextIdx);
    } else {
      void announce(`${wf.title} complete, ${DEFAULT_TITLE}.`, null);
    }
  };

  const handleCopyAndOptionallyOpen = async (text: string, url?: string) => {
    await copyToClipboard(text);
    setCopiedBanner(true);
    window.setTimeout(() => setCopiedBanner(false), 2000);
    if (url) {
      triggerExternalUrl(url);
    }
  };

  const activeStepIndex = activeWorkflow
    ? activeWorkflow.steps.findIndex((s) => s.status !== 'done')
    : -1;
  const activeStep =
    activeWorkflow && activeStepIndex >= 0 ? activeWorkflow.steps[activeStepIndex] : null;

  const pendingStepTotal = workflows.reduce(
    (sum, wf) => sum + wf.steps.filter((s) => s.status !== 'done').length,
    0
  );

  const busy = isProcessing || flowBusy || planningGoal;

  return (
    <div className="min-h-screen bg-[#050911] text-slate-100 flex flex-col">
      {/* Compact Top Bar */}
      <header className="border-b border-slate-800/90 bg-[#050911]/95 sticky top-0 z-20">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#console"
            onClick={() => setViewMode('core')}
            className="text-lg sm:text-xl font-bold tracking-[0.16em] text-slate-100 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            JARVIS
          </a>

          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => setViewMode('core')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'core' ? 'text-slate-100' : ''
              }`}
            >
              Core
            </button>
            <button
              type="button"
              onClick={() => setViewMode('apps')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'apps' ? 'text-slate-100' : ''
              }`}
            >
              Apps
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tasks')}
              className={`hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'tasks' ? 'text-slate-100' : ''
              }`}
            >
              Tasks
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {!booted ? (
              <button
                type="button"
                onClick={() => void powerOn()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Power className="w-3.5 h-3.5" />
                <span>Power On</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleAwake}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  awake
                    ? 'border-slate-700 bg-slate-800/80 text-slate-100 hover:bg-slate-800'
                    : 'border-cyan-500/70 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                }`}
              >
                <span>{awake ? 'Sleep' : 'Wake'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Single-Screen Robotic Hardware Console */}
      <main
        id="console"
        className="flex-1 max-w-[960px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col"
      >
        <section className="relative flex-1 bg-[#0A101B] border border-slate-800 rounded-xl flex flex-col justify-between overflow-hidden">
          {/* Robotic Frame Corner Reticles */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-cyan-500/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-cyan-500/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-cyan-500/40"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-cyan-500/40"
          />

          {/* Top Instrumentation Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#080D16]">
            <div className="flex items-center gap-3">
              {/* Segmented Workspace Switcher: Core | Apps | Tasks */}
              <div className="flex items-center gap-0.5 p-0.5 bg-[#050911] border border-slate-800 rounded-md">
                <button
                  type="button"
                  onClick={() => setViewMode('core')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'core'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Core
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('apps')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'apps'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Apps</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('tasks')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'tasks'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Tasks</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {pendingStepTotal}
                  </span>
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs font-mono">
                <span className={stateMeta.textClass} aria-hidden="true">
                  ●
                </span>
                <span className={`font-semibold tracking-wider uppercase ${stateMeta.textClass}`}>
                  {stateMeta.label}
                </span>
                <span className="text-slate-700" aria-hidden="true">
                  /
                </span>
                <span className="text-slate-400 tabular-nums">{clock}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMic}
                aria-pressed={micEnabled && speechSupported}
                title={micEnabled ? 'Pause microphone' : 'Enable microphone'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                  micEnabled && speechSupported
                    ? 'border-slate-700 bg-[#050911] text-slate-200 hover:border-slate-600'
                    : 'border-slate-800 bg-[#050911] text-slate-500 hover:text-slate-300'
                }`}
              >
                {micEnabled && speechSupported ? (
                  <Mic className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>{micEnabled && speechSupported ? 'Mic' : 'Mic Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleVoiceMuted}
                aria-pressed={!voiceMuted}
                title={voiceMuted ? 'Unmute speech output' : 'Mute speech output'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                  !voiceMuted
                    ? 'border-slate-700 bg-[#050911] text-slate-200 hover:border-slate-600'
                    : 'border-slate-800 bg-[#050911] text-slate-500 hover:text-slate-300'
                }`}
              >
                {voiceMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{voiceMuted ? 'Muted' : 'Voice'}</span>
              </button>

              <label className="sr-only" htmlFor="jarvis-lang">
                Voice language
              </label>
              <select
                id="jarvis-lang"
                value={language}
                onChange={(e) => changeLanguage(e.target.value)}
                className="bg-[#050911] text-slate-200 border border-slate-700 hover:border-slate-600 rounded-md px-2 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 cursor-pointer"
              >
                {LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Center Body: Core | Apps | Tasks */}
          {viewMode === 'apps' ? (
            <AppLauncher />
          ) : viewMode === 'tasks' ? (
            <TaskManager
              workflows={workflows}
              activeWorkflowId={activeWorkflowId}
              planningGoal={planningGoal}
              onPlanGoalWithAi={async (goal) => {
                await planAndRunGoal(goal);
              }}
              onCreateWorkflow={createWorkflow}
              onDeleteWorkflow={deleteWorkflow}
              onToggleStepDone={toggleStepDone}
              onResetWorkflow={resetWorkflow}
              onAddStep={addStepToWorkflow}
              onRemoveStep={removeStepFromWorkflow}
              onRunWorkflow={handleStartWorkflow}
            />
          ) : (
            <div className="jarvis-bay-grid flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 text-center">
              <JarvisBot
                state={state}
                booted={booted}
                onInteract={handleBotInteract}
              />

              <div className="mt-1">
                <AcousticWave state={state} pulseTick={speechPulse} />
              </div>

              {/* Clean state label */}
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-mono tracking-[0.2em] uppercase">
                <span className={stateMeta.textClass} aria-hidden="true">
                  ●
                </span>
                <span className={stateMeta.textClass}>{stateMeta.label}</span>
              </div>

              {!booted && (
                <button
                  type="button"
                  onClick={() => void powerOn()}
                  className="mt-5 inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold tracking-wider text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A101B]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Power className="w-4 h-4" />
                  <span>POWER ON JARVIS</span>
                </button>
              )}

              {/* Active X -> Y -> Z Flow Runner (only shown when a flow is running) */}
              {activeWorkflow && (
                <div className="mt-5 w-full max-w-xl rounded-lg border border-cyan-500/50 bg-[#060B13]/95 p-3.5 text-left">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-xs font-semibold uppercase tracking-wider text-cyan-400 truncate"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {activeWorkflow.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                        {activeWorkflow.steps.filter((s) => s.status === 'done').length}/
                        {activeWorkflow.steps.length}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={stopWorkflow}
                      className="p-1 text-slate-500 hover:text-slate-200 cursor-pointer"
                      aria-label="Close active flow"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* X -> Y -> Z Stepper */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
                    {activeWorkflow.steps.map((s, idx) => (
                      <div key={s.id} className="inline-flex items-center gap-1.5">
                        <span
                          className={`font-mono font-semibold ${
                            s.status === 'done'
                              ? 'text-emerald-400'
                              : s.status === 'running'
                              ? 'text-amber-400'
                              : idx === activeStepIndex
                              ? 'text-cyan-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {getStepMarker(idx)}
                        </span>
                        <span
                          className={
                            s.status === 'done'
                              ? 'text-slate-500 line-through'
                              : idx === activeStepIndex
                              ? 'text-slate-100 font-medium'
                              : 'text-slate-400'
                          }
                        >
                          {s.label}
                        </span>
                        {idx < activeWorkflow.steps.length - 1 && (
                          <ArrowRight className="w-3 h-3 text-slate-700" aria-hidden="true" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Current Step Controls */}
                  {activeStep ? (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-2.5">
                      {activeStep.output && (
                        <div className="px-3 py-2 rounded-md bg-[#0A101B] border border-slate-800 text-xs text-slate-200 leading-relaxed">
                          {activeStep.output}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          {getStepMarker(activeStepIndex)} · {activeStep.label}
                        </span>

                        <div className="flex items-center gap-2 shrink-0">
                          {activeStep.status === 'running' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Working</span>
                            </span>
                          ) : (
                            <>
                              {activeStep.kind === 'open_link' && activeStep.url && (
                                <a
                                  href={activeStep.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() =>
                                    handleCompleteWaitingStepAndAdvance(activeWorkflow, activeStep)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {activeStep.kind === 'copy_text' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyAndOptionallyOpen(
                                      activeStep.output || activeStep.payload || activeStep.label,
                                      activeStep.url
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#041017] bg-emerald-400 hover:bg-emerald-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  {copiedBanner ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>{activeStep.url ? 'Copy & Open' : 'Copy'}</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {activeStep.status === 'pending' && activeStep.kind === 'ai_execute' ? (
                                <button
                                  type="button"
                                  disabled={flowBusy}
                                  onClick={() =>
                                    void workFlowFromStep(activeWorkflow, activeStepIndex)
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Run</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={flowBusy}
                                  onClick={() =>
                                    handleCompleteWaitingStepAndAdvance(activeWorkflow, activeStep)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 border border-slate-700 hover:border-cyan-500/60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Next</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="text-xs text-emerald-400 font-medium">Complete</span>
                      <button
                        type="button"
                        onClick={() => handleStartWorkflow(activeWorkflow)}
                        className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Run Again</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Live Response Frame (only displayed when JARVIS has an active reply or launch link) */}
              {(caption || activeAction) && (
                <div
                  aria-live="polite"
                  className={`mt-5 w-full max-w-xl rounded-lg border px-4 py-3 bg-[#060B13]/95 transition-colors duration-200 ${stateMeta.borderClass}`}
                >
                  {caption && (
                    <p className="text-[15px] leading-relaxed text-slate-100 break-words">
                      {caption}
                    </p>
                  )}

                  {activeAction && (
                    <div
                      className={`${
                        caption ? 'mt-3 pt-3 border-t border-slate-800' : ''
                      } flex flex-wrap items-center justify-between gap-2.5`}
                    >
                      <span className="text-xs text-slate-400 font-mono truncate">
                        {activeAction.domain}
                      </span>

                      <a
                        href={activeAction.url}
                        target={/^(tel:|sms:|mailto:)/i.test(activeAction.url) ? undefined : '_blank'}
                        rel={
                          /^(tel:|sms:|mailto:)/i.test(activeAction.url)
                            ? undefined
                            : 'noopener noreferrer'
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{activeAction.label}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Bottom Hardware Command Line */}
          <form
            onSubmit={handleSubmit}
            className="p-3.5 sm:p-4 border-t border-slate-800 bg-[#080D16] flex items-center gap-2.5"
          >
            <label htmlFor="jarvis-command-input" className="sr-only">
              Command JARVIS
            </label>
            <input
              ref={inputRef}
              id="jarvis-command-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Command JARVIS…"
              disabled={busy}
              className="flex-1 min-w-0 bg-[#050911] text-slate-100 placeholder:text-slate-500 border border-slate-700 focus:border-cyan-500/70 rounded-lg px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/40 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={busy || !inputText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#041017] bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
