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
  { code: 'en-US', label: 'EN-US', shortLabel: 'EN-US' },
  { code: 'en-IN', label: 'EN-IN', shortLabel: 'EN-IN' },
  { code: 'hi-IN', label: 'हिन्दी', shortLabel: 'HI' },
  { code: 'te-IN', label: 'తెలుగు', shortLabel: 'TE' },
];

export const STATE_META: Record<
  JarvisState,
  {
    label: string;
    accentHex: string;
    textClass: string;
    borderClass: string;
  }
> = {
  sleeping: {
    label: 'Standby',
    accentHex: '#9ca3af',
    textClass: 'text-zinc-400',
    borderClass: 'border-white/15',
  },
  listening: {
    label: 'Listening',
    accentHex: '#ff2a42',
    textClass: 'text-[#ff2a42]',
    borderClass: 'border-[#ff2a42]/60',
  },
  thinking: {
    label: 'Processing',
    accentHex: '#f59e0b',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-400/60',
  },
  speaking: {
    label: 'Speaking',
    accentHex: '#ffffff',
    textClass: 'text-white',
    borderClass: 'border-white/50',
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
