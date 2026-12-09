export type JarvisState = 'sleeping' | 'listening' | 'thinking' | 'speaking';

export interface ExternalAction {
  label: string;
  url: string;
  domain: string;
  appName?: string;
  copyText?: string;
}

export interface LanguageOption {
  code: string;
  label: string;
  shortLabel: string;
}

export type TaskStepKind = 'ai_execute' | 'open_link' | 'copy_text' | 'manual';

export type TaskStepStatus = 'pending' | 'running' | 'waiting' | 'done';

export interface TaskStep {
  id: string;
  label: string;
  kind: TaskStepKind;
  url?: string;
  payload?: string;
  output?: string;
  status: TaskStepStatus;
}

export interface TaskWorkflow {
  id: string;
  title: string;
  steps: TaskStep[];
  createdAt: string;
}

export const DEFAULT_TITLE = 'sir';

export const LANGUAGES: LanguageOption[] = [
  { code: 'en-US', label: 'English (US)', shortLabel: 'EN-US' },
  { code: 'en-IN', label: 'English (India)', shortLabel: 'EN-IN' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', shortLabel: 'HI-IN' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)', shortLabel: 'TE-IN' },
];

export const STATE_META: Record<
  JarvisState,
  {
    label: string;
    accentHex: string;
    textClass: string;
    borderClass: string;
    ringClass: string;
  }
> = {
  sleeping: {
    label: 'Sleeping',
    accentHex: '#4f7ea3',
    textClass: 'text-slate-400',
    borderClass: 'border-slate-700/90',
    ringClass: 'ring-slate-600/30',
  },
  listening: {
    label: 'Listening',
    accentHex: '#06b6d4',
    textClass: 'text-cyan-400',
    borderClass: 'border-cyan-500/60',
    ringClass: 'ring-cyan-400/30',
  },
  thinking: {
    label: 'Thinking',
    accentHex: '#f59e0b',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-500/60',
    ringClass: 'ring-amber-400/30',
  },
  speaking: {
    label: 'Speaking',
    accentHex: '#34d399',
    textClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/60',
    ringClass: 'ring-emerald-400/30',
  },
};

export const STEP_MARKERS = ['X', 'Y', 'Z', 'W', 'V', 'U'];

export function getStepMarker(index: number): string {
  return STEP_MARKERS[index] ?? String(index + 1);
}

export const DEFAULT_WORKFLOWS: TaskWorkflow[] = [
  {
    id: 'wf-research-brief',
    title: 'Topic Research & Action Brief',
    createdAt: 'Starter',
    steps: [
      {
        id: 'step-rb-1',
        label: 'Identify 3 key breakthroughs in robotics this year',
        kind: 'ai_execute',
        payload: 'Summarize 3 notable real-world robotics advances briefly.',
        status: 'pending',
      },
      {
        id: 'step-rb-2',
        label: 'Pick the single most practical takeaway',
        kind: 'ai_execute',
        payload: 'Choose the most practical insight from the previous step and explain why in one sentence.',
        status: 'pending',
      },
      {
        id: 'step-rb-3',
        label: 'Draft a short message to share it',
        kind: 'copy_text',
        payload: 'Turn the previous takeaway into a crisp one-sentence post ready to share.',
        status: 'pending',
      },
    ],
  },
  {
    id: 'wf-social-flow',
    title: 'Social App Sequence',
    createdAt: 'Starter',
    steps: [
      {
        id: 'step-sf-1',
        label: 'Open Instagram',
        kind: 'open_link',
        url: 'https://www.instagram.com/',
        status: 'pending',
      },
      {
        id: 'step-sf-2',
        label: 'Open Reels',
        kind: 'open_link',
        url: 'https://www.instagram.com/reels/',
        status: 'pending',
      },
      {
        id: 'step-sf-3',
        label: 'Draft and copy a reel comment',
        kind: 'copy_text',
        url: 'https://www.instagram.com/reels/',
        payload: 'Write a short, friendly 5-word comment for a great reel.',
        status: 'pending',
      },
    ],
  },
];
