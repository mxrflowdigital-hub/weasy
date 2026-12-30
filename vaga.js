
"use strict";

const db = window.EMPREGOS_DB;
const details = document.querySelector("#jobDetails");

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showError(message) {
  details.innerHTML = `<div class="empty">${escapeHTML(message)}</div>`;
}

async function loadJob() {
  if (!db) {
    showError("Não foi possível conectar ao sistema.");
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const jobId = params.get("id");

  if (!jobId) {
    showError("Vaga não encontrada.");
    return;
  }

  const { data, error } = await db.rpc(
    "get_public_job_details",
    { p_job_id: jobId }
  );

  if (error) {
    console.error("Erro ao carregar vaga:", error);
    showError("Não foi possível carregar esta vaga.");
    return;
  }

  const job = data?.[0];

  if (!job) {
    showError("Esta vaga não está disponível.");
    return;
  }

  const modeLabels = {
    onsite: "Presencial",
    remote: "Remoto",
    hybrid: "Híbrido"
  };

  const workMode = modeLabels[job.work_mode];

  if (!workMode) {
    showError("Não foi possível identificar a modalidade desta vaga.");
    return;
  }

  const location = job.work_mode === "remote"
    ? "Remoto — Brasil"
    : `${job.city} - ${job.state}`;

  const jobTitle = String(job.title ?? "Vaga");
  const jobDescription = String(
    job.description || "Descrição não informada."
  );

  details.innerHTML = `
    <article class="job">
      <span class="badge">Oportunidade</span>

      <h1>${escapeHTML(jobTitle)}</h1>

      <ul class="job__meta">
        <li>${escapeHTML(job.company_name || "Empresa")}</li>
        <li>${escapeHTML(location)}</li>
        <li>${escapeHTML(workMode)}</li>
      </ul>

      <h2>Descrição da vaga</h2>

      <p style="white-space: pre-line">${escapeHTML(jobDescription)}</p>

      <button
        type="button"
        id="applyButton"
        class="btn btn--primary btn--lg"
      >
        Candidatar-se
      </button>
    </article>
  `;

  document.title = `${jobTitle} | Weasy`;

  const applyButton = document.querySelector("#applyButton");

  applyButton.addEventListener("click", async () => {
    applyButton.disabled = true;
    applyButton.textContent = "Verificando...";

    try {
      const {
        data: { session },
        error: authError
      } = await db.auth.getSession();

      if (authError) throw authError;

      const user = session?.user;

      if (!user) {
        const redirect = encodeURIComponent(
          `vaga.html?id=${job.job_id}`
        );

        window.location.href = `entrar.html?redirect=${redirect}`;
        return;
      }

      const { data: resume, error: resumeError } = await db
        .from("resumes")
        .select("id, resume_file_path")
        .eq("candidate_id", user.id)
        .maybeSingle();

      if (resumeError) throw resumeError;

      if (!resume || !resume.resume_file_path) {
        const returnTo = encodeURIComponent(`vaga.html?id=${job.job_id}`);
        alert("Antes de se candidatar, complete seu currículo e envie o arquivo PDF.");
        window.location.href = `candidato.html?return=${returnTo}`;
        return;
      }

      const { data: existing, error: checkError } = await db
        .from("applications")
        .select("id")
        .eq("job_id", job.job_id)
        .eq("candidate_id", user.id)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existing) {
        alert("Você já se candidatou a esta vaga.");
        return;
      }

      const { error: insertError } = await db
        .from("applications")
        .insert({
          job_id: job.job_id,
          candidate_id: user.id,
          status: "pending"
        });

      if (insertError) throw insertError;

      alert("Candidatura enviada com sucesso!");

    } catch (error) {
      console.error("Erro ao candidatar-se:", error);
      alert("Não foi possível enviar sua candidatura. Tente novamente.");

    } finally {
      applyButton.disabled = false;
      applyButton.textContent = "Candidatar-se";
    }
  });
}

loadJob();
