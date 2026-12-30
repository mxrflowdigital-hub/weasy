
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
    const token = event.headers.authorization?.replace(/^Bearer\s+/i, "");
    const url = process.env.SUPABASE_URL;
    const anon = process.env.SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;

    const ownerEmails = [
      "contato@weasyvagas.com.br",
      "miguelrosarosalino@gmail.com",
    ];

    if (!token || !url || !anon || !secret) {
      return response(401, {
        error: "Sessão ou configuração indisponível.",
      });
    }

    // Verifica usuário autenticado.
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

    // Verifica se é administrador.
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

    // Somente proprietários podem gerenciar cortesias.
    const authenticatedEmail = String(authUser.email || "")
      .trim()
      .toLowerCase();

    if (!ownerEmails.includes(authenticatedEmail)) {
      return response(403, {
        error: "Somente os proprietários podem gerenciar acessos gratuitos.",
      });
    }

    const serviceHeaders = {
      apikey: secret,
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    };

    // Data atual no fuso de São Paulo.
    const dateParts = new Intl.DateTimeFormat("en", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const datePart = (type) =>
      dateParts.find((part) => part.type === type)?.value;

    const today = `${datePart("year")}-${datePart("month")}-${datePart("day")}`;

    // CONSULTAR HISTÓRICO.
    if (event.httpMethod === "GET") {
      const grantsResponse = await fetch(
        `${url}/rest/v1/admin_free_access_grants?select=user_id,email,full_name,granted_at,expires_at,revoked_at,revoked_by&order=granted_at.desc&limit=500`,
        { headers: serviceHeaders }
      );

      const grants = await grantsResponse.json();

      if (!grantsResponse.ok) {
        console.error("[Weasy/Admin] Erro no histórico:", grants);

        return response(500, {
          error: "Não foi possível consultar o histórico de liberações.",
        });
      }

      const formattedGrants = grants.map((grant) => {
        let status = "Ativo";

        if (grant.revoked_at) {
          status = "Removido";
        } else if (grant.expires_at && grant.expires_at < today) {
          status = "Expirado";
        }

        return {
          ...grant,
          status,
        };
      });

      return response(200, {
        isOwner: true,
        grants: formattedGrants,
      });
    }

    // RECEBER DADOS.
    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return response(400, {
        error: "Dados enviados inválidos.",
      });
    }

    // REMOVER ACESSO GRATUITO.
    if (body.action === "remove") {
      const userId = String(body.userId || "").trim();

      if (!userId) {
        return response(400, {
          error: "Usuário não informado.",
        });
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
        console.error("[Weasy/Admin] Erro ao remover:", revoked);

        return response(500, {
          error: "Não foi possível remover o acesso gratuito.",
        });
      }

      if (!Array.isArray(revoked) || !revoked.length) {
        return response(404, {
          error: "Acesso gratuito não encontrado ou já removido.",
        });
      }

      return response(200, {
        ok: true,
        message: "Acesso gratuito removido.",
      });
    }

    // VALIDAR NOVO CONVITE.
    const cleanName = String(body.name || "").trim();
    const cleanEmail = String(body.email || "").trim().toLowerCase();
    const expiresAt = String(body.expiresAt || "").trim();

    if (
      !cleanName ||
      !cleanEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return response(400, {
        error: "Informe nome e e-mail válidos.",
      });
    }

    // Validar formato e existência real da data.
    const validDateFormat = /^\d{4}-\d{2}-\d{2}$/.test(expiresAt);

    let validCalendarDate = false;

    if (validDateFormat) {
      const parsedDate = new Date(`${expiresAt}T00:00:00.000Z`);

      validCalendarDate =
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === expiresAt;
    }

    if (!validCalendarDate || expiresAt < today) {
      return response(400, {
        error: "Informe uma data limite válida, igual ou posterior a hoje.",
      });
    }

    // CONVIDAR COMO EMPRESA.
    const inviteResponse = await fetch(`${url}/auth/v1/invite`, {
      method: "POST",
      headers: serviceHeaders,
      body: JSON.stringify({
        email: cleanEmail,
        data: {
          full_name: cleanName,
          role: "company",
          free_access: true,
        },
        redirect_to: "https://weasyvagas.com.br/painel-empresa.html",
      }),
    });

    const invited = await inviteResponse.json();

    if (!inviteResponse.ok || !invited.id) {
      console.error("[Weasy/Admin] Erro no convite:", invited);

      return response(400, {
        error:
          invited.msg ||
          invited.message ||
          "Não foi possível enviar o convite. O e-mail pode já estar cadastrado.",
      });
    }

    // GARANTIR PERFIL COM ROLE COMPANY.
    const profileResponse = await fetch(
      `${url}/rest/v1/profiles?on_conflict=id`,
      {
        method: "POST",
        headers: {
          ...serviceHeaders,
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          id: invited.id,
          full_name: cleanName,
          role: "company",
        }),
      }
    );

    if (!profileResponse.ok) {
      const detail = await profileResponse.text();

      console.error("[Weasy/Admin] Erro ao configurar perfil:", detail);

      return response(500, {
        error: "Convite criado, mas não foi possível configurar o perfil da empresa.",
      });
    }

    // REGISTRAR LIBERAÇÃO E VALIDADE.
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
      const detail = await grantResponse.text();

      console.error("[Weasy/Admin] Falha ao registrar liberação:", detail);

      return response(500, {
        error: "Convite criado, mas não foi possível registrar a liberação.",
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
    console.error("[Weasy/Admin] Erro em admin-free-user:", error);

    return response(500, {
      error: "Erro interno ao processar o acesso gratuito.",
    });
  }
};

                   SSUUMMMMAARRYY OOFF LLEESSSS CCOOMMMMAANNDDSS

      Commands marked with * may be preceded by a number, _N.
      Notes in parentheses indicate the behavior if _N is given.
      A key preceded by a caret indicates the Ctrl key; thus ^K is ctrl-K.

  h  H                 Display this help.
  q  :q  Q  :Q  ZZ     Exit.
 ---------------------------------------------------------------------------

                           MMOOVVIINNGG

  e  ^E  j  ^N  CR  *  Forward  one line   (or _N lines).
  y  ^Y  k  ^K  ^P  *  Backward one line   (or _N lines).
  J                 *  Forward  one line, but don't stop at end-of-file.
  K  Y              *  Backward one line, but don't stop at beginning-of-file.
  ESC-j             *  Forward  one file line (or _N file lines).
  ESC-k             *  Backward one file line (or _N file lines).
  f  ^F  ^V  SPACE  *  Forward  one window (or _N lines).
  b  ^B  ESC-v      *  Backward one window (or _N lines).
  z                 *  Forward  one window (and set window to _N).
  w                 *  Backward one window (and set window to _N).
  ESC-SPACE         *  Forward  one window, but don't stop at end-of-file.
  ESC-b             *  Backward one window, but don't stop at beginning-of-file.
  d  ^D             *  Forward  one half-window (and set half-window to _N).
  u  ^U             *  Backward one half-window (and set half-window to _N).
