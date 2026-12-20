
exports.handler = async (event) => {
  const jobId = event.queryStringParameters?.id;

  const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!jobId || !UUID_PATTERN.test(jobId)) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: "ID de vaga inválido."
    };
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: "Configuração do Supabase ausente."
    };
  }

  const baseUrl = "https://www.weasyvagas.com.br";
  const canonical = `${baseUrl}/vaga.html?id=${jobId}`;

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/get_public_job_details`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({ p_job_id: jobId })
      }
    );

    if (!response.ok) {
      console.error(
        "Erro na consulta da vaga:",
        response.status
      );
      throw new Error("Falha ao consultar vaga.");
    }

    const rows = await response.json();
    const job = rows?.[0];

    if (!job) {
      return {
        statusCode: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex"
        },
        body: `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Vaga não encontrada | Weasy</title>
</head>
<body>
<main>
<h1>Vaga não encontrada</h1>
<p>Esta oportunidade não está disponível.</p>
<a href="/vagas.html">Ver outras vagas</a>
</main>
</body>
</html>`
      };
    }

    const title = escapeHTML(job.title);
    const description = escapeHTML(job.description);
    const company = escapeHTML(job.company_name);
    const city = escapeHTML(job.city);
    const state = escapeHTML(job.state);

    const modeLabels = {
      onsite: "Presencial",
      remote: "Remoto",
      hybrid: "Híbrido"
    };

    const workMode = modeLabels[job.work_mode];

    if (!workMode) {
      throw new Error("Modalidade da vaga não reconhecida.");
    }

    const locationText = job.work_mode === "remote"
      ? "Remoto — Brasil"
      : `${city} - ${state}`;

    const structuredDescription =
      job.work_mode === "remote"
        ? `${job.description}\n\nModalidade: Remoto, 100% remoto.`
        : `${job.description}\n\nModalidade: ${workMode}.`;

    const structuredData = {
      "@context": "https://schema.org",
      "@type": "JobPosting",
      "title": job.title,
      "description": structuredDescription,
      "datePosted": job.created_at,
      "hiringOrganization": {
        "@type": "Organization",
        "name": job.company_name
      }
    };

    if (job.work_mode === "remote") {
      structuredData.jobLocationType = "TELECOMMUTE";
      structuredData.applicantLocationRequirements = {
        "@type": "Country",
        "name": "Brasil"
      };
    } else {
      structuredData.jobLocation = {
        "@type": "Place",
        "address": {
          "@type": "PostalAddress",
          "addressLocality": job.city,
          "addressRegion": job.state,
          "addressCountry": "BR"
        }
      };
    }

    const jsonLD = JSON.stringify(structuredData)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026");

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">

  <title>${title} | Weasy</title>

  <meta
    name="description"
    content="${escapeHTML(job.description).slice(0, 155)}"
  >

  <link rel="canonical" href="${canonical}">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

  <link
    href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&amp;display=swap"
    rel="stylesheet"
  >

  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/public.css">

  <script type="application/ld+json">${jsonLD}</script>
</head>

<body class="site">

<a class="skip-link" href="#conteudo">
  Pular para o conteúdo
</a>

<header class="site-header" id="siteHeader">
  <noscript>
    <nav>
      <a href="/index.html">Início</a>
      <a href="/vagas.html">Vagas</a>
      <a href="/entrar.html">Entrar</a>
    </nav>
  </noscript>
</header>

<main id="conteudo">
  <section class="section">
    <div class="container">

      <a href="/vagas.html" class="btn btn--outline pub-back">
        Voltar para vagas
      </a>

      <div id="jobDetails" style="margin-top: 32px;">

        <article class="job">
          <span class="badge">Oportunidade</span>

          <h1>${title}</h1>

          <ul class="job__meta">
            <li>${company}</li>
            <li>${locationText}</li>
            <li>${workMode}</li>
          </ul>

          <h2>Descrição da vaga</h2>

          <p style="white-space: pre-line">${description}</p>

          <button
            type="button"
            id="applyButton"
            class="btn btn--primary btn--lg"
          >
            Candidatar-se
          </button>
        </article>

      </div>

      <div id="shareMount"></div>

    </div>
  </section>

  <div
    class="toast"
    id="toast"
    role="status"
    aria-live="polite"
  ></div>
</main>

<footer class="site-footer" id="siteFooter"></footer>

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="/config.js"></script>
<script src="/supabase-client.js"></script>
<script src="/vaga.js"></script>
<script src="/site.js"></script>
<script src="/compartilhar-vaga.js"></script>

</body>
</html>`;

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=60"
      },
      body: html
    };

  } catch (error) {
    console.error("Erro na função job-page:", error);

    return {
      statusCode: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8"
      },
      body: "Não foi possível carregar esta vaga."
    };
  }
};
