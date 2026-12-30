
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

  if (event.httpMethod === "OPTIONS") return response(200, { ok: true });
  if (event.httpMethod !== "GET") {
    return response(405, { error: "Método não permitido." });
  }

  try {
    const token = event.headers.authorization?.replace(/^Bearer\s+/i, "");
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

    const authUser = await authResponse.json();

    if (!authResponse.ok || !authUser.id) {
      return response(401, { error: "Sessão inválida." });
    }

    // Verifica a permissão usando a mesma sessão do painel administrativo.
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

    if (!adminResponse.ok) {
      console.error("[Weasy/Admin] Erro na validação:", admins);
      return response(500, {
        error: "Falha ao verificar a permissão administrativa.",
      });
    }

    if (!Array.isArray(admins) || admins.length === 0) {
      return response(403, {
        error: "Acesso restrito à administração.",
      });
    }

    const [companiesResponse, usersResponse] = await Promise.all([
      fetch(
        `${url}/rest/v1/companies?select=id,name,owner_id,created_at&order=created_at.desc`,
        {
          headers: {
            apikey: secret,
            Authorization: `Bearer ${secret}`,
          },
        }
      ),
      fetch(`${url}/auth/v1/admin/users?page=1&per_page=1000`, {
        headers: {
          apikey: secret,
          Authorization: `Bearer ${secret}`,
        },
      }),
    ]);

    const companies = await companiesResponse.json();
    const usersPayload = await usersResponse.json();

    if (!companiesResponse.ok) {
      console.error("[Weasy/Admin] Erro nas empresas:", companies);
      return response(500, {
        error: "Não foi possível consultar as empresas.",
      });
    }

    if (!usersResponse.ok) {
      console.error("[Weasy/Admin] Erro nos usuários:", usersPayload);
      return response(500, {
        error: "Não foi possível consultar os e-mails.",
      });
    }

    const emails = new Map(
      (usersPayload.users || []).map((user) => [
        user.id,
        user.email || "",
      ])
    );

    return response(200, {
      companies: (companies || []).map((company) => ({
        name: company.name,
        email: emails.get(company.owner_id) || "",
        created_at: company.created_at,
      })),
    });
  } catch (error) {
    console.error("[Weasy/Admin] Erro:", error);
    return response(500, {
      error: "Erro interno ao consultar as empresas.",
    });
  }
};
