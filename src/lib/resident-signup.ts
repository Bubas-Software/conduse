export const residentConfirmationPath = "/auth/confirmar-morador";
export const residentConfirmationError = "/login?erro=confirmacao";
export const residentConfirmationSignedIn = "/condominios";
export const residentConfirmationComplete = "/condominios";

type SessionState = "signed_out" | "signed_in" | "unavailable";
type ResidentCredentials = {
  email: string;
  password: string;
  options: {
    emailRedirectTo: string;
    data: { full_name: string; invitation_token: string; requested_unit: string };
  };
};

export async function beginResidentSignup(
  credentials: ResidentCredentials,
  auth: {
    sessionState: () => Promise<SessionState>;
    signUp: (value: ResidentCredentials) => Promise<{
      data: { user: unknown; session: unknown };
      error: { code?: string } | null;
    }>;
    applyCookies: () => void;
  },
) {
  const sessionState = await auth.sessionState();
  if (sessionState !== "signed_out") return sessionState;

  const { data, error } = await auth.signUp(credentials);
  // Never propagate a session if Confirm Email is unexpectedly disabled.
  if (data.session) return "unavailable";
  if (error?.code === "email_exists" || error?.code === "user_already_exists") {
    // Give the same guidance for existing accounts and obfuscated responses.
    return "check_email";
  }
  if (error || !data.user) return "unavailable";

  // The only expected cookie at this stage is the PKCE verifier.
  auth.applyCookies();
  return "check_email";
}

export async function finishResidentSignup(
  code: string | null,
  auth: {
    sessionState: () => Promise<SessionState>;
    exchangeCodeForSession: (code: string) => Promise<{
      data: { user: { email_confirmed_at?: string } | null; session: unknown };
      error: unknown;
    }>;
    applyCookies: () => void;
  },
) {
  if (!code || code.length > 512) return residentConfirmationError;
  const sessionState = await auth.sessionState();
  if (sessionState === "signed_in") return residentConfirmationSignedIn;
  if (sessionState !== "signed_out") return residentConfirmationError;

  const { data, error } = await auth.exchangeCodeForSession(code);
  if (error || !data.session || !data.user?.email_confirmed_at) return residentConfirmationError;

  auth.applyCookies();
  // Supabase verifies the mailbox; only condo administrators can approve a membership.
  return residentConfirmationComplete;
}
