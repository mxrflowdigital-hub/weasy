"use strict";

/* Weasy — AUTENTICAÇÃO */

const db = window.EMPREGOS_DB;

const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const tabs = document.querySelectorAll("[data-tab]");

const LOGIN_LABEL = "Entrar na plataforma";
const REGISTER_LABEL = "Criar minha conta";

const ROUTES = {
  candidate: "candidato.html",
  company: "painel-empresa.html",
  admin: "admin.html",
};

/* ---------- Utilitários de interface ---------- */

function showMessage(id, message, error = false) {
  const element = document.querySelector(`#${id}`);
  element.textContent = message;
  element.style.color = error ? "#ff7777" : "#9dbfff";
}

function switchTab(tab) {
  tabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });

  loginForm.classList.toggle("hidden", tab !== "login");
  registerForm.classList.toggle("hidden", tab !== "register");
}

tabs.forEach((button) => {
  button.addEventListener("click", () => switchTab(button.dataset.tab));
});

function setBusy(form, busy, busyText, idleText) {
  const button = form.querySelector("button[type='submit']");
  button.disabled = busy;
  button.textContent = busy ? busyText : idleText;
}

/* ---------- Tratamento de erros do Supabase Auth ---------- */

function isEmailNotConfirmed(error) {
  const code = error?.code || "";
  const text = String(error?.message || "").toLowerCase();
  return code === "email_not_confirmed" || text.includes("email not confirmed");
}

function friendlyAuthError(error) {
  const code = error?.code || "";
  const text = String(error?.message || "").toLowerCase();

  if (isEmailNotConfirmed(error)) {
    return "Seu e-mail ainda não foi confirmado. Confira sua caixa de entrada e clique no link de confirmação.";
  }

  if (code === "invalid_credentials" || text.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos.";
  }

  if (code === "user_already_exists" || text.includes("already registered")) {
    return "Este e-mail já está cadastrado. Use a aba “Entrar”.";
  }

  if (code === "weak_password" || text.includes("password should")) {
    return "A senha não atende aos requisitos de segurança. Tente uma senha mais longa e variada.";
  }

  if (code === "over_email_send_rate_limit" || text.includes("rate limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  }

  return error?.message || "Ocorreu um erro inesperado. Tente novamente.";
}

/* ---------- Diagnóstico da configuração (apenas no console) ----------
   Consulta o endpoint público de configurações do Auth para mostrar,
   no console do navegador, a qual projeto a página está conectada e
   se o Supabase exige confirmação de e-mail. Não altera nada. */

async function diagnoseAuthConfig() {
  const config = window.EMPREGOS_CONFIG;

  if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY) {
    console.error("[Weasy/Auth] config.js não foi carregado: EMPREGOS_CONFIG ausente ou incompleto.");
    return;
  }

  if (!db) {
    console.error("[Weasy/Auth] O cliente Supabase não foi criado. Verifique o script da biblioteca e o supabase-client.js.");
    return;
  }

  try {
    const response = await fetch(`${config.SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: config.SUPABASE_ANON_KEY },
    });

    if (!response.ok) {
      console.warn(`[Weasy/Auth] Não foi possível ler as configurações do Auth (HTTP ${response.status}).`);
      return;
    }

    const settings = await response.json();
    const host = new URL(config.SUPABASE_URL).hostname;

    console.info(
      `[Weasy/Auth] Projeto: ${host} | provedor de e-mail ativo: ${settings.external?.email} | ` +
      `cadastro sem confirmar e-mail (mailer_autoconfirm): ${settings.mailer_autoconfirm} | ` +
      `novos cadastros liberados: ${!settings.disable_signup}`
    );

    if (settings.mailer_autoconfirm === false) {
      console.warn(
        "[Weasy/Auth] ATENÇÃO: este projeto AINDA exige confirmação de e-mail. " +
        "Por isso o cadastro não devolve sessão. No painel do Supabase, abra " +
        "Authentication > Sign In / Providers > Email, desative \"Confirm email\" e clique em Save."
      );
    }
  } catch (error) {
    console.warn("[Weasy/Auth] Diagnóstico de configuração indisponível:", error);
  }
}

/* ---------- Administrador ----------
   Administradores são contas comuns que também constam na tabela "admins".
   Se a consulta falhar (ex.: tabela ainda não criada), a conta é tratada
   como usuário comum, para nunca quebrar o login normal. */

async function isAdmin(userId) {
  try {
    const { data, error } = await db
      .from("admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      console.warn("[Weasy/Auth] Não foi possível consultar a tabela admins (ignorado):", error.message);
      return false;
    }

    return Boolean(data);
  } catch (error) {
    console.warn("[Weasy/Auth] Falha ao verificar administrador (ignorado):", error);
    return false;
  }
}

/* ---------- Perfil e redirecionamento por tipo de conta ---------- */

async function getProfileRole(userId) {
  const { data, error } = await db
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;

  return data?.role ?? null;
}


async function routeByRole(messageId, user, successText) {
  if (await isAdmin(user.id)) {
    showMessage(messageId, "Acesso de administrador confirmado. Redirecionando...");

    setTimeout(() => {
      window.location.href = ROUTES.admin;
    }, 800);

    return;
  }

  const role = await getProfileRole(user.id);

  if (role === "candidate") {
  showMessage(messageId, successText);

  setTimeout(() => {
    window.location.href = "index.html";
  }, 800);

  return;
}

  if (role === "company") {
    showMessage(messageId, "Login empresarial realizado! Redirecionando...");

    setTimeout(() => {
      window.location.href = ROUTES.company;
    }, 800);

    return;
  }

  if (!role) {
    console.error(
      `[Weasy/Auth] Usuário autenticado (${user.id}) sem registro na tabela "profiles".`
    );
    throw new Error("Não encontramos o perfil desta conta. Entre em contato com o suporte.");
  }

  throw new Error("Tipo de conta não reconhecido.");
}

/* ---------- LOGIN ---------- */

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!db) {
    showMessage("loginMessage", "Conexão com o servidor indisponível.", true);
    return;
  }

  const email = document.querySelector("#loginEmail").value.trim();
  const password = document.querySelector("#loginPassword").value;

  setBusy(loginForm, true, "Entrando...", LOGIN_LABEL);

  try {
    const { data, error } = await db.auth.signInWithPassword({ email, password });

    if (error) throw error;

    await routeByRole("loginMessage", data.user, "Login realizado com sucesso!");

  } catch (error) {
    console.error("[Weasy/Auth] Falha no login:", error);
    showMessage("loginMessage", friendlyAuthError(error), true);
  } finally {
    setBusy(loginForm, false, "", LOGIN_LABEL);
  }
});

/* ---------- RECUPERAÇÃO DE SENHA ---------- */

const forgotPasswordButton = document.querySelector("#forgotPasswordButton");

forgotPasswordButton?.addEventListener("click", async () => {
  const email = document.querySelector("#loginEmail").value.trim();

  if (!db) {
    showMessage("loginMessage", "Conexão com o servidor indisponível.", true);
    return;
  }

  if (!email) {
    showMessage("loginMessage", "Digite seu e-mail antes de solicitar a recuperação.", true);
    return;
  }

  forgotPasswordButton.disabled = true;
  showMessage("loginMessage", "Enviando e-mail de recuperação...");

  try {
    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/redefinir-senha.html`
    });

    if (error) throw error;

    showMessage(
      "loginMessage",
      "E-mail enviado! Confira sua caixa de entrada para criar uma nova senha."
    );
  } catch (error) {
    console.error("[Weasy/Auth] Falha na recuperação:", error);
    showMessage("loginMessage", friendlyAuthError(error), true);
  } finally {
    forgotPasswordButton.disabled = false;
  }
});


