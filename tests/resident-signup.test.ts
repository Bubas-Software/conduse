import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const load = createRequire(import.meta.url);
const { beginResidentSignup, finishResidentSignup, residentConfirmationPath } = load("../src/lib/resident-signup.ts") as typeof import("../src/lib/resident-signup");

const credentials = {
  email: "morador@example.invalid",
  password: "fake-password-for-tests",
  options: {
    emailRedirectTo: new URL(residentConfirmationPath, "https://homologacao.example.invalid").toString(),
    data: { full_name: "Morador Fictício", invitation_token: "fixture", requested_unit: "Unidade A" },
  },
};
const modelUser = { email_confirmed_at: undefined };
const signedOut = async () => "signed_out" as const;
const signedIn = async () => "signed_in" as const;

test("cadastro com e-mail envia metadados do pedido e continua sem sessão", async () => {
  let cookieWrites = 0;
  assert.equal(await beginResidentSignup(credentials, {
    sessionState: signedOut,
    async signUp(value) {
      assert.deepEqual(value, credentials);
      assert.deepEqual(Object.keys(value.options.data).sort(), ["full_name", "invitation_token", "requested_unit"]);
      assert.equal(new URL(value.options.emailRedirectTo).pathname, "/auth/confirmar-morador");
      return { data: { user: modelUser, session: null }, error: null };
    },
    applyCookies() { cookieWrites++; },
  }), "check_email");
  assert.equal(cookieWrites, 1);
});

test("conta existente recebe o mesmo estado público e seu cadastro não é alterado", async () => {
  for (const code of ["email_exists", "user_already_exists"]) {
    assert.equal(await beginResidentSignup(credentials, {
      sessionState: signedOut,
      signUp: async () => ({ data: { user: null, session: null }, error: { code } }),
      applyCookies: () => assert.fail("Conta existente não pode alterar cookies de sessão"),
    }), "check_email");
  }
});

test("cadastro não publica cookies se o provedor abrir uma sessão antes do e-mail", async () => {
  assert.equal(await beginResidentSignup(credentials, {
    sessionState: signedOut,
    signUp: async () => ({ data: { user: modelUser, session: { mock: true } }, error: null }),
    applyCookies: () => assert.fail("Sessão não confirmada não pode ser publicada"),
  }), "unavailable");
});

test("usuário conectado precisa sair ou solicitar vínculo com a sessão atual", async () => {
  assert.equal(await beginResidentSignup(credentials, {
    sessionState: signedIn,
    signUp: async () => assert.fail("Não deve criar outra conta com uma sessão aberta"),
    applyCookies: () => assert.fail("Não deve gravar cookies"),
  }), "signed_in");
});

test("callback sem código ou com sessão aberta não troca a conta", async () => {
  for (const [code, destination] of [[null, "/login?erro=confirmacao"], ["fixture-code", "/condominios"]]) {
    assert.equal(await finishResidentSignup(code, {
      sessionState: signedIn,
      exchangeCodeForSession: async () => assert.fail("Não deve trocar a sessão atual"),
      applyCookies: () => assert.fail("Não deve gravar cookies"),
    }), destination);
  }
});

test("callback rejeita código vencido ou sessão sem e-mail confirmado", async () => {
  for (const error of [null, new Error("Mock: code expired")]) {
    assert.equal(await finishResidentSignup("fixture-code", {
      sessionState: signedOut,
      exchangeCodeForSession: async () => ({ data: { user: modelUser, session: { mock: true } }, error }),
      applyCookies: () => assert.fail("Erro ou e-mail não confirmado não pode criar sessão"),
    }), "/login?erro=confirmacao");
  }
});

test("callback válido confirma a sessão e leva ao seletor, sem aprovar o condomínio", async () => {
  let cookieWrites = 0;
  assert.equal(await finishResidentSignup("fixture-code", {
    sessionState: signedOut,
    exchangeCodeForSession: async (code) => {
      assert.equal(code, "fixture-code");
      return {
        data: { user: { email_confirmed_at: "2026-12-07T12:00:00Z" }, session: { mock: true } },
        error: null,
      };
    },
    applyCookies() { cookieWrites++; },
  }), "/condominios");
  assert.equal(cookieWrites, 1);
});
