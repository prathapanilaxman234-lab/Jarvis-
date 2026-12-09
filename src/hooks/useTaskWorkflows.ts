import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_WORKFLOWS,
  TaskStep,
  TaskStepKind,
  TaskWorkflow,
} from '../types/jarvis';
import { inferTaskStep, sanitizeSafeUrl } from '../utils/skills';

const STORAGE_KEY = 'jarvis_task_flows_v2';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadWorkflows(): TaskWorkflow[] {
  if (typeof window === 'undefined') return DEFAULT_WORKFLOWS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WORKFLOWS;
    const parsed = JSON.parse(raw) as TaskWorkflow[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((wf) => ({
        ...wf,
        steps: Array.isArray(wf.steps)
          ? wf.steps.map((s) => ({
              ...s,
              url: sanitizeSafeUrl(s.url, true) ?? undefined,
            }))
          : [],
      }));
    }
  } catch {
    // Fallback to default workflows
  }
  return DEFAULT_WORKFLOWS;
}

export interface PlannedStepInput {
  label: string;
  kind: TaskStepKind;
  url?: string;
  payload?: string;
}

export function useTaskWorkflows() {
  const [workflows, setWorkflows] = useState<TaskWorkflow[]>(loadWorkflows);
  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows));
    } catch {
      // Ignore storage quota errors
    }
  }, [workflows]);

  const activeWorkflow = workflows.find((w) => w.id === activeWorkflowId) ?? null;

  const createWorkflow = useCallback((title: string, rawSteps: string[]): TaskWorkflow => {
    const steps: TaskStep[] = rawSteps
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => ({
        id: makeId('step'),
        status: 'pending',
        ...inferTaskStep(label),
      }));

    const next: TaskWorkflow = {
      id: makeId('wf'),
      title: title.trim() || 'Task Flow',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      steps,
    };

    setWorkflows((prev) => [next, ...prev]);
    return next;
  }, []);

  const addPlannedWorkflow = useCallback(
    (title: string, plannedSteps: PlannedStepInput[]): TaskWorkflow => {
      const steps: TaskStep[] = plannedSteps.map((s) => ({
        id: makeId('step'),
        label: s.label,
        kind: s.kind,
        url: sanitizeSafeUrl(s.url, true) ?? undefined,
        payload: s.payload,
        status: 'pending',
      }));

      const next: TaskWorkflow = {
        id: makeId('wf'),
        title: title.trim() || 'Planned Flow',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        steps,
      };

      setWorkflows((prev) => [next, ...prev]);
      return next;
    },
    []
  );

  const deleteWorkflow = useCallback((workflowId: string) => {
    setWorkflows((prev) => prev.filter((w) => w.id !== workflowId));
    setActiveWorkflowId((prev) => (prev === workflowId ? null : prev));
  }, []);

  const updateStep = useCallback(
    (workflowId: string, stepId: string, patch: Partial<TaskStep>) => {
      setWorkflows((prev) =>
        prev.map((w) =>
          w.id !== workflowId
            ? w
            : {
                ...w,
                steps: w.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
              }
        )
      );
    },
    []
  );

  const toggleStepDone = useCallback((workflowId: string, stepId: string) => {
    setWorkflows((prev) =>
      prev.map((w) =>
        w.id !== workflowId
          ? w
          : {
              ...w,
              steps: w.steps.map((s) =>
                s.id === stepId
                  ? { ...s, status: s.status === 'done' ? 'pending' : 'done' }
                  : s
              ),
            }
      )
    );
  }, []);

  const resetWorkflow = useCallback((workflowId: string) => {
    setWorkflows((prev) =>
      prev.map((w) =>
        w.id !== workflowId
          ? w
          : {
              ...w,
              steps: w.steps.map((s) => ({
                ...s,
                status: 'pending',
                output: undefined,
              })),
            }
      )
    );
  }, []);

  const addStepToWorkflow = useCallback((workflowId: string, rawLabel: string) => {
    const trimmed = rawLabel.trim();
    if (!trimmed) return;
    const newStep: TaskStep = {
      id: makeId('step'),
      status: 'pending',
      ...inferTaskStep(trimmed),
    };
    setWorkflows((prev) =>
      prev.map((w) =>
        w.id !== workflowId ? w : { ...w, steps: [...w.steps, newStep] }
      )
    );
  }, []);

  const removeStepFromWorkflow = useCallback((workflowId: string, stepId: string) => {
    setWorkflows((prev) =>
      prev.map((w) =>
        w.id !== workflowId
          ? w
          : { ...w, steps: w.steps.filter((s) => s.id !== stepId) }
      )
    );
  }, []);

  const startWorkflow = useCallback((workflowId: string) => {
    setActiveWorkflowId(workflowId);
  }, []);

  const stopWorkflow = useCallback(() => {
    setActiveWorkflowId(null);
  }, []);

  return {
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
  };
}
