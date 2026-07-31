/** A single step in a walkthrough plan */
export interface Step {
  id: string;
  order: number;
  action: "navigate" | "click" | "type" | "scroll" | "wait" | "screenshot" | "hover" | "select" | "press" | "highlight" | "assert";
  target?: string;
  value?: string | number;
  narration: string;
  /** Extra pause before this step (ms) */
  pauseMs?: number;
}

/** Plan returned by the AI plan generator */
export interface Plan {
  title: string;
  url: string;
  steps: Step[];
  scenes?: Scene[];
  metadata?: {
    estimatedDuration?: number;
  };
}

/** A narrated segment of a walkthrough, grouping steps */
export interface Scene {
  order: number;
  title: string;
  narration: string;
  duration: number;
  zoomTarget?: { x: number; y: number; scale: number };
  stepRange?: [number, number];
}

/** Status of a single recorded step */
export interface StepRecordState {
  id: string;
  order: number;
  action: string;
  narration: string;
  status: "pending" | "running" | "done" | "error";
  errorMessage?: string;
  screenshotPath?: string;
  narrationAudio?: string;
  narrationDuration?: number;
}

/** Full recording session state */
export interface Session {
  id: string;
  status: "created" | "recording" | "assembling" | "complete" | "failed";
  url: string;
  plan: Plan;
  steps: StepRecordState[];
  stepsStatus: StepRecordState[];
  currentStep: number;
  totalSteps: number;
  elapsedMs: number;
  startedAt: number;
  createdAt: number;
  completedAt?: number;
  finalVideo?: string;
  videoUrl?: string;
  error?: string;
  log: string[];
}

/** Plan generation request */
export interface PlanRequest {
  url: string;
  scenario: string;
}

/** Plan generation response */
export interface PlanResponse {
  title: string;
  url: string;
  steps: Step[];
  metadata?: {
    estimatedDuration?: number;
  };
}

/** @deprecated use Plan */
export type ActionPlan = Plan;
/** @deprecated use Session */
export type RecordingSession = Session;
