"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./today.module.css";

interface DatePickerProps {
  today: Date;
  selectedDate: Date;
  onSelect: (date: Date) => void;
}

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/**
 * Compara duas datas ignorando o horário.
 */
function isSameDay(first: Date, second: Date): boolean {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

/**
 * Retorna os 42 dias necessários para montar
 * uma grade mensal completa, começando na segunda-feira.
 */
function getCalendarDays(date: Date): Date[] {
  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDay = new Date(year, month, 1);
  const offset = (firstDay.getDay() + 6) % 7;

  return Array.from({ length: 42 }, (_, index) => {
    return new Date(year, month, index - offset + 1);
  });
}

export default function DatePicker({
  today,
  selectedDate,
  onSelect,
}: DatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);

  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
  );

  const datePickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  /**
   * Fecha o seletor quando o usuário clica fora dele
   * ou pressiona Escape.
   */
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent): void {
      if (
        datePickerRef.current &&
        !datePickerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  /**
   * Abre ou fecha o seletor.
   */
  function handleToggle(): void {
    if (!isOpen) {
      setVisibleMonth(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1),
      );
    }

    setIsOpen((current) => !current);
  }

  /**
   * Navega para o mês anterior ou seguinte.
   */
  function changeVisibleMonth(offset: number): void {
    setVisibleMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1),
    );
  }

  /**
   * Seleciona uma data.
   */
  function handleDateSelection(date: Date): void {
    setIsOpen(false);
    onSelect(date);
    triggerRef.current?.focus();
  }

  /**
   * Retorna para a data atual.
   */
  function handleToday(): void {
    handleDateSelection(today);
  }

  const calendarDays = getCalendarDays(visibleMonth);

  return (
    <div className={styles.date_picker} ref={datePickerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.date_picker_trigger}
        aria-label="Abrir seletor de datas"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title="Selecionar data"
        onClick={handleToggle}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </button>

      {isOpen && (
        <div
          className={styles.date_picker_popover}
          role="dialog"
          aria-label="Selecionar data"
        >
          <div className={styles.date_picker_header}>
            <button
              type="button"
              onClick={() => changeVisibleMonth(-1)}
              aria-label="Mês anterior"
            >
              ‹
            </button>

            <strong aria-live="polite">
              {visibleMonth.toLocaleDateString("pt-BR", {
                month: "long",
                year: "numeric",
              })}
            </strong>

            <button
              type="button"
              onClick={() => changeVisibleMonth(1)}
              aria-label="Próximo mês"
            >
              ›
            </button>
          </div>

          <div className={styles.date_picker_weekdays}>
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className={styles.date_picker_days}>
            {calendarDays.map((date) => {
              const isToday = isSameDay(date, today);
              const isSelected = isSameDay(date, selectedDate);

              const isCurrentMonth =
                date.getMonth() === visibleMonth.getMonth();

              const className = [
                styles.date_picker_day,
                !isCurrentMonth ? styles.date_picker_outside : "",
                isToday ? styles.date_picker_today : "",
                isSelected ? styles.date_picker_selected : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <button
                  key={`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`}
                  type="button"
                  className={className}
                  onClick={() => handleDateSelection(date)}
                  aria-label={date.toLocaleDateString("pt-BR")}
                  aria-pressed={isSelected}
                  aria-current={isToday ? "date" : undefined}
                  tabIndex={isCurrentMonth ? 0 : -1}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <div className={styles.date_picker_footer}>
            <button type="button" onClick={handleToday}>
              Hoje
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
