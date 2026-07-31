export interface GeneratedPlan {
  title: string;
  url: string;
  steps: Array<{
    id: string;
    order: number;
    action: string;
    target?: string;
    value?: string | number;
    narration: string;
    expected?: string;
  }>;
  metadata?: {
    estimatedDuration?: number;
  };
}

export function generatePlan(url: string, scenario: string): Promise<GeneratedPlan>;
