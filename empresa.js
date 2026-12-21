
"use strict";

const db = window.EMPREGOS_DB;

const form = document.querySelector("#companyForm");
const message = document.querySelector("#companyMessage");
const logoutButton = document.querySelector("#logoutButton");

let currentUser = null;
let companyId = null;

function showMessage(text, error = false) {
  message.textContent = text;
  message.style.color = error ? "#ff7777" : "#9dbfff";
}

function createElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

async function initializeCompanyPage() {
  if (!db) {
    showMessage("Não foi possível conectar ao servidor.", true);
    return;
  }

  try {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      window.location.href = "entrar.html";
      return;
    }

    currentUser = sessionData.session.user;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", currentUser.id)
      .single();

    if (profileError) throw profileError;

    if (profile.role !== "company") {
      showMessage("Esta área é exclusiva para empresas.", true);
      return;
    }

    const { data: company, error: companyError } = await db
      .from("companies")
      .select("id, name, cnpj, description, website, city, state")
      .eq("owner_id", currentUser.id)
      .maybeSingle();

    if (companyError) throw companyError;

    if (company) {
      companyId = company.id;

      document.querySelector("#companyName").value = company.name || "";
      document.querySelector("#companyCnpj").value = company.cnpj || "";
      document.querySelector("#companyCity").value = company.city || "";
      document.querySelector("#companyState").value = company.state || "";
      document.querySelector("#companyWebsite").value = company.website || "";
      document.querySelector("#companyDescription").value =
        company.description || "";

      await loadCompanyJobs();
    }
  } catch (error) {
    console.error(error);
    showMessage("Erro ao carregar a empresa: " + error.message, true);
  }
}

async function loadCompanyJobs() {
  if (!companyId) return;

  const list = document.querySelector("#companyJobsList");
  list.replaceChildren();

  const { data: jobs, error } = await db
    .from("jobs")
    .select("id, title, city, state, status, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    list.textContent = "Não foi possível carregar suas vagas.";
    return;
  }

  const publishedJobs = jobs.filter(job => job.status === "published");

  document.querySelector("#jobsCount").textContent =
    publishedJobs.length;

  if (jobs.length === 0) {
    list.textContent = "Nenhuma vaga cadastrada.";
    document.querySelector("#applicationsCount").textContent = "0";
    return;
  }

  const jobIds = jobs.map(job => job.id);

  const { count, error: applicationsError } = await db
    .from("applications")
    .select("id", { count: "exact", head: true })
    .in("job_id", jobIds);

  if (applicationsError) {
    console.error(applicationsError);
    document.querySelector("#applicationsCount").textContent = "—";
  } else {
    document.querySelector("#applicationsCount").textContent = count || 0;
  }

  jobs.forEach(job => {
    const card = createElement("article", undefined, "company-job-item");

    const title = createElement("h3", job.title);
    const location = createElement("p", `${job.city || ""} - ${job.state || ""}`);

    const statusLabels = {
      published: "Publicada",
      draft: "Rascunho",
      closed: "Encerrada"
    };

    const status = createElement(
      "span",
      statusLabels[job.status] || job.status,
      "company-job-status"
    );

    const candidatesButton = createElement(
      "button",
      "Ver candidatos",
      "company-candidates-button"
    );

    candidatesButton.type = "button";

    const candidatesArea = createElement(
      "div",
      undefined,
      "company-candidates-area"
    );

    candidatesButton.addEventListener("click", async () => {
      if (candidatesArea.dataset.loaded === "true") {
        candidatesArea.hidden = !candidatesArea.hidden;
        candidatesButton.textContent = candidatesArea.hidden
          ? "Ver candidatos"
          : "Ocultar candidatos";
        return;
      }

      candidatesButton.disabled = true;
      candidatesButton.textContent = "Carregando...";

      await loadJobCandidates(job.id, candidatesArea);

      candidatesArea.dataset.loaded = "true";
      candidatesArea.hidden = false;
      candidatesButton.disabled = false;
      candidatesButton.textContent = "Ocultar candidatos";
    });

    card.append(
      title,
      location,
      status,
      candidatesButton,
      candidatesArea
    );

    list.appendChild(card);
  });
}

