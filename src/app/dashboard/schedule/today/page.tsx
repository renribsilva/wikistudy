"use client";

import FullCalendar, { useCalendarController } from "@fullcalendar/react";

import themePlugin from "@fullcalendar/react/themes/pulse";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import ptBrLocale from "@fullcalendar/react/locales/pt-br";

import { useEffect, useState } from "react";

import type {
  ScheduleEvent,
  ScheduleStatusResponse,
} from "@/app/lib/schedule/types";

import Search from "@/components/tsx/routes/dashboard/schedule/today/search-topics";
import DatePicker from "@/components/tsx/routes/dashboard/schedule/today/date-picker";

import styles from "./today.module.css";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/pulse/theme.css";

const POLL_INTERVAL_IN_MS = 3_000;
const MAX_POLLS = 40;

/**
 * Faz a requisição e devolve a resposta;
 * lança a mensagem de erro da API.
 */
async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    throw new Error(data?.error ?? "Não foi possível acessar o cronograma.");
  }

  return response;
}

async function loadSchedule(): Promise<ScheduleStatusResponse> {
  return (await request("/api/schedule")).json();
}

/** Consulta até o cálculo sair de `solving` ou o tempo acabar. */
async function waitForSchedule(
  first: ScheduleStatusResponse,
  isCancelled: () => boolean = () => false,
): Promise<ScheduleStatusResponse> {
  let schedule = first;

  for (let poll = 0; poll < MAX_POLLS; poll++) {
    if (schedule.status !== "solving" || isCancelled()) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_IN_MS));
    schedule = await loadSchedule();
  }

  return schedule;
}

function errorMessage(err: unknown): string {
  return err instanceof Error
    ? err.message
    : "Não foi possível acessar o cronograma.";
}

/**
 * Converte uma data de evento para Date.
 */
function parseEventDate(value: Date | string | undefined): Date | null {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

export default function ScheduleTodayPage() {
  const calendarController = useCalendarController();

  const [feedback, setFeedback] = useState("");

  const [scheduleEvents, setScheduleEvents] = useState<ScheduleEvent[]>([]);

  const [isGenerating, setIsGenerating] = useState(false);

  /**
   * Referência compartilhada de hoje.
   *
   * O mesmo valor é passado para o DatePicker
   * e para a propriedade now do FullCalendar.
   */
  const [today, setToday] = useState(() => new Date());

  const [selectedDate, setSelectedDate] = useState(today);

  /**
   * Atualiza a referência de hoje quando o dia muda.
   */
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    function scheduleNextUpdate() {
      const now = new Date();

      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );

      const millisecondsUntilMidnight = nextMidnight.getTime() - now.getTime();

      timeoutId = setTimeout(() => {
        setToday(new Date());
        scheduleNextUpdate();
      }, millisecondsUntilMidnight);
    }

    scheduleNextUpdate();

    return () => clearTimeout(timeoutId);
  }, []);

  /**
   * Abre o calendário com o que já está gravado e retoma um cálculo que
   * tenha ficado pendente.
   */
  useEffect(() => {
    let cancelled = false;

    async function loadSaved() {
      try {
        const first = await loadSchedule();

        if (cancelled) {
          return;
        }

        setScheduleEvents(first.events);

        if (first.status !== "solving") {
          if (first.status === "failed") {
            setFeedback("Não foi possível gerar o cronograma.");
          }

          return;
        }

        setIsGenerating(true);
        setFeedback("Gerando cronograma...");

        const schedule = await waitForSchedule(first, () => cancelled);

        if (cancelled) {
          return;
        }

        setScheduleEvents(schedule.events);
        setFeedback(
          schedule.status === "completed"
            ? "Cronograma atualizado."
            : "Não foi possível gerar o cronograma.",
        );
        setIsGenerating(false);
      } catch (err) {
        if (!cancelled) {
          setFeedback(errorMessage(err));
          setIsGenerating(false);
        }
      }
    }

    loadSaved();

    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * A grade abre na primeira sessão,
   * para ela não ficar fora da tela.
   */
  const firstStart = parseEventDate(scheduleEvents[0]?.start);

  const scrollTime = `${String(firstStart?.getHours() ?? 6).padStart(2, "0")}:00:00`;

  /**
   * Navega o calendário para uma data.
   */
  function handleNavigate(date: Date): void {
    calendarController.gotoDate(date);
    setSelectedDate(date);
  }

  /**
   * Seleciona uma data pelo DatePicker.
   */
  function handleDateSelection(date: Date): void {
    handleNavigate(date);

    setFeedback(
      `Calendário direcionado para ${date.toLocaleDateString("pt-BR")}.`,
    );
  }

  /**
   * Pede um cronograma e consulta até o solver terminar.
   */
  async function handleGenerate(): Promise<void> {
    setIsGenerating(true);
    setFeedback("Gerando cronograma...");

    try {
      await request("/api/schedule", { method: "POST" });

      const { status, events, summary } = await waitForSchedule(
        await loadSchedule(),
      );

      setScheduleEvents(events);

      if (status !== "completed") {
        setFeedback("Não foi possível gerar o cronograma.");
        return;
      }

      // Vai para a primeira sessão futura: as anteriores ficam gravadas.
      const next = events
        .map((event) => parseEventDate(event.start))
        .find((date) => date && date > new Date());

      if (next) {
        handleNavigate(next);
      }

      setFeedback(
        summary
          ? `${summary.scheduledUnits} de ${summary.totalUnits} unidades ` +
              `programadas, ${summary.missedReviews} revisão(ões) sem ` +
              `horário e ${summary.freeMinutes} min livres.`
          : "Cronograma atualizado.",
      );
    } catch (err) {
      setFeedback(errorMessage(err));
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className={styles.schedule_page}>
      <section
        className={styles.search_section}
        aria-label="Pesquisa do cronograma"
      >
        <Search
          events={scheduleEvents}
          onNavigate={handleNavigate}
          onFeedback={setFeedback}
        >
          <DatePicker
            today={today}
            selectedDate={selectedDate}
            onSelect={handleDateSelection}
          />
        </Search>

        <button
          type="button"
          className={styles.generate_button}
          onClick={handleGenerate}
          disabled={isGenerating}
        >
          {isGenerating ? "Gerando..." : "Gerar cronograma"}
        </button>

        {feedback && (
          <p className={styles.search_feedback} role="status">
            {feedback}
          </p>
        )}
      </section>

      <div className={styles.schedule_calendar}>
        <FullCalendar
          controller={calendarController}
          plugins={[themePlugin, timeGridPlugin, listPlugin]}
          events={scheduleEvents}
          scrollTime={scrollTime}
          locale={ptBrLocale}
          now={today}
          toolbarLayout="none"
          toolbarClass={styles.toolbar}
          toolbarSectionClass={({ name }) =>
            name === "start"
              ? styles.toolbar_start
              : name === "center"
                ? styles.toolbar_center
                : styles.toolbar_end
          }
          headerToolbar={{
            start: "add prev,today,next",
            center: "title",
            end: "",
          }}
          buttons={{
            add: {
              text: "Inserir Atividade",
              isPrimary: true,
              click() {
                alert("Inserir atividade...");
              },
            },
          }}
          initialView="timeGridDay"
        />
      </div>
    </div>
  );
}
