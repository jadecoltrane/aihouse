export interface WorkbenchDecisionEvent {
  seq: number;
  cardId: string;
  decision: "continue" | "redirect" | "pause" | "harvest-keep";
  note: string | null;
  decidedAt: string;
  seen: boolean;
}

export function resolveWorkbenchStateDir(env?: Record<string, string | undefined>): string;
export function decisionEventKey(ev: Partial<WorkbenchDecisionEvent>): string;
export function readPrivateWorkbenchDecisions(stateDir?: string): { events: WorkbenchDecisionEvent[] };
export function appendPrivateWorkbenchDecision(
  stateDir: string,
  ev: {
    cardId: string;
    decision: "continue" | "redirect" | "pause" | "harvest-keep";
    note: string | null;
    decidedAt: string;
    seen: boolean;
  },
): { seq: number; duplicate?: boolean };
