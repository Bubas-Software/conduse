"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenant } from "@/lib/tenant";
import type { ActionState } from "@/lib/types";

const reservationSchema = z.object({
  title: z.string().trim().min(2, "Informe o motivo da reserva.").max(120),
  spaceId: z.string().uuid("Escolha um espaço comum."),
  reservedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(`${value}T12:00:00-03:00`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Informe um dia válido."),
});

function values(formData: FormData) {
  return reservationSchema.safeParse({
    title: formData.get("title"), spaceId: formData.get("space_id"),
    reservedOn: formData.get("reserved_on"),
  });
}

function reservationError(error: { code?: string; message?: string }) {
  if (error.code === "23505" || error.message?.includes("reservations_active_space_day_uq")) return "Esse espaço já está reservado nesse dia. Escolha outro espaço ou dia livre.";
  return "Não foi possível salvar a reserva. Confira os dados e tente novamente.";
}

export async function createReservationAction(slug: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  const parsed = values(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados da reserva." };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (parsed.data.reservedOn < today) return { error: "Escolha hoje ou um dia futuro para a reserva." };
  const { data: space } = await context.supabase.from("reservable_spaces").select("id")
    .eq("id", parsed.data.spaceId).eq("condominium_id", context.condominium.id).eq("is_active", true).maybeSingle();
  if (!space) return { error: "Esse espaço não está disponível para reservas." };
  const { error } = await context.supabase.from("reservations").insert({
    condominium_id: context.condominium.id, reservable_space_id: parsed.data.spaceId,
    created_by: context.user.id, title: parsed.data.title, reserved_on: parsed.data.reservedOn,
  });
  if (error) return { error: reservationError(error) };
  revalidatePath(`/c/${slug}/reservas`);
  revalidatePath(`/c/${slug}`);
  return { success: "Reserva confirmada." };
}

export async function updateReservationAction(slug: string, reservationId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  const parsed = values(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados da reserva." };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (parsed.data.reservedOn < today) return { error: "Escolha hoje ou um dia futuro para a reserva." };
  const { data: space } = await context.supabase.from("reservable_spaces").select("id")
    .eq("id", parsed.data.spaceId).eq("condominium_id", context.condominium.id).eq("is_active", true).maybeSingle();
  if (!space) return { error: "Esse espaço não está disponível para reservas." };
  const { error } = await context.supabase.from("reservations").update({
    title: parsed.data.title, reservable_space_id: parsed.data.spaceId, reserved_on: parsed.data.reservedOn,
  }).eq("id", reservationId).eq("condominium_id", context.condominium.id);
  if (error) return { error: reservationError(error) };
  revalidatePath(`/c/${slug}/reservas`);
  revalidatePath(`/c/${slug}`);
  return { success: "Reserva atualizada." };
}

export async function cancelReservationAction(slug: string, reservationId: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  void _previous;
  void _formData;
  const context = await requireTenant(slug);
  const { error } = await context.supabase.from("reservations").update({ status: "cancelled" })
    .eq("id", reservationId).eq("condominium_id", context.condominium.id).eq("status", "active");
  if (error) return { error: "Não foi possível cancelar. Atualize a página e tente novamente." };
  revalidatePath(`/c/${slug}/reservas`);
  revalidatePath(`/c/${slug}`);
  return { success: "Reserva cancelada; o horário está livre para outra pessoa." };
}

export async function createSpaceAction(slug: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  if (context.membership.role !== "admin") return { error: "Apenas a administração pode cadastrar espaços." };
  const parsed = z.object({
    name: z.string().trim().min(2).max(100),
    opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido."),
    closesAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido."),
    capacity: z.coerce.number().int().min(1).max(1000),
    rules: z.string().trim().max(2000),
  }).safeParse({
    name: formData.get("name"), opensAt: formData.get("opens_at"), closesAt: formData.get("closes_at"),
    capacity: formData.get("capacity"), rules: formData.get("rules") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados do espaço." };
  if (parsed.data.closesAt <= parsed.data.opensAt) return { error: "O horário de fechamento deve ser posterior ao de abertura." };
  const { error } = await context.supabase.from("reservable_spaces").insert({
    condominium_id: context.condominium.id, created_by: context.user.id, name: parsed.data.name,
    opens_at: parsed.data.opensAt, closes_at: parsed.data.closesAt, capacity: parsed.data.capacity, rules: parsed.data.rules,
  });
  if (error?.code === "23505") return { error: "Já existe um espaço com esse nome." };
  if (error) return { error: "Não foi possível cadastrar o espaço." };
  revalidatePath(`/c/${slug}/reservas`);
  return { success: "Espaço cadastrado." };
}

export async function updateSpaceDetailsAction(slug: string, spaceId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  if (context.membership.role !== "admin") return { error: "Apenas a administração pode alterar os espaços." };
  const parsed = z.object({
    name: z.string().trim().min(2).max(100),
    opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    closesAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    capacity: z.coerce.number().int().min(1).max(1000),
    rules: z.string().trim().max(2000),
  }).safeParse({
    name: formData.get("name"), opensAt: formData.get("opens_at"), closesAt: formData.get("closes_at"),
    capacity: formData.get("capacity"), rules: formData.get("rules") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados do espaço." };
  if (parsed.data.closesAt <= parsed.data.opensAt) return { error: "O horário de fechamento deve ser posterior ao de abertura." };
  const { error } = await context.supabase.from("reservable_spaces").update({
    name: parsed.data.name, opens_at: parsed.data.opensAt, closes_at: parsed.data.closesAt,
    capacity: parsed.data.capacity, rules: parsed.data.rules,
  }).eq("id", spaceId).eq("condominium_id", context.condominium.id);
  if (error?.code === "23505") return { error: "Já existe um espaço com esse nome." };
  if (error) return { error: "Não foi possível atualizar o espaço." };
  revalidatePath(`/c/${slug}/reservas`);
  return { success: "Espaço atualizado." };
}

export async function updateSpaceAction(slug: string, spaceId: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  if (context.membership.role !== "admin") return { error: "Apenas a administração pode alterar os espaços." };
  const isActive = formData.get("is_active") === "true";
  const { error } = await context.supabase.from("reservable_spaces").update({ is_active: isActive })
    .eq("id", spaceId).eq("condominium_id", context.condominium.id);
  if (error) return { error: "Não foi possível atualizar o espaço." };
  revalidatePath(`/c/${slug}/reservas`);
  return { success: isActive ? "Espaço reativado." : "Espaço pausado." };
}
