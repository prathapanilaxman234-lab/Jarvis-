import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Hand,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AcousticWave } from './components/AcousticWave';
import { AppLauncher } from './components/AppLauncher';
import { HandGestureHud } from './components/HandGestureHud';
import { JarvisGlobeCore } from './components/JarvisGlobeCore';
import { JarvisStartupOverlay } from './components/JarvisStartupOverlay';
import { TaskManager } from './components/TaskManager';
import { useHandGestures } from './hooks/useHandGestures';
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
import {
  copyToClipboard,
  isMultiStepFlowPrompt,
  sanitizeSafeUrl,
  triggerExternalUrl,
} from './utils/skills';

function formatClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function LiveClock() {
  const [clock, setClock] = useState<string>(() => formatClock());
  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="text-zinc-400 tabular-nums">{clock}</span>;
}

async function postJsonWithTimeout<T>(url: string, body: unknown, timeoutMs = 18000): Promise<{ ok: boolean; data: T }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, data };
  } finally {
    window.clearTimeout(timer);
  }
}

export default function App() {
  const [viewMode, setViewMode] = useState<'core' | 'apps' | 'tasks'>('core');
  const [showStartupAnimation, setShowStartupAnimation] = useState(false);
  const pendingWakeRemainderRef = useRef<string>('');
  const [inputText, setInputText] = useState('');
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [planningGoal, setPlanningGoal] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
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
    async (workflowSnapshot: TaskWorkflow, startIndex: number, autoOpenFirstLink = false) => {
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

            let resOk = false;
            let data: { output?: string; error?: string } = {};
            try {
              const result = await postJsonWithTimeout<{ output?: string; error?: string }>(
                '/api/jarvis/execute-step',
                {
                  workflowTitle: workflowSnapshot.title,
                  stepLabel: step.label,
                  stepPayload: step.payload,
                  stepKind: 'ai_execute',
                  previousOutputs,
                  title: DEFAULT_TITLE,
                  language: jarvisVoiceRef.current.language,
                }
              );
              resOk = result.ok;
              data = result.data;
            } catch {
              data = { error: `Step ${marker} timed out. Tap Next or retry.` };
            }

            if (!resOk || !data.output) {
              const errMsg =
                data.error || `I couldn't complete step ${marker} right now, ${DEFAULT_TITLE}.`;
              updateStep(workflowSnapshot.id, step.id, { status: 'waiting', output: errMsg });
              void jarvisVoiceRef.current.announce(errMsg);
              return;
            }

            workingSteps[idx] = { ...step, status: 'done', output: data.output };
            updateStep(workflowSnapshot.id, step.id, { status: 'done', output: data.output });
            // Speak the latest completed AI step without blocking the next step
            void jarvisVoiceRef.current.announce(`Step ${marker} complete. ${data.output}`);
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
              try {
                const { data } = await postJsonWithTimeout<{ output?: string }>(
                  '/api/jarvis/execute-step',
                  {
                    workflowTitle: workflowSnapshot.title,
                    stepLabel: step.label,
                    stepPayload: step.payload,
                    stepKind: 'copy_text',
                    previousOutputs,
                    title: DEFAULT_TITLE,
                    language: jarvisVoiceRef.current.language,
                  }
                );
                draft = data.output?.trim() || step.payload?.trim() || step.label;
              } catch {
                draft = step.payload?.trim() || step.label;
              }
            }

            void copyToClipboard(draft);
            workingSteps[idx] = { ...step, status: 'waiting', output: draft };
            updateStep(workflowSnapshot.id, step.id, { status: 'waiting', output: draft });

            void jarvisVoiceRef.current.announce(
              `Step ${marker} ready, ${DEFAULT_TITLE}. Copied "${draft}".`
            );
            return;
          }

          if (step.kind === 'open_link') {
            workingSteps[idx] = { ...step, status: 'waiting' };
            updateStep(workflowSnapshot.id, step.id, { status: 'waiting' });
            if (autoOpenFirstLink && idx === startIndex && step.url) {
              triggerExternalUrl(step.url);
            }
            void jarvisVoiceRef.current.announce(`Step ${marker}: ${step.label}, ${DEFAULT_TITLE}.`);
            return;
          }

          workingSteps[idx] = { ...step, status: 'waiting' };
          updateStep(workflowSnapshot.id, step.id, { status: 'waiting' });
          void jarvisVoiceRef.current.announce(`Step ${marker}: ${step.label}, ${DEFAULT_TITLE}.`);
          return;
        }

        void jarvisVoiceRef.current.announce(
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
      setPlanError(null);
      jarvisVoiceRef.current.setThinkingCaption(`Planning “${goal}”…`);
      try {
        const { ok, data } = await postJsonWithTimeout<{
          title?: string;
          steps?: PlannedStepInput[];
          error?: string;
        }>('/api/jarvis/plan-flow', {
          goal,
          language: jarvisVoiceRef.current.language,
        });

        if (!ok || !Array.isArray(data.steps) || data.steps.length === 0) {
          const msg = data.error || `I couldn't plan that flow right now, ${DEFAULT_TITLE}.`;
          setPlanError(msg);
          void jarvisVoiceRef.current.announce(msg);
          return null;
        }

        const created = addPlannedWorkflow(data.title || 'Task Flow', data.steps);
        startWorkflow(created.id);
        setViewMode('core');
        await workFlowFromStep(created, 0, true);
        return created;
      } catch {
        const msg = `Connection timed out while planning your flow, ${DEFAULT_TITLE}.`;
        setPlanError(msg);
        void jarvisVoiceRef.current.announce(msg);
        return null;
      } finally {
        setPlanningGoal(false);
      }
    },
    [addPlannedWorkflow, startWorkflow, workFlowFromStep]
  );

  const handToggleRef = useRef<(next: boolean) => void>(() => {});

  const handleFlowCommand = useCallback(
    async (rawText: string): Promise<CustomCommandInterceptorResult | null> => {
      const lower = rawText.toLowerCase().trim();

      if (/\b(enable|start|turn on|activate)\b.*\b(hand|hands|gesture|gestures)\b/.test(lower)) {
        handToggleRef.current(true);
        return { reply: `Hand gesture tracking enabled, ${DEFAULT_TITLE}.` };
      }

      if (/\b(disable|stop|turn off|deactivate)\b.*\b(hand|hands|gesture|gestures)\b/.test(lower)) {
        handToggleRef.current(false);
        return { reply: `Hand gesture tracking disabled, ${DEFAULT_TITLE}.` };
      }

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

  const handleWakeStart = useCallback((remainder: string) => {
    pendingWakeRemainderRef.current = remainder;
    setViewMode('core');
    setShowStartupAnimation(true);
  }, []);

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
    finishWakeBoot,
    handleBotInteract,
    toggleAwake,
    runCommand,
    announce,
    setThinkingCaption,
    changeLanguage,
    toggleMic,
    toggleVoiceMuted,
  } = useJarvis({
    onCustomCommand: handleFlowCommand,
    onWakeStart: handleWakeStart,
  });

  useEffect(() => {
    jarvisVoiceRef.current = {
      announce: (text: string) => announce(text, null),
      setThinkingCaption,
      language,
    };
  }, [announce, setThinkingCaption, language]);

  const handleCycleView = useCallback(() => {
    setViewMode((prev) => (prev === 'core' ? 'apps' : prev === 'apps' ? 'tasks' : 'core'));
  }, []);

  const handlePalmGesture = useCallback(() => {
    if (!booted) {
      handleWakeStart('');
      return;
    }
    toggleAwake();
  }, [booted, handleWakeStart, toggleAwake]);

  const handleFistGesture = useCallback(() => {
    setViewMode('core');
    if (booted && awake) {
      toggleAwake();
    }
  }, [awake, booted, toggleAwake]);

  const handGestures = useHandGestures({
    onPalmGesture: handlePalmGesture,
    onCycleView: handleCycleView,
    onFistGesture: handleFistGesture,
  });

  useEffect(() => {
    handToggleRef.current = (next: boolean) => {
      if (next) {
        handGestures.setEnabled(true);
      } else {
        handGestures.disable();
      }
    };
  }, [handGestures]);

  const stateMeta = STATE_META[state];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = inputText.trim();
    if (!value || isProcessing || flowBusy || planningGoal) return;
    setInputText('');
    setViewMode('core');

    // If JARVIS has not started yet and the user types "Hey Jarvis...", trigger the wake-word startup animation
    if (!booted && /\bjarvis\b/i.test(value)) {
      const remainder = value.replace(/^.*?\bjarvis\b[,.!?]?\s*/i, '').trim();
      handleWakeStart(remainder);
      return;
    }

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
    void workFlowFromStep(freshWf, startIdx >= 0 ? startIdx : 0, true);
  };

  const handleCompleteWaitingStepAndAdvance = (
    wf: TaskWorkflow,
    step: TaskStep,
    autoOpenNextLink = false
  ) => {
    const updatedSteps = wf.steps.map((s) =>
      s.id === step.id ? { ...s, status: 'done' as const } : s
    );
    updateStep(wf.id, step.id, { status: 'done' });
    const nextIdx = updatedSteps.findIndex((s) => s.status !== 'done');
    const updatedWf: TaskWorkflow = { ...wf, steps: updatedSteps };
    if (nextIdx >= 0) {
      void workFlowFromStep(updatedWf, nextIdx, autoOpenNextLink);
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

  const busy = isProcessing || flowBusy || planningGoal;

  const handleStartupComplete = useCallback(() => {
    setShowStartupAnimation(false);
    const pending = pendingWakeRemainderRef.current;
    pendingWakeRemainderRef.current = '';
    void finishWakeBoot(pending);
  }, [finishWakeBoot]);

  const handleCoreInteract = useCallback(() => {
    if (!booted) return;
    handleBotInteract();
  }, [booted, handleBotInteract]);

  const bannerSecure = booted && state === 'sleeping';

  return (
    <div className="min-h-screen hud-dot-grid text-zinc-100 flex flex-col selection:bg-[#ff2a42]/35 selection:text-white">
      {showStartupAnimation && (
        <JarvisStartupOverlay
          startWithAudio={!voiceMuted}
          onComplete={handleStartupComplete}
        />
      )}

      <HandGestureHud
        enabled={handGestures.enabled}
        cursor={handGestures.cursor}
        pinchRipple={handGestures.pinchRipple}
        videoRef={handGestures.videoRef}
      />

      {/* Top Broadcast Tactical Banner Header */}
      <header className="border-b border-white/10 bg-[#040406]/95 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-4">
          {/* Left: Clean Navigation Links */}
          <nav className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-mono uppercase tracking-wider text-zinc-400 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('core')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'core' ? 'text-white' : ''
              }`}
            >
              Core
            </button>
            <button
              type="button"
              onClick={() => setViewMode('apps')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'apps' ? 'text-white' : ''
              }`}
            >
              Apps
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tasks')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'tasks' ? 'text-white' : ''
              }`}
            >
              Tasks
            </button>
          </nav>

          {/* Center: Iconic Bracketed Banner (Crimson init/active -> Emerald secure matching video) */}
          <button
            type="button"
            onClick={handleCoreInteract}
            className={`relative px-5 sm:px-8 py-1.5 text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
              booted ? 'cursor-pointer' : 'cursor-default'
            } ${
              bannerSecure
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-[#ef233c] hover:bg-[#ff2a42]'
            }`}
          >
            {/* Outer Precision Corner Brackets */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 -left-1.5 w-2 h-2 border-t border-l border-white/60"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 -right-1.5 w-2 h-2 border-t border-r border-white/60"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 -left-1.5 w-2 h-2 border-b border-l border-white/60"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 -right-1.5 w-2 h-2 border-b border-r border-white/60"
            />
            <span
              className="block text-sm sm:text-base font-bold tracking-[0.26em] uppercase whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              JARVIS
            </span>
          </button>

          {/* Right: Wake Word Standby Indicator (before boot) / Sleep-Wake toggle (once booted) */}
          <div className="flex items-center shrink-0">
            {!booted ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider text-zinc-300 border border-white/15 bg-white/[0.03] rounded whitespace-nowrap shrink-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    micEnabled && speechSupported ? 'bg-[#ff2a42] animate-pulse' : 'bg-zinc-600'
                  }`}
                  aria-hidden="true"
                />
                <span>Hey Jarvis</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={toggleAwake}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-xs font-mono uppercase tracking-wider font-semibold rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  awake
                    ? 'border-white/25 bg-white/10 text-white hover:bg-white/15'
                    : 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                }`}
              >
                <span>{awake ? 'Sleep' : 'Wake'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Tactical Command Canvas */}
      <main
        id="console"
        className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-5 py-3 sm:py-4 flex flex-col gap-3"
      >
        {/* Compact Hardware Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 border border-white/12 bg-[#07070a]/90 rounded">
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className={stateMeta.textClass} aria-hidden="true">
              ●
            </span>
            <span className={`uppercase tracking-[0.2em] font-semibold ${stateMeta.textClass}`}>
              {stateMeta.label}
            </span>
            <span className="text-zinc-700" aria-hidden="true">
              /
            </span>
            <LiveClock />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handGestures.toggleEnabled}
              aria-pressed={handGestures.enabled}
              title={handGestures.error || 'Toggle hand gestures'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono uppercase tracking-wider rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                handGestures.status === 'error'
                  ? 'border-[#ff2a42]/70 bg-[#ff2a42]/15 text-red-200'
                  : handGestures.enabled
                  ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/12 bg-[#040406] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Hand
                className={`w-3.5 h-3.5 ${
                  handGestures.status === 'error'
                    ? 'text-[#ff2a42]'
                    : handGestures.enabled
                    ? 'text-emerald-400'
                    : 'text-zinc-400'
                }`}
              />
              <span>
                {handGestures.status === 'loading'
                  ? 'Hands…'
                  : handGestures.status === 'error'
                  ? 'No Cam'
                  : 'Hands'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleMic}
              aria-pressed={micEnabled && speechSupported}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono uppercase tracking-wider rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                micEnabled && speechSupported
                  ? 'border-[#ff2a42]/60 bg-[#ff2a42]/10 text-white'
                  : 'border-white/12 bg-[#040406] text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {micEnabled && speechSupported ? (
                <Mic className="w-3.5 h-3.5 text-[#ff2a42]" />
              ) : (
                <MicOff className="w-3.5 h-3.5" />
              )}
              <span>{micEnabled && speechSupported ? 'Mic' : 'Off'}</span>
            </button>

            <button
              type="button"
              onClick={toggleVoiceMuted}
              aria-pressed={!voiceMuted}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono uppercase tracking-wider rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !voiceMuted
                  ? 'border-white/25 bg-white/5 text-white'
                  : 'border-white/12 bg-[#040406] text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {voiceMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-zinc-200" />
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
              className="bg-[#040406] text-zinc-200 border border-white/15 hover:border-white/30 rounded px-2 py-1 text-xs font-mono focus-visible:outline-none focus-visible:border-[#ff2a42] cursor-pointer"
            >
              {LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* View Mode: Apps | Tasks | Tactical Core */}
        {viewMode === 'apps' ? (
          <section className="flex-1 border border-white/12 bg-[#060609]/95 rounded flex flex-col overflow-hidden min-h-[540px]">
            <AppLauncher />
          </section>
        ) : viewMode === 'tasks' ? (
          <section className="flex-1 border border-white/12 bg-[#060609]/95 rounded flex flex-col overflow-hidden min-h-[540px]">
            <TaskManager
              workflows={workflows}
              activeWorkflowId={activeWorkflowId}
              planningGoal={planningGoal}
              planError={planError}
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
          </section>
        ) : (
          <section className="flex-1 relative border border-white/12 bg-[#050508]/90 hud-crimson-glow rounded flex flex-col justify-between overflow-hidden">
            {/* Precision Corner Brackets */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t border-l border-white/40"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t border-r border-white/40"
            />

            {/* Central Holographic Globe */}
            <div className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 pt-3 pb-4">
              <JarvisGlobeCore
                state={state}
                booted={booted}
                activeStepTag={
                  activeStep ? `STEP ${getStepMarker(activeStepIndex)}` : null
                }
                speechPulse={speechPulse}
                onInteract={handleCoreInteract}
              />

              <div className="mt-3 w-full max-w-[240px]">
                <AcousticWave state={state} pulseTick={speechPulse} />
              </div>

                {/* Active X -> Y -> Z Flow Runner Overlay */}
                {activeWorkflow && (
                  <div className="mt-3 w-full max-w-lg rounded border border-[#ff2a42]/60 bg-[#07070b]/95 p-3 text-left">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono uppercase tracking-wider text-[#ff2a42] truncate">
                          {activeWorkflow.title}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                          {activeWorkflow.steps.filter((s) => s.status === 'done').length}/
                          {activeWorkflow.steps.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={stopWorkflow}
                        className="p-1 text-zinc-500 hover:text-white cursor-pointer"
                        aria-label="Close active flow"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      {activeWorkflow.steps.map((s, idx) => (
                        <div key={s.id} className="inline-flex items-center gap-1">
                          <span
                            className={`font-mono font-semibold ${
                              s.status === 'done'
                                ? 'text-zinc-500'
                                : idx === activeStepIndex
                                ? 'text-[#ff2a42]'
                                : 'text-zinc-600'
                            }`}
                          >
                            {getStepMarker(idx)}
                          </span>
                          <span
                            className={
                              s.status === 'done'
                                ? 'text-zinc-600 line-through'
                                : idx === activeStepIndex
                                ? 'text-white font-medium'
                                : 'text-zinc-400'
                            }
                          >
                            {s.label}
                          </span>
                          {idx < activeWorkflow.steps.length - 1 && (
                            <ArrowRight className="w-3 h-3 text-zinc-700" aria-hidden="true" />
                          )}
                        </div>
                      ))}
                    </div>

                    {activeStep ? (
                      <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-2">
                        {activeStep.output && (
                          <div className="px-2.5 py-2 rounded bg-[#040406] border border-white/10 text-xs text-zinc-200 leading-relaxed">
                            {activeStep.output}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-mono text-zinc-400">
                            {getStepMarker(activeStepIndex)} · {activeStep.label}
                          </span>

                          <div className="flex items-center gap-2 shrink-0">
                            {activeStep.status === 'running' ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#ff2a42]">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Working</span>
                              </span>
                            ) : (
                              <>
                                {activeStep.kind === 'open_link' &&
                                  sanitizeSafeUrl(activeStep.url, true) && (
                                    <a
                                      href={sanitizeSafeUrl(activeStep.url, true)!}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() =>
                                        handleCompleteWaitingStepAndAdvance(
                                          activeWorkflow,
                                          activeStep,
                                          false
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono uppercase font-semibold text-white bg-[#ef233c] hover:bg-[#ff2a42] rounded whitespace-nowrap"
                                    >
                                      <span>Open</span>
                                      <ExternalLink className="w-3 h-3" />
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
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono uppercase font-semibold text-white bg-[#ef233c] hover:bg-[#ff2a42] rounded whitespace-nowrap cursor-pointer"
                                  >
                                    {copiedBanner ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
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
                                      void workFlowFromStep(activeWorkflow, activeStepIndex, false)
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-mono uppercase font-semibold text-white bg-[#ef233c] hover:bg-[#ff2a42] rounded whitespace-nowrap cursor-pointer"
                                  >
                                    <Play className="w-3 h-3 fill-current" />
                                    <span>Run</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={flowBusy}
                                    onClick={() =>
                                      handleCompleteWaitingStepAndAdvance(
                                        activeWorkflow,
                                        activeStep,
                                        true
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono uppercase text-zinc-200 border border-white/20 hover:border-white/50 rounded whitespace-nowrap cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                    <span>Next</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="text-xs font-mono uppercase text-zinc-300">Complete</span>
                        <button
                          type="button"
                          onClick={() => handleStartWorkflow(activeWorkflow)}
                          className="inline-flex items-center gap-1 text-xs font-mono uppercase text-[#ff2a42] hover:text-red-300 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Run Again</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Voice / AI Response & Direct Launch Bar */}
                {(caption || activeAction) && (
                  <div
                    aria-live="polite"
                    className={`mt-3 w-full max-w-lg rounded border px-4 py-3 bg-[#07070b]/95 transition-colors duration-200 ${stateMeta.borderClass}`}
                  >
                    {caption && (
                      <p className="text-sm leading-relaxed text-zinc-100 text-center break-words">
                        {caption}
                      </p>
                    )}

                    {activeAction && sanitizeSafeUrl(activeAction.url, true) && (
                      <div
                        className={`${
                          caption ? 'mt-2.5 pt-2.5 border-t border-white/10' : ''
                        } flex flex-wrap items-center justify-between gap-2.5`}
                      >
                        <span className="text-xs text-zinc-500 font-mono truncate">
                          {activeAction.domain}
                        </span>

                        <a
                          href={sanitizeSafeUrl(activeAction.url, true)!}
                          target={
                            /^(tel:|sms:|mailto:)/i.test(activeAction.url) ? undefined : '_blank'
                          }
                          rel={
                            /^(tel:|sms:|mailto:)/i.test(activeAction.url)
                              ? undefined
                              : 'noopener noreferrer'
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ef233c] hover:bg-[#ff2a42] rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>{activeAction.label}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Command Line */}
              <form
                onSubmit={handleSubmit}
                className="p-3 border-t border-white/12 bg-[#060609]/95 flex items-center gap-2"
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
                  className="flex-1 min-w-0 bg-[#040406] text-zinc-100 placeholder:text-zinc-600 border border-white/15 focus:border-[#ff2a42] rounded px-3.5 py-2.5 text-sm font-mono focus-visible:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={busy || !inputText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-mono uppercase tracking-wider font-semibold text-white bg-[#ef233c] hover:bg-[#ff2a42] disabled:bg-zinc-900 disabled:text-zinc-600 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
          </section>
        )}
      </main>
    </div>
  );
}
