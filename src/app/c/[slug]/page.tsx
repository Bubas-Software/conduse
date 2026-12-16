import { CondominiumDashboard } from "@/components/condominium-dashboard";
import { requireTenant } from "@/lib/tenant";
import type { ContentRecord } from "@/lib/types";

type ReservationItem = { reserved_on: string; reservable_space_id: string };
type SpaceItem = { id: string; name: string };


export default async function DashboardPage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const { supabase, condominium, profile, membership } = await requireTenant(slug);
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const todayPart = (type: string) => todayParts.find((item) => item.type === type)?.value ?? "00";
  const today = `${todayPart("year")}-${todayPart("month")}-${todayPart("day")}`;
  const next31Days = new Date(Date.parse(`${today}T00:00:00Z`) + 31 * 86_400_000).toISOString().slice(0, 10);
  const [announcementsResult, reportsResult, reservationsResult, documentsCount, pendingCount] = await Promise.all([
    supabase.from("announcements").select("id,title,body,created_at,is_pinned", { count: "exact" }).eq("condominium_id", condominium.id).order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(4),
    supabase.from("financial_reports").select("id,title,period_start,period_end,income_total,expense_total").eq("condominium_id", condominium.id).order("period_start", { ascending: false }).limit(1),
    supabase.rpc("list_reservation_occupancy", { p_condominium_id: condominium.id, p_start: today, p_end: next31Days }, { count: "exact" }).limit(5),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id),
    membership.role === "admin"
      ? supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "pending")
      : Promise.resolve({ count: 0, data: null, error: null }),
  ]);
  const announcements = (announcementsResult.data ?? []) as unknown as Pick<ContentRecord, "id" | "title" | "body" | "created_at" | "is_pinned">[];
  const latestReport = (reportsResult.data?.[0] ?? null) as unknown as ContentRecord | null;
  const reservations = (reservationsResult.data ?? []) as unknown as ReservationItem[];
  const spaceIds = [...new Set(reservations.map((row) => row.reservable_space_id))];
  const { data: spaceData } = spaceIds.length
    ? await supabase.from("reservable_spaces").select("id,name").in("id", spaceIds)
    : { data: [] };
  const spaceNames = new Map(((spaceData ?? []) as unknown as SpaceItem[]).map((space) => [space.id, space.name]));
  const pending = pendingCount.count ?? 0;

  return <CondominiumDashboard slug={`/c/${slug}`} condominium={condominium} profile={profile} pending={pending} announcements={announcements} reservations={reservationsResult.error ? [] : reservations.slice(0, 3)} reservationError={!!reservationsResult.error} spaceNames={spaceNames} latestReport={latestReport} reservationCount={reservationsResult.error ? null : reservationsResult.count} announcementCount={announcementsResult.count} documentCount={documentsCount.count} />;
}
