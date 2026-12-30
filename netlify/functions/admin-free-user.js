
exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "https://weasyvagas.com.br",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  };

  const response = (statusCode, body) => ({
    statusCode,
    headers,
    body: JSON.stringify(body),
  });

  if (event.httpMethod === "OPTIONS") return response(200, { ok: true });

  if (!["GET", "POST"].includes(event.httpMethod)) {
    return response(405, { error: "Método não permitido." });
  }

  try {
    const token = event.headers.authorization?.replace(/^Bearer\s+/i, "");
    const url = process.env.SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const ownerEmail = String(process.env.WEASY_OWNER_EMAIL || "")
      .trim()
      .toLowerCase();

    if (!token || !url || !anon || !secret) {
      return response(401, { error: "Sessão ou configuração indisponível." });
    }

    if (!ownerEmail) {
      return response(500, {
        error: "Configure WEASY_OWNER_EMAIL no Netlify.",
      });
    }

    const authResponse = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`,
      },
    });

    const authUser = await authResponse.json();

    if (!authResponse.ok || !authUser.id) {
      return response(401, { error: "Sessão inválida." });
    }

    // Valida a administração usando a sessão autenticada.
    const adminResponse = await fetch(
      `${url}/rest/v1/admins?user_id=eq.${encodeURIComponent(authUser.id)}&select=user_id`,
      {
        headers: {
          apikey: anon,
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const admins = await adminResponse.json();

    if (
      !adminResponse.ok ||
      !Array.isArray(admins) ||
      admins.length === 0
    ) {
      return response(403, {
        error: "Acesso restrito à administração.",
      });
    }

    // Somente o e-mail definido no Netlify é considerado proprietário.
    const isOwner =
      String(authUser.email || "").trim().toLowerCase() === ownerEmail;

    if (!isOwner) {
      return response(403, {
        error: "Somente o dono da Weasy pode liberar usuários gratuitamente.",
      });
    }

    if (event.httpMethod === "GET") {
      const grantsResponse = await fetch(
        `${url}/rest/v1/admin_free_access_grants?select=user_id,email,full_name,granted_at&order=granted_at.desc&limit=500`,
        {
          headers: {
            apikey: secret,
            Authorization: `Bearer ${secret}`,
          },
        }
      );

      const grants = await grantsResponse.json();

      if (!grantsResponse.ok) {
        console.error("[Weasy/Admin] Erro no histórico:", grants);

        return response(500, {
          error: "Não foi possível consultar o histórico de liberações.",
        });
      }

      return response(200, {
        isOwner: true,
        grants,
      });
    }

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return response(400, { error: "Dados enviados inválidos." });
    }

    const cleanName = String(body.name || "").trim();
    const cleanEmail = String(body.email || "").trim().toLowerCase();

    if (
      !cleanName ||
      !cleanEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return response(400, {
        error: "Informe nome e e-mail válidos.",
      });
    }

    const inviteResponse = await fetch(`${url}/auth/v1/invite`, {
      method: "POST",
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: cleanEmail,
        data: {
          full_name: cleanName,
          role: "candidate",
          free_access: true,
        },
        redirect_to: "https://weasyvagas.com.br/vagas.html",
      }),
    });

    const invited = await inviteResponse.json();

    if (!inviteResponse.ok || !invited.id) {
      return response(400, {
        error:
          invited.msg ||
          invited.message ||
          "Não foi possível enviar o convite. O e-mail pode já estar cadastrado.",
      });
    }

    const grantedAt = new Date().toISOString();

    const grantResponse = await fetch(
      `${url}/rest/v1/admin_free_access_grants`,
      {
        method: "POST",
        headers: {
          apikey: secret,
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          user_id: invited.id,
          email: cleanEmail,
          full_name: cleanName,
          granted_by: authUser.id,
          granted_at: grantedAt,
        }),
      }
    );

    if (!grantResponse.ok) {
      const detail = await grantResponse.text();

      console.error(
        "[Weasy/Admin] Falha ao registrar liberação:",
        detail
      );

      return response(500, {
        error:
          "O convite foi criado, mas não foi possível registrar a liberação. Verifique as permissões da tabela admin_free_access_grants.",
      });
    }

    return response(200, {
      ok: true,
      message: "Convite gratuito enviado.",
      grantedAt,
    });
  } catch (error) {
    console.error("[Weasy/Admin] Erro em admin-free-user:", error);

    return response(500, {
      error: "Erro interno ao processar o acesso gratuito.",
    });
  }
};
