export interface ScheduleEvent {
  id: string;
  title: string;
  start: Date | string;
  end?: Date | string;
  allDay?: boolean;

  extendedProps?: {
    description?: string;
    location?: string;
    category?: string;
    keywords?: string[] | string;
    [key: string]: unknown;
  };
}

export interface ScheduleSummary {
  scheduledUnits: number;
  totalUnits: number;
  missedReviews: number;
  freeMinutes: number;
}

/** Resposta de `/api/schedule`: o que está gravado e a situação do cálculo. */
export interface ScheduleStatusResponse {
  status: "empty" | "solving" | "failed" | "completed";
  events: ScheduleEvent[];
  /** Só na consulta que acabou de gravar um cálculo novo. */
  summary?: ScheduleSummary;
}