async function loadJobCandidates(jobId, area) {
  area.replaceChildren();

  const loading = createElement("p", "Buscando candidaturas...");
  area.appendChild(loading);

  try {
    const { data: applications, error } = await db
      .from("applications")
      .select("id, candidate_id, status, created_at")
      .eq("job_id", jobId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    area.replaceChildren();

    if (!applications || applications.length === 0) {
      area.textContent = "Ainda não existem candidatos para esta vaga.";
      return;
    }

    const candidateIds = [
      ...new Set(applications.map(item => item.candidate_id).filter(Boolean))
    ];

    const { data: profiles, error: profilesError } = await db
      .from("profiles")
      .select("id, full_name, phone, city, state")
      .in("id", candidateIds);

    if (profilesError) throw profilesError;

    const { data: resumes, error: resumesError } = await db
      .from("resumes")
      .select(
        "candidate_id, professional_title, summary, experience, education, skills, linkedin, last_job, resume_file_path"
      )
      .in("candidate_id", candidateIds);

    if (resumesError) throw resumesError;

    const profilesMap = new Map(
      (profiles || []).map(profile => [profile.id, profile])
    );

    const resumesMap = new Map(
      (resumes || []).map(resume => [resume.candidate_id, resume])
    );

    area.replaceChildren();

    const heading = createElement(
      "h4",
      `Candidaturas recebidas (${applications.length})`
    );

    area.appendChild(heading);

    for (const application of applications) {
      const candidate = profilesMap.get(application.candidate_id);
      const resume = resumesMap.get(application.candidate_id);

      const candidateCard = createElement(
        "section",
        undefined,
        "company-candidate-card"
      );

      const name = createElement(
        "h4",
        candidate?.full_name || "Candidato"
      );

      const professionalTitle = createElement(
        "p",
        resume?.professional_title || "Título profissional não informado"
      );

      const city = createElement(
        "p",
        [candidate?.city, candidate?.state].filter(Boolean).join(" - ") ||
          "Localização não informada"
      );

      const phone = createElement(
        "p",
        candidate?.phone
          ? `Telefone: ${candidate.phone}`
          : "Telefone não informado"
      );

      const statusLabels = {
        pending: "Nova",
        viewed: "Em análise",
        approved: "Aprovada",
        rejected: "Reprovada"
      };

      const applicationStatus = createElement(
        "p",
        `Status: ${statusLabels[application.status] || application.status || "Não informado"}`
      );

      candidateCard.append(
        name,
        professionalTitle,
        city,
        phone,
        applicationStatus
      );

      if (resume) {
        const details = createElement("div", undefined, "company-resume-details");

        const fields = [
          ["Resumo profissional", resume.summary],
          ["Experiência profissional", resume.experience],
          ["Último emprego", resume.last_job],
          ["Formação acadêmica", resume.education],
          ["Habilidades", resume.skills],
          ["LinkedIn", resume.linkedin]
        ];

        fields.forEach(([label, value]) => {
          if (!value) return;

          const paragraph = createElement("p");
          const strong = createElement("strong", `${label}: `);
          paragraph.append(strong, document.createTextNode(value));
          details.appendChild(paragraph);
        });

        candidateCard.appendChild(details);

        if (resume.resume_file_path) {
          const pdfButton = createElement(
            "button",
            "Abrir currículo em PDF",
            "company-pdf-button"
          );

          pdfButton.type = "button";

          pdfButton.addEventListener("click", async () => {
            pdfButton.disabled = true;
            pdfButton.textContent = "Preparando PDF...";

            try {
              const { data, error: pdfError } = await db.storage
                .from("candidate-resumes")
                .createSignedUrl(resume.resume_file_path, 120);

              if (pdfError) throw pdfError;

              window.open(data.signedUrl, "_blank", "noopener");

            } catch (error) {
              console.error(error);
              alert("Não foi possível abrir o currículo: " + error.message);
            } finally {
              pdfButton.disabled = false;
              pdfButton.textContent = "Abrir currículo em PDF";
            }
          });

          candidateCard.appendChild(pdfButton);
        }
      } else {
        candidateCard.appendChild(
          createElement("p", "Este candidato ainda não possui currículo cadastrado.")
        );
      }

      area.appendChild(candidateCard);
    }

  } catch (error) {
    console.error(error);
    area.replaceChildren(
      createElement("p", "Erro ao carregar candidatos: " + error.message)
    );
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    showMessage("Entre na sua conta para continuar.", true);
    return;
  }

  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Salvando...";

  try {
    const companyData = {
      owner_id: currentUser.id,
      name: document.querySelector("#companyName").value.trim(),
      cnpj: document.querySelector("#companyCnpj").value.trim() || null,
      city: document.querySelector("#companyCity").value.trim(),
      state: document.querySelector("#companyState").value.trim().toUpperCase(),
      website: document.querySelector("#companyWebsite").value.trim() || null,
      description: document.querySelector("#companyDescription").value.trim()
    };

    let result;

    if (companyId) {
      result = await db
        .from("companies")
        .update(companyData)
        .eq("id", companyId)
        .select("id")
        .single();
    } else {
      result = await db
        .from("companies")
        .insert(companyData)
        .select("id")
        .single();
    }

    if (result.error) throw result.error;

    companyId = result.data.id;

    showMessage("Dados da empresa salvos com sucesso!");
    await loadCompanyJobs();

  } catch (error) {
    console.error(error);
    showMessage("Não foi possível salvar: " + error.message, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Salvar dados da empresa";
  }
});

logoutButton.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    showMessage("Não foi possível sair da conta.", true);
    return;
  }

  window.location.href = "entrar.html";
});

initializeCompanyPage();
