exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "https://weasyvagas.com.br",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  const response = (statusCode, body) => ({
    statusCode,
    headers,
    body: JSON.stringify(body)
  });

  if (event.httpMethod === "OPTIONS") {
    return response(200, { ok: true });
  }

  if (event.httpMethod !== "POST") {
    return response(405, { error: "Método não permitido." });
  }

  try {
    const token = event.headers.authorization?.replace(/^Bearer\s+/i, "");

    if (!token) {
      return response(401, { error: "Sessão não encontrada." });
    }

    const url = process.env.SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !anon || !secret) {
      return response(500, { error: "Configuração do servidor incompleta." });
    }

    // Validar sessão
    const authResponse = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: anon,
        Authorization: `Bearer ${token}`
      }
    });

    const authUser = await authResponse.json();

    if (!authResponse.ok || !authUser.id) {
      return response(401, { error: "Sessão inválida." });
    }

    const { email, role, companyId } = JSON.parse(event.body || "{}");

    if (!email || !companyId || !["admin", "recruiter", "viewer"].includes(role)) {
      return response(400, { error: "Dados inválidos." });
    }

    // Verificar responsável pela empresa
    const companyResponse = await fetch(
      `${url}/rest/v1/companies?id=eq.${encodeURIComponent(companyId)}&select=id,owner_id`,
      {
        headers: {
          apikey: secret,
          Authorization: `Bearer ${secret}`
        }
      }
    );

    const companies = await companyResponse.json();
    const company = companies[0];

    if (!company || company.owner_id !== authUser.id) {
      return response(403, {
        error: "Somente o responsável pela empresa pode convidar usuários."
      });
    }

    // O plano permite até quatro usuários ativos por empresa (incluindo o responsável).
    const membersResponse = await fetch(
      `${url}/rest/v1/company_members?company_id=eq.${encodeURIComponent(companyId)}&active=eq.true&select=id`,
      { headers: { apikey: secret, Authorization: `Bearer ${secret}` } }
    );
    const activeMembers = await membersResponse.json();
    if (!membersResponse.ok) {
      return response(500, { error: "Não foi possível validar o limite de usuários." });
    }
    if (activeMembers.length >= 3) {
      return response(400, { error: "O limite é de 4 usuários por empresa, contando o responsável. Desative um acesso antes de adicionar outro." });
    }

    // Enviar convite
    const inviteResponse = await fetch(`${url}/auth/v1/invite`, {
      method: "POST",
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email,
        redirect_to: "https://weasyvagas.com.br/"
      })
    });

    const invitation = await inviteResponse.json();

    if (!inviteResponse.ok || !invitation.id) {
      return response(400, {
        error: invitation.msg || invitation.message || "Não foi possível enviar o convite."
      });
    }

    // Vincular usuário à empresa
    const memberResponse = await fetch(
      `${url}/rest/v1/company_members?on_conflict=company_id,user_id`,
      {
        method: "POST",
        headers: {
          apikey: secret,
          Authorization: `Bearer ${secret}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify({
          company_id: companyId,
          user_id: invitation.id,
          email: email.toLowerCase(),
          role,
          active: true,
          created_by: authUser.id
        })
      }
    );

    if (!memberResponse.ok) {
      return response(500, {
        error: "Convite enviado, mas houve erro ao vincular o usuário à empresa."
      });
    }

    return response(200, {
      ok: true,
      message: "Convite enviado com sucesso."
    });

  } catch (error) {
    return response(500, {
      error: "Erro interno ao processar o convite."
    });
  }
};