/* ---------- CADASTRO ---------- */

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!db) {
    showMessage("registerMessage", "Conexão com o servidor indisponível.", true);
    return;
  }

  const name = document.querySelector("#registerName").value.trim();
  const email = document.querySelector("#registerEmail").value.trim();
  const password = document.querySelector("#registerPassword").value;
  const role = document.querySelector("#registerRole").value;
  const privacyAccepted = document.querySelector("#acceptPrivacy")?.checked;

  if (!privacyAccepted) {
    showMessage("registerMessage", "Você precisa aceitar a Política de Privacidade e os Termos de Uso.", true);
    return;
  }

  setBusy(registerForm, true, "Criando conta...", REGISTER_LABEL);

  try {
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          role,
        },
      },
    });

    if (error) throw error;

    // E-mail já existente: o Supabase pode devolver um usuário "vazio"
    // (sem identidades) em vez de um erro, para não revelar quem tem conta.
    if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
      switchTab("login");
      document.querySelector("#loginEmail").value = email;
      showMessage("loginMessage", "Este e-mail já está cadastrado. Entre com a sua senha.", true);
      return;
    }

    let user = data.session?.user ?? null;

    // Sem sessão após o cadastro: tenta iniciar a sessão com as mesmas credenciais.
    if (!user) {
      console.warn("[Weasy/Auth] O cadastro não devolveu sessão. Tentando entrar com as credenciais informadas...");

      const { data: signInData, error: signInError } =
        await db.auth.signInWithPassword({ email, password });

      if (signInError) {
        if (isEmailNotConfirmed(signInError)) {
          console.warn(
            "[Weasy/Auth] A conta foi criada, mas o Supabase ainda exige confirmação de e-mail " +
            "(ou a conta foi criada antes de a confirmação ser desativada). Veja o diagnóstico no início do console."
          );
          showMessage(
            "registerMessage",
            "Conta criada! Falta confirmar o seu e-mail: confira sua caixa de entrada."
          );
          return;
        }

        throw signInError;
      }

      user = signInData.user;
    }

    await routeByRole("registerMessage", user, "Conta criada com sucesso! Redirecionando...");

  } catch (error) {
    console.error("[Weasy/Auth] Falha no cadastro:", error);
    showMessage("registerMessage", friendlyAuthError(error), true);
  } finally {
    setBusy(registerForm, false, "", REGISTER_LABEL);
  }
});

diagnoseAuthConfig();


// Mostrar/ocultar senha no cadastro.
document.querySelectorAll("[data-toggle-password]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.togglePassword);
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Ocultar" : "Mostrar";
    button.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
  });
});
