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

  if (event.httpMethod === "OPTIONS") {
    return response(200, { ok: true });
  }

  if (!["GET", "POST"].includes(event.httpMethod)) {
    return response(405, { error: "Método não permitido." });
  }

  try {
    const token = (
      event.headers.authorization ||
      event.headers.Authorization ||
      ""
    ).replace(/^Bearer\s+/i, "");

    const url = process.env.SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;

    const ownerEmails = [
      "contato@weasyvagas.com.br",
      "miguelrosarosalino@gmail.com",
    ];

    if (!token || !url || !anon || !secret) {
      return response(500, {
        error: "Sessão ou configuração indisponível.",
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

    const authenticatedEmail = String(authUser.email || "")
      .trim()
      .toLowerCase();

    if (!ownerEmails.includes(authenticatedEmail)) {
      return response(403, {
        error: "Somente os proprietários podem gerenciar acessos gratuitos.",
      });
    }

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

    if (!adminResponse.ok || !Array.isArray(admins) || !admins.length) {
      return response(403, {
        error: "Acesso restrito à administração.",
      });
    }

    const serviceHeaders = {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    };

    const dateParts = new Intl.DateTimeFormat("en", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const today = [
      dateParts.find((p) => p.type === "year").value,
      dateParts.find((p) => p.type === "month").value,
      dateParts.find((p) => p.type === "day").value,
    ].join("-");

    if (event.httpMethod === "GET") {
      const grantsResponse = await fetch(
        `${url}/rest/v1/admin_free_access_grants?select=user_id,email,full_name,granted_at,expires_at,revoked_at,revoked_by&revoked_at=is.null&order=granted_at.desc&limit=500`,
        { headers: serviceHeaders }
      );

      const grants = await grantsResponse.json();

      if (!grantsResponse.ok) {
        console.error("Erro no histórico:", grants);
        return response(500, {
          error: "Não foi possível consultar o histórico.",
        });
      }

      const formattedGrants = grants.map((grant) => {
        let status = "Ativo";

        if (grant.revoked_at) {
          status = "Removido";
        } else if (grant.expires_at && grant.expires_at < today) {
          status = "Expirado";
        }

        return { ...grant, status };
      });

      return response(200, {
        isOwner: true,
        grants: formattedGrants,
      });
    }

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return response(400, { error: "Dados enviados inválidos." });
    }

    if (body.action === "remove") {
      const userId = String(body.userId || "").trim();

      if (!userId) {
        return response(400, { error: "Usuário não informado." });
      }

      const revokeResponse = await fetch(
        `${url}/rest/v1/admin_free_access_grants?user_id=eq.${encodeURIComponent(userId)}&revoked_at=is.null`,
        {
          method: "PATCH",
          headers: {
            ...serviceHeaders,
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            revoked_at: new Date().toISOString(),
            revoked_by: authUser.id,
          }),
        }
      );

      const revoked = await revokeResponse.json();

      if (!revokeResponse.ok) {
        console.error("Erro ao remover acesso:", revoked);
        return response(500, {
          error: "Não foi possível remover o acesso gratuito.",
        });
      }

      if (!Array.isArray(revoked) || !revoked.length) {
        return response(404, {
          error: "Acesso não encontrado ou já removido.",
        });
      }

      return response(200, {
        ok: true,
        message: "Acesso gratuito removido.",
      });
    }

    const cleanName = String(body.name || "").trim();
    const cleanEmail = String(body.email || "").trim().toLowerCase();
    const expiresAt = String(body.expiresAt || "").trim();

    if (
      !cleanName ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return response(400, {
        error: "Informe nome e e-mail válidos.",
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      return response(400, {
        error: "Informe uma data limite válida.",
      });
    }

    const parsedDate = new Date(`${expiresAt}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== expiresAt ||
      expiresAt < today
    ) {
      return response(400, {
        error: "A data limite deve ser igual ou posterior a hoje.",
      });
    }

    const inviteResponse = await fetch(
  `${url}/auth/v1/invite?redirect_to=${encodeURIComponent(
    "https://weasyvagas.com.br/redefinir-senha.html"
  )}`,
  { 
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        email: cleanEmail,
        data: {
          full_name: cleanName,
          role: "company",
          free_access: true,
        },
        redirect_to: "https://weasyvagas.com.br/redefinir-senha.html",
      }),
    });

    const invited = await inviteResponse.json();

    if (!inviteResponse.ok || !invited.id) {
      console.error("Erro no convite:", invited);
      return response(400, {
        error:
          invited.msg ||
          invited.message ||
          "Não foi possível enviar o convite. Verifique se o e-mail já está cadastrado.",
      });
    }

    // Verifica se o perfil já foi criado automaticamente.
    const profileLookupResponse = await fetch(
      `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(invited.id)}&select=id`,
      {
        headers: serviceHeaders,
      }
    );

    const existingProfiles = await profileLookupResponse.json();

    if (!profileLookupResponse.ok) {
      console.error(
        "Erro ao consultar perfil:",
        existingProfiles
      );

      return response(500, {
        error: "Convite criado, mas não foi possível consultar o perfil.",
        details: existingProfiles,
      });
    }

    let profileResponse;

    if (Array.isArray(existingProfiles) && existingProfiles.length > 0) {
      // Perfil existente: atualiza os dados.
      profileResponse = await fetch(
        `${url}/rest/v1/profiles?id=eq.${encodeURIComponent(invited.id)}`,
        {
          method: "PATCH",
          headers: {
            ...serviceHeaders,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            full_name: cleanName,
            role: "company",
          }),
        }
      );
    } else {
      // Perfil inexistente: cria um novo.
      profileResponse = await fetch(
        `${url}/rest/v1/profiles`,
        {
          method: "POST",
          headers: {
            ...serviceHeaders,
            Prefer: "return=minimal",
          },
          body: JSON.stringify({
            id: invited.id,
            full_name: cleanName,
            role: "company",
          }),
        }
      );
    }

    if (!profileResponse.ok) {
      const profileError = await profileResponse.text();

      console.error("Erro ao configurar perfil:", profileError);

      return response(500, {
        error: "Convite criado, mas não foi possível configurar o perfil.",
        details: profileError,
      });
    }

    const grantedAt = new Date().toISOString();

    const grantResponse = await fetch(
      `${url}/rest/v1/admin_free_access_grants`,
      {
        method: "POST",
        headers: {
          ...serviceHeaders,
          Prefer: "return=minimal",
        },
        body: JSON.stringify({
          user_id: invited.id,
          email: cleanEmail,
          full_name: cleanName,
          granted_by: authUser.id,
          granted_at: grantedAt,
          expires_at: expiresAt,
        }),
      }
    );

    if (!grantResponse.ok) {
      const grantError = await grantResponse.text();

      console.error("Erro ao registrar liberação:", grantError);

      return response(500, {
        error: "Convite criado, mas não foi possível registrar a liberação.",
        details: grantError,
      });
    }

    return response(200, {
      ok: true,
      message: "Convite gratuito para empresa enviado.",
      grantedAt,
      expiresAt,
      role: "company",
    });
  } catch (error) {
    console.error("Erro em admin-free-user:", error);

    return response(500, {
      error: "Erro interno ao processar o acesso gratuito.",
    });
  }
};