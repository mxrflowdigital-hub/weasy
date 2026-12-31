
exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "https://weasyvagas.com.br",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  };

  const response = (statusCode, body) => ({
    statusCode,
    headers,
    body: JSON.stringify(body),
  });

  if (event.httpMethod === "OPTIONS") {
    return response(200, { ok: true });
  }

  if (event.httpMethod !== "GET") {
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

    if (!token || !url || !anon || !secret) {
      return response(401, { error: "Sessão ou configuração indisponível." });
    }

    const authResponse = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`,
      },
    });

    const user = await authResponse.json();

    if (!authResponse.ok || !user.id) {
      return response(401, { error: "Sessão inválida." });
    }

    const serviceHeaders = {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
    };

    const userId = encodeURIComponent(user.id);

    const grantsResponse = await fetch(
      `${url}/rest/v1/admin_free_access_grants?user_id=eq.${userId}&select=user_id,expires_at,revoked_at&order=granted_at.desc`,
      { headers: serviceHeaders }
    );

    const grants = await grantsResponse.json();

    if (!grantsResponse.ok) {
      console.error("[Weasy/Access] Erro ao consultar cortesia:", grants);
      return response(500, { error: "Não foi possível verificar o acesso." });
    }

    // Usuários sem registro de cortesia não são bloqueados por esta regra.
    if (!Array.isArray(grants) || grants.length === 0) {
      return response(200, { allowed: true, reason: "no_grant" });
    }

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const validGrant = grants.find((grant) =>
      !grant.revoked_at &&
      (!grant.expires_at || grant.expires_at >= today)
    );

    if (validGrant) {
      return response(200, {
        allowed: true,
        reason: "free_access",
        expiresAt: validGrant.expires_at,
      });
    }

    // Cortesia vencida ou removida: verificar se existe assinatura ativa.
    const companyResponse = await fetch(
      `${url}/rest/v1/companies?owner_id=eq.${userId}&select=id&limit=1`,
      { headers: serviceHeaders }
    );

    const companies = await companyResponse.json();

    if (!companyResponse.ok) {
      console.error("[Weasy/Access] Erro ao consultar empresa:", companies);
      return response(500, { error: "Não foi possível verificar a empresa." });
    }

    if (companies.length) {
      const companyId = encodeURIComponent(companies[0].id);

      const subscriptionsResponse = await fetch(
        `${url}/rest/v1/subscriptions?company_id=eq.${companyId}&status=eq.active&select=id,started_at,expires_at`,
        { headers: serviceHeaders }
      );

      const subscriptions = await subscriptionsResponse.json();

      if (!subscriptionsResponse.ok) {
        console.error("[Weasy/Access] Erro nas assinaturas:", subscriptions);
        return response(500, {
          error: "Não foi possível verificar a assinatura.",
        });
      }

      const now = Date.now();

      const activeSubscription = subscriptions.some((subscription) => {
        const started = subscription.started_at
          ? new Date(subscription.started_at).getTime()
          : 0;

        const expires = subscription.expires_at
          ? new Date(subscription.expires_at).getTime()
          : Infinity;

        return started <= now && expires >= now;
      });

      if (activeSubscription) {
        return response(200, {
          allowed: true,
          reason: "active_subscription",
        });
      }
    }

    return response(200, {
      allowed: false,
      reason: grants.some((grant) => grant.revoked_at)
        ? "revoked"
        : "expired",
    });

  } catch (error) {
    console.error("[Weasy/Access] Erro:", error);

    return response(500, {
      error: "Erro interno ao verificar o acesso.",
    });
  }
};
