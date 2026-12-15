"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { CancelReservationForm, ReservationForm } from "@/components/reservation-forms";
import type { ActionState } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type FormAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;
type UpdateAction = (id: string, previous: ActionState, formData: FormData) => Promise<ActionState>;
type CancelAction = (id: string, previous: ActionState, formData: FormData) => Promise<ActionState>;
type SpaceOption = {
  id: string;
  name: string;
  is_active: boolean;
  opens_at: string;
  closes_at: string;
  capacity: number;
  rules: string;
};
type CalendarEvent = {
  id: string;
  title: string;
  reserved_on: string;
  reservable_space_id: string;
  space_name: string;
  owner_name: string | null;
  unit_label: string | null;
  can_manage: boolean;
};
type CalendarCell = { date: string; day: number; currentMonth: boolean; today: boolean };

const weekDays = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

function dayLabel(value: string) {
  return formatDate(`${value}T12:00:00-03:00`, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function ReservationCalendar({
  cells,
  events,
  spaces,
  today,
  createAction,
  updateAction,
  cancelAction,
}: {
  cells: CalendarCell[];
  events: CalendarEvent[];
  spaces: SpaceOption[];
  today: string;
  createAction: FormAction;
  updateAction: UpdateAction;
  cancelAction: CancelAction;
}) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const eventsByDay = useMemo(() => {
    const grouped = new Map<string, CalendarEvent[]>();
    for (const event of events) grouped.set(event.reserved_on, [...(grouped.get(event.reserved_on) ?? []), event]);
    return grouped;
  }, [events]);
  const selectedEvents = selectedDay ? eventsByDay.get(selectedDay) ?? [] : [];
  const reservedSpaceIds = new Set(selectedEvents.map((event) => event.reservable_space_id));
  const availableSpaces = spaces.filter((space) => space.is_active && !reservedSpaceIds.has(space.id));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedDay && dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLButtonElement>(".dialog-close")?.focus();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [selectedDay]);

  return (
    <>
      <div className="calendar-grid" aria-label="Calendário de reservas">
        {weekDays.map((day) => <div className="calendar-day-name" key={day}>{day}</div>)}
        {cells.map((cell) => {
          const dayEvents = eventsByDay.get(cell.date) ?? [];
          const description = dayEvents.length
            ? `${dayLabel(cell.date)}. ${dayEvents.length} ${dayEvents.length === 1 ? "reserva" : "reservas"}. Clique para ver os detalhes.`
            : `${dayLabel(cell.date)}. ${cell.date >= today ? "Clique para ver os espaços e reservar este dia." : "Sem reserva para este dia."}`;
          return (
            <button
              className={`calendar-cell${cell.currentMonth ? "" : " is-outside"}${cell.today ? " is-today" : ""}`}
              type="button"
              aria-label={description}
              aria-haspopup="dialog"
              aria-pressed={selectedDay === cell.date}
              key={cell.date}
              onClick={() => setSelectedDay(cell.date)}
            >
              <span className="calendar-number">{cell.day}</span>
              {dayEvents.slice(0, 2).map((event) => (
                <span className="calendar-event" key={event.id} aria-hidden="true">
                  {event.space_name} · {event.title}{event.unit_label ? ` · ${event.unit_label}` : ""}
                </span>
              ))}
              {dayEvents.length > 2 && <span className="calendar-event" aria-hidden="true">+ {dayEvents.length - 2} reservas</span>}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <dialog
          className="reservation-dialog"
          ref={dialogRef}
          aria-labelledby="reservation-dialog-title"
          onCancel={(event) => { event.preventDefault(); setSelectedDay(null); }}
          onClose={() => setSelectedDay(null)}
          onClick={(event) => { if (event.target === event.currentTarget) setSelectedDay(null); }}
        >
          <div className="reservation-dialog-head">
            <div><p className="section-label">Agenda do condomínio</p><h2 id="reservation-dialog-title">{dayLabel(selectedDay)}</h2></div>
            <button className="icon-button dialog-close" type="button" aria-label="Fechar" onClick={() => setSelectedDay(null)}><X size={18} /></button>
          </div>
          {selectedEvents.length ? (
            <section aria-label="Reservas deste dia" className="dialog-reservations">
              {selectedEvents.map((event) => (
                <article className="dialog-reservation" key={event.id}>
                  <span className="list-icon"><CalendarDays size={16} /></span>
                  <div className="list-item-main"><h3>{event.title}</h3><p className="muted small">{event.space_name} · Dia inteiro</p>{event.owner_name && <p className="muted small">{event.owner_name}{event.unit_label ? ` · ${event.unit_label}` : ""}</p>}</div>
                  {event.can_manage && <details className="edit-details dialog-edit"><summary>Editar ou cancelar</summary><div className="dialog-edit-forms"><ReservationForm action={updateAction.bind(null, event.id)} spaces={spaces} current={{ id: event.id, title: event.title, reservable_space_id: event.reservable_space_id, reserved_on: event.reserved_on }} reservedOn={event.reserved_on} compact /><CancelReservationForm action={cancelAction.bind(null, event.id)} /></div></details>}
                </article>
              ))}
            </section>
          ) : (
            <p className="muted small">{selectedDay >= today ? "Este dia está livre." : "Não há reservas neste dia."}</p>
          )}

          {selectedDay >= today && availableSpaces.length > 0 ? (
            <section className="dialog-booking"><div className="panel-head"><div><p className="section-label">Nova reserva</p><h3>Reservar este dia</h3></div></div><ReservationForm action={createAction} spaces={availableSpaces} reservedOn={selectedDay} /></section>
          ) : selectedDay >= today && spaces.some((space) => space.is_active) ? (
            <p className="form-status" data-kind="info" role="status">Todos os espaços ativos já estão reservados neste dia.</p>
          ) : selectedDay >= today ? (
            <p className="muted small">A administração ainda não cadastrou espaços para reserva.</p>
          ) : null}
        </dialog>
      )}
    </>
  );
}
