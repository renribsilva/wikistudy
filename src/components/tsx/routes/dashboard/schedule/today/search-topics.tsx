"use client";

import { useState, type SubmitEvent, type ReactNode } from "react";

import type { ScheduleEvent } from "@/app/lib/schedule/types";

import styles from "./today.module.css";

interface ScheduleSearchResult {
  id: string;
  title: string;
  start: Date | null;
  allDay: boolean;
  dateLabel: string;
}

interface DateRange {
  start: Date;
  end: Date;
}

interface SearchProps {
  events: ScheduleEvent[];
  onNavigate: (date: Date) => void;
  onFeedback: (message: string) => void;
  children?: ReactNode;
}

/**
 * Normaliza textos para permitir pesquisas
 * sem diferenciar acentos ou maiúsculas.
 */
function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

/**
 * Converte uma data para Date.
 *
 * Formatos aceitos:
 * DD/MM/AAAA
 * AAAA-MM-DD
 */
function parseDateQuery(value: string): Date | null {
  const query = value.trim();

  const brazilianDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(query);
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(query);

  if (!brazilianDate && !isoDate) {
    return null;
  }

  const day = Number(brazilianDate ? brazilianDate[1] : isoDate![3]);
  const month = Number(brazilianDate ? brazilianDate[2] : isoDate![2]);
  const year = Number(brazilianDate ? brazilianDate[3] : isoDate![1]);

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

/**
 * Converte uma data de evento para Date.
 *
 * Datas sem horário são interpretadas no horário local.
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

/**
 * Identifica pesquisas por intervalo:
 *
 * 01/03/2027 até 15/03/2027
 * 01/03/2027 a 15/03/2027
 */
function parseDateRange(value: string): DateRange | null | undefined {
  const match = /^(.+?)\s+(?:até|a)\s+(.+)$/i.exec(value.trim());

  if (!match) {
    return undefined;
  }

  const start = parseDateQuery(match[1]);
  const end = parseDateQuery(match[2]);

  if (!start || !end || start > end) {
    return null;
  }

  end.setHours(23, 59, 59, 999);

  return { start, end };
}

/**
 * Verifica se a pesquisa corresponde a uma data específica.
 */
function isDateQuery(value: string): boolean {
  return /^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(value.trim());
}

/**
 * Formata a data de um evento.
 */
function formatEventDate(date: Date | null, allDay: boolean): string {
  if (!date) {
    return "Data não definida";
  }

  const options: Intl.DateTimeFormatOptions = allDay
    ? { dateStyle: "long" }
    : { dateStyle: "short", timeStyle: "short" };

  return new Intl.DateTimeFormat("pt-BR", options).format(date);
}

/**
 * Transforma um evento em resultado de pesquisa.
 */
function formatSearchResult(event: ScheduleEvent): ScheduleSearchResult {
  const start = parseEventDate(event.start);

  return {
    id: event.id,
    title: event.title || "Evento sem título",
    start,
    allDay: event.allDay ?? false,
    dateLabel: formatEventDate(start, event.allDay ?? false),
  };
}

/**
 * Retorna os termos pesquisáveis de um evento.
 */
function getSearchableContent(event: ScheduleEvent): string {
  const extendedProps = event.extendedProps ?? {};

  const keywords = Array.isArray(extendedProps.keywords)
    ? extendedProps.keywords.join(" ")
    : String(extendedProps.keywords ?? "");

  const start = parseEventDate(event.start);

  const searchableContent = [
    event.title,
    event.start,
    event.end,
    start?.toLocaleDateString("pt-BR"),
    extendedProps.description,
    extendedProps.location,
    extendedProps.category,
    keywords,
  ];

  return normalizeText(
    searchableContent.map((value) => String(value ?? "")).join(" "),
  );
}

export default function Search({
  events,
  onNavigate,
  onFeedback,
  children,
}: SearchProps) {
  const [query, setQuery] = useState("");

  const [results, setResults] = useState<ScheduleSearchResult[]>([]);

  /**
   * Limpa os resultados anteriores.
   */
  function clearSearch(): void {
    setResults([]);
    onFeedback("");
  }

  /**
   * Pesquisa datas, intervalos e eventos.
   */
  function handleSearch(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();

    const searchTerm = query.trim();

    if (!searchTerm) {
      setResults([]);
      onFeedback("Digite um evento ou uma data para pesquisar.");
      return;
    }

    /*
     * Pesquisa por intervalo de datas.
     */
    if (/\s+(?:até|a)\s+/i.test(searchTerm)) {
      const range = parseDateRange(searchTerm);

      if (!range) {
        setResults([]);
        onFeedback("Intervalo de datas inválido.");
        return;
      }

      onNavigate(range.start);

      const matchingEvents = events.filter((calendarEvent) => {
        const eventStart = parseEventDate(calendarEvent.start);

        if (!eventStart) {
          return false;
        }

        const eventEnd = parseEventDate(calendarEvent.end) ?? eventStart;

        return eventStart <= range.end && eventEnd >= range.start;
      });

      const formattedResults = matchingEvents.map(formatSearchResult);

      setResults(formattedResults);

      onFeedback(
        `${formattedResults.length} evento(s) encontrado(s) no período.`,
      );

      return;
    }

    /*
     * Pesquisa por uma data específica.
     */
    if (isDateQuery(searchTerm)) {
      const date = parseDateQuery(searchTerm);

      if (!date) {
        setResults([]);
        onFeedback("Data inválida. Utilize DD/MM/AAAA.");
        return;
      }

      onNavigate(date);
      setResults([]);

      onFeedback(
        `Calendário direcionado para ${date.toLocaleDateString("pt-BR")}.`,
      );

      return;
    }

    /*
     * Pesquisa textual nos eventos.
     */
    const normalizedQuery = normalizeText(searchTerm);

    const matchingEvents = events.filter((calendarEvent) =>
      getSearchableContent(calendarEvent).includes(normalizedQuery),
    );

    const formattedResults = matchingEvents.map(formatSearchResult);

    setResults(formattedResults);

    if (formattedResults.length === 0) {
      onFeedback(
        events.length === 0
          ? "Ainda não existem atividades cadastradas no calendário."
          : "Nenhum evento encontrado.",
      );

      return;
    }

    onFeedback(`${formattedResults.length} evento(s) encontrado(s).`);
  }

  /**
   * Navega até a data do evento selecionado.
   */
  function handleResultClick(result: ScheduleSearchResult): void {
    if (result.start) {
      onNavigate(result.start);
    }

    setQuery("");
    setResults([]);

    onFeedback(`Evento selecionado: ${result.title}.`);
  }

  return (
    <>
      <form
        className={styles.search_form}
        role="search"
        onSubmit={handleSearch}
      >
        <label className={styles.search_label} htmlFor="schedule-search">
          Pesquisar datas e eventos
        </label>

        <div className={styles.search_controls}>
          <input
            id="schedule-search"
            className={styles.search_input}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              clearSearch();
            }}
            placeholder="Ex.: Matemática, ENEM ou 15/03/2027"
            autoComplete="off"
            aria-label="Pesquisar eventos ou datas"
          />

          {children}

          <button className={styles.search_button} type="submit">
            Buscar
          </button>
        </div>
      </form>

      {results.length > 0 && (
        <div className={styles.search_results} aria-live="polite">
          {results.map((result) => (
            <button
              key={result.id}
              type="button"
              className={styles.search_result}
              onClick={() => handleResultClick(result)}
            >
              <span className={styles.search_result_title}>{result.title}</span>

              <span className={styles.search_result_date}>
                {result.dateLabel}
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
