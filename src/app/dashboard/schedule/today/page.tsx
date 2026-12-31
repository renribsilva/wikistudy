"use client";

import FullCalendar from "@fullcalendar/react";
import themePlugin from "@fullcalendar/react/themes/pulse";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import ptBrLocale from "@fullcalendar/react/locales/pt-br";
import styles from "./today.module.css";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/pulse/theme.css";

export default function ScheduleTodayPage() {
  return (
    <div className={styles.schedule_calendar}>
      <FullCalendar
        plugins={[themePlugin, timeGridPlugin, listPlugin]}
        locale={ptBrLocale}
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
          end: "timeGridDay,timeGridWeek,listWeek",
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
  );
}
