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

import DatePicker from "@/components/tsx/routes/dashboard/schedule/today/date-picker";

import styles from "./today.module.css";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/pulse/theme.css";
import Search from "@/components/svg/sidebar/search";

const POLL_INTERVAL_IN_MS = 3_000;
const MAX_POLLS = 40;

/**
 * Faz a requisição e devolve o JSON;
 * lança a mensagem de erro da API.
 */
async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw new Error(data?.error ?? "Não foi possível gerar o cronograma.");
  }

  return data as T;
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
      const { id } = await requestJson<{ id: string }>("/api/schedule", {
        method: "POST",
      });

      for (let poll = 0; poll < MAX_POLLS; poll++) {
        await new Promise((resolve) =>
          setTimeout(resolve, POLL_INTERVAL_IN_MS),
        );

        const schedule = await requestJson<ScheduleStatusResponse>(
          `/api/schedule/${id}`,
        );

        if (schedule.status === "failed") {
          break;
        }

        if (schedule.status === "completed") {
          const { events, summary } = schedule;

          setScheduleEvents(events);

          if (events.length > 0) {
            const date = parseEventDate(events[0].start);

            if (date) {
              handleNavigate(date);
            }
          }

          setFeedback(
            `${summary.scheduledUnits} de ${summary.totalUnits} unidades ` +
              `programadas, ${summary.missedReviews} revisão(ões) sem ` +
              `horário e ${summary.freeMinutes} min livres.`,
          );

          return;
        }
      }

      setFeedback("Não foi possível gerar o cronograma.");
    } catch (err) {
      setFeedback(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o cronograma.",
      );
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
        <div className={styles.search_controls}>
          <Search
            events={scheduleEvents}
            onNavigate={handleNavigate}
            onFeedback={setFeedback}
          />

          <DatePicker
            today={today}
            selectedDate={selectedDate}
            onSelect={handleDateSelection}
          />
        </div>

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
