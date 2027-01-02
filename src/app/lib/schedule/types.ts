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

export type ScheduleStatusResponse =
  | { status: "solving" }
  | { status: "failed" }
  | {
      status: "completed";
      events: ScheduleEvent[];
      summary: ScheduleSummary;
    };
