import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, Plus } from "lucide-react";
import { ReservationCalendar } from "@/components/reservation-calendar";
import { SpaceForm, SpaceToggleForm } from "@/components/reservation-forms";
import { cancelReservationAction, createReservationAction, createSpaceAction, updateReservationAction, updateSpaceAction, updateSpaceDetailsAction } from "@/app/reservation-actions";
import { requireTenant } from "@/lib/tenant";
import { occupiedSlotsWithoutDetails, reservationDetailsForViewer, reservationSlotKey, type OccupiedSlot } from "@/lib/reservation-occupancy";
import { localMonthRange, monthGridStart, monthLabel, offsetMonth } from "@/lib/utils";

type SpaceRow = { id: string; name: string; is_active: boolean; opens_at: string; closes_at: string; capacity: number; rules: string };
type ReservationRow = OccupiedSlot & { id: string; title: string; condominium_id: string; created_by: string };
type ProfileRow = { id: string; full_name: string };
type MembershipRow = { id: string; user_id: string; requested_unit: string };
type UnitLink = { membership_id: string; unit_id: string };
type UnitRow = { id: string; label: string };

function utcKey(value: Date) {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

function saoPauloToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export default async function ReservationsPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { supabase, condominium, user, membership } = await requireTenant(slug);
  const isAdmin = membership.role === "admin";
  const selectedMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month ?? "") ? query.month! : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(new Date());
  const { date } = localMonthRange(selectedMonth);
  const nextMonth = offsetMonth(selectedMonth, 1);
  const monthStart = `${selectedMonth}-01`;
  const monthEnd = `${nextMonth}-01`;
  const detailsQuery = supabase.from("reservations")
    .select("id,title,reserved_on,reservable_space_id,condominium_id,created_by")
    .eq("condominium_id", condominium.id).eq("status", "active").gte("reserved_on", monthStart).lt("reserved_on", monthEnd).order("reserved_on");
  const [spacesResult, reservationsResult, occupancyResult] = await Promise.all([
    supabase.from("reservable_spaces").select("id,name,is_active,opens_at,closes_at,capacity,rules").eq("condominium_id", condominium.id).order("name"),
    isAdmin ? detailsQuery : detailsQuery.eq("created_by", user.id),
    supabase.rpc("list_reservation_occupancy", { p_condominium_id: condominium.id, p_start: monthStart, p_end: monthEnd }),
  ]);
  const spaces = (spacesResult.data ?? []) as unknown as SpaceRow[];
  const reservations = reservationDetailsForViewer((reservationsResult.data ?? []) as ReservationRow[], {
    condominiumId: condominium.id,
    userId: user.id,
    isAdmin,
  });
  const profileIds = [...new Set(reservations.map((item) => item.created_by))];
  const [profilesResult, membershipsResult] = profileIds.length ? await Promise.all([
    supabase.from("profiles").select("id,full_name").in("id", profileIds),
    supabase.from("memberships").select("id,user_id,requested_unit").eq("condominium_id", condominium.id).eq("status", "active").in("user_id", profileIds),
  ]) : [{ data: [] }, { data: [] }];
  const people = (profilesResult.data ?? []) as unknown as ProfileRow[];
  const members = (membershipsResult.data ?? []) as unknown as MembershipRow[];
  const memberIds = members.map((item) => item.id);
  const unitLinksResult = memberIds.length ? await supabase.from("unit_memberships").select("membership_id,unit_id").eq("condominium_id", condominium.id).in("membership_id", memberIds) : { data: [] };
  const unitLinks = (unitLinksResult.data ?? []) as unknown as UnitLink[];
  const unitIds = [...new Set(unitLinks.map((item) => item.unit_id))];
  const unitRowsResult = unitIds.length ? await supabase.from("units").select("id,label").eq("condominium_id", condominium.id).in("id", unitIds) : { data: [] };
  const unitRows = (unitRowsResult.data ?? []) as unknown as UnitRow[];
  const peopleMap = new Map(people.map((item) => [item.id, item.full_name]));
  const unitById = new Map(unitRows.map((item) => [item.id, item.label]));
  const labelsByUser = new Map(members.map((item) => [item.user_id, item.requested_unit]));
  for (const unitLink of unitLinks) {
    const member = members.find((item) => item.id === unitLink.membership_id);
    if (member && unitById.get(unitLink.unit_id)) labelsByUser.set(member.user_id, unitById.get(unitLink.unit_id)!);
  }
  const spaceById = new Map(spaces.map((item) => [item.id, item]));
  const calendarEvents = reservations.map((item) => ({
    id: item.id,
    title: item.title,
    reserved_on: item.reserved_on,
    reservable_space_id: item.reservable_space_id,
    space_name: spaceById.get(item.reservable_space_id)?.name ?? "Espaço comum",
    owner_name: peopleMap.get(item.created_by) ?? "Morador",
    unit_label: labelsByUser.get(item.created_by) ?? null,
    can_manage: isAdmin || item.created_by === user.id,
  }));

  const occupancy = (occupancyResult.data ?? []) as OccupiedSlot[];
  const occupiedEvents = occupiedSlotsWithoutDetails(occupancy, reservations).map((item) => ({
    id: `occupied:${reservationSlotKey(item)}`, title: "Ocupado", reserved_on: item.reserved_on,
    reservable_space_id: item.reservable_space_id, space_name: spaceById.get(item.reservable_space_id)?.name ?? "Espaço comum",
    owner_name: null, unit_label: null, can_manage: false,
  }));

  const firstCell = monthGridStart(date);
  const dayCount = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const leadingDays = (new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).getUTCDay() + 6) % 7;
  const cellCount = Math.ceil((leadingDays + dayCount) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const cell = new Date(firstCell.getTime() + index * 86400000);
    const day = utcKey(cell);
    return { date: day, day: cell.getUTCDate(), currentMonth: cell.getUTCMonth() === date.getUTCMonth(), today: day === saoPauloToday() };
  });
  const createSpace = createSpaceAction.bind(null, slug);

  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Espaços comuns · {condominium.name}</p><h1>Reservas</h1><p className="muted">Toque em um dia para consultar as reservas ou reservar um espaço.</p></div></div>
      <section className="panel">
        <div className="calendar-toolbar">
          <div><p className="section-label">Agenda mensal</p><h2 className="month-title">{monthLabel(date)}</h2></div>
          <div className="toolbar-actions"><Link className="icon-button" href={`/c/${slug}/reservas?month=${offsetMonth(selectedMonth, -1)}`} aria-label="Mês anterior"><ArrowLeft size={16} /></Link><Link className="button-secondary" href={`/c/${slug}/reservas`}>Este mês</Link><Link className="icon-button" href={`/c/${slug}/reservas?month=${offsetMonth(selectedMonth, 1)}`} aria-label="Próximo mês"><ArrowRight size={16} /></Link></div>
        </div>
        {reservationsResult.error || occupancyResult.error ? <p className="form-status" data-kind="error" role="alert">Não foi possível carregar a agenda deste mês. Atualize a página para tentar novamente.</p> : (
          <ReservationCalendar
            cells={cells}
            events={[...calendarEvents, ...occupiedEvents]}
            spaces={spaces}
            today={saoPauloToday()}
            createAction={createReservationAction.bind(null, slug)}
            updateAction={updateReservationAction.bind(null, slug)}
            cancelAction={cancelReservationAction.bind(null, slug)}
          />
        )}
      </section>

      <section className="panel" style={{ marginBlockStart: 17 }}>
        <div className="panel-head"><div><p className="section-label">Espaços e orientações</p><h2>Áreas comuns disponíveis</h2></div><span className="badge">{spaces.filter((item) => item.is_active).length} ativos</span></div>
        {spacesResult.error ? <p className="form-status" data-kind="error" role="alert">Não foi possível carregar os espaços cadastrados.</p> : spaces.length ? <div className="list-stack">{spaces.map((space) => (
          <article className="list-item space-list-item" key={space.id}>
            <span className="list-icon"><CalendarDays size={16} /></span>
            <div className="list-item-main"><h3>{space.name}{!space.is_active && <span className="badge badge-muted" style={{ marginInlineStart: 8 }}>Pausado</span>}</h3><p className="muted small">Disponível das {space.opens_at.slice(0, 5)} às {space.closes_at.slice(0, 5)} · até {space.capacity} pessoas</p><p className="muted small">{space.rules || "Sem regras adicionais."}</p></div>
            {membership.role === "admin" && <div className="space-admin-actions"><SpaceToggleForm action={updateSpaceAction.bind(null, slug, space.id)} active={space.is_active} /><details className="edit-details"><summary>Editar dados</summary><div style={{ marginBlockStart: 13 }}><SpaceForm action={updateSpaceDetailsAction.bind(null, slug, space.id)} current={space} submitText="Salvar espaço" /></div></details></div>}
          </article>
        ))}</div> : <div className="empty-state"><div><span className="empty-icon"><CalendarDays size={18} /></span><h3>Espaços ainda não cadastrados</h3><p>A administração pode adicionar os espaços comuns para começar as reservas.</p></div></div>}
        {membership.role === "admin" && <details className="edit-details"><summary><Plus size={13} style={{ verticalAlign: "middle" }} /> Adicionar espaço comum</summary><div style={{ marginBlockStart: 13 }}><SpaceForm action={createSpace} /></div></details>}
      </section>
      <p className="form-hint" style={{ marginBlockStart: 14 }}>Cada reserva ocupa o espaço durante o dia inteiro. Horários de funcionamento, capacidade e regras são definidos para cada espaço.</p>
    </>
  );
}
