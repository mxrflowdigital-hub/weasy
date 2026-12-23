
"use strict";

/* WEASY — GESTÃO DE CANDIDATOS */

const db = window.EMPREGOS_DB;

const jobTitle = document.querySelector("#jobTitle");
const jobLocation = document.querySelector("#jobLocation");
const candidateCount = document.querySelector("#candidateCount");
const resultsCount = document.querySelector("#resultsCount");
const candidatesList = document.querySelector("#candidatesList");
const logoutButton = document.querySelector("#logoutButton");

const keywordFilter = document.querySelector("#keywordFilter");
const areaFilter = document.querySelector("#areaFilter");
const cityFilter = document.querySelector("#cityFilter");
const educationFilter = document.querySelector("#educationFilter");
const statusFilter = document.querySelector("#statusFilter");
const clearFiltersButton = document.querySelector("#clearFilters");

let allCandidates = [];
let currentJob = null;

const statusLabels = {
  pending: "Nova",
  viewed: "Em análise",
  approved: "Aprovada",
  rejected: "Reprovada"
};

function createElement(tag, text, className) {
  const element = document.createElement(tag);

  if (text !== undefined) {
    element.textContent = text;
  }

  if (className) {
    element.className = className;
  }

  return element;
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getApplicationStatus(status) {
  return statusLabels[status] || status || "Não informado";
}

function showError(text) {
  candidatesList.replaceChildren(
    createElement("p", text, "candidate-empty")
  );
}

async function initializeCandidatesPage() {
  if (!db) {
    showError("Não foi possível conectar ao servidor.");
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

    const user = sessionData.session.user;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError) throw profileError;

    if (profile.role !== "company") {
      showError("Esta área é exclusiva para empresas.");
      return;
    }

    const { data: company, error: companyError } = await db
      .from("companies")
      .select("id")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (companyError) throw companyError;

    if (!company) {
      showError("Não encontramos os dados da sua empresa.");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const jobId = params.get("job");

    if (!jobId) {
      showError("Não foi possível identificar a vaga selecionada.");
      return;
    }

    // CONFERE SE A VAGA PERTENCE À EMPRESA LOGADA
    const { data: job, error: jobError } = await db
      .from("jobs")
      .select("id, title, city, state")
      .eq("id", jobId)
      .eq("company_id", company.id)
      .single();

    if (jobError) throw jobError;

    currentJob = job;

    jobTitle.textContent = job.title || "Candidatos da vaga";
    jobLocation.textContent =
      `${job.city || ""}${job.state ? " - " + job.state : ""}`;

    await loadCandidates(job.id);

  } catch (error) {
    console.error(error);
    showError("Erro ao carregar a página: " + error.message);
  }
}

async function loadCandidates(jobId) {
  candidatesList.replaceChildren(
    createElement("p", "Carregando candidatos...", "candidates-loading")
  );

  const { data: applications, error: applicationsError } = await db
    .from("applications")
    .select("id, candidate_id, status, created_at")
    .eq("job_id", jobId)
    .order("created_at", { ascending: false });

  if (applicationsError) throw applicationsError;

  if (!applications || applications.length === 0) {
    allCandidates = [];
    updateCounters();
    showError("Ainda não existem candidatos inscritos nesta vaga.");
    return;
  }

  const candidateIds = [
    ...new Set(
      applications
        .map(application => application.candidate_id)
        .filter(Boolean)
    )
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

  allCandidates = applications.map(application => ({
    application,
    profile: profilesMap.get(application.candidate_id) || {},
    resume: resumesMap.get(application.candidate_id) || {}
  }));

  updateCounters();
  renderCandidates();
}

function updateCounters() {
  candidateCount.textContent = allCandidates.length;
}

function renderCandidates() {
  candidatesList.replaceChildren();

  const keyword = normalizeText(keywordFilter.value);
  const area = normalizeText(areaFilter.value);
  const city = normalizeText(cityFilter.value);
  const education = normalizeText(educationFilter.value);
  const status = statusFilter.value;

  const filteredCandidates = allCandidates.filter(item => {
    const profile = item.profile;
    const resume = item.resume;
    const application = item.application;

    const searchableText = normalizeText([
      profile.full_name,
      resume.professional_title,
      resume.summary,
      resume.experience,
      resume.skills
    ].join(" "));

    const candidateCity = normalizeText(profile.city);
    const candidateEducation = normalizeText(resume.education);
    const candidateArea = normalizeText([
      resume.professional_title,
      resume.skills,
      resume.summary
    ].join(" "));

    const matchesKeyword =
      !keyword || searchableText.includes(keyword);

    const matchesArea =
      !area || candidateArea.includes(area);

    const matchesCity =
      !city || candidateCity.includes(city);

    const matchesEducation =
      !education || candidateEducation.includes(education);

    const matchesStatus =
      !status || application.status === status;

    return (
      matchesKeyword &&
      matchesArea &&
      matchesCity &&
      matchesEducation &&
      matchesStatus
    );
  });

  resultsCount.textContent =
    `${filteredCandidates.length} resultado(s)`;

  if (filteredCandidates.length === 0) {
    candidatesList.appendChild(
      createElement(
        "p",
        "Nenhum candidato encontrado com esses filtros.",
        "candidate-empty"
      )
    );
    return;
  }

  filteredCandidates.forEach(item => {
    const { application, profile, resume } = item;

    const card = createElement(
      "article",
      undefined,
      "candidate-result-card"
    );

    const top = createElement(
      "div",
      undefined,
      "candidate-result-top"
    );

    const information = createElement("div");

    const name = createElement(
      "h3",
      profile.full_name || "Candidato",
      "candidate-result-name"
    );

    const professionalTitle = createElement(
      "p",
      resume.professional_title || "Título profissional não informado",
      "candidate-result-title"
    );

    information.append(name, professionalTitle);

    const statusClass = {
      pending: "pending",
      viewed: "viewed",
      approved: "approved",
      rejected: "rejected"
    };

    const status = createElement(
      "span",
      getApplicationStatus(application.status),
      `candidate-result-status ${statusClass[application.status] || ""}`
    );

    top.append(information, status);

    const location = createElement(
      "p",
      [
        profile.city,
        profile.state
      ].filter(Boolean).join(" - ") || "Localização não informada",
      "candidate-result-location"
    );

    const summary = createElement(
      "p",
      resume.summary || "Resumo profissional não informado.",
      "candidate-result-summary"
    );

    const actions = createElement(
      "div",
      undefined,
      "candidate-result-actions"
    );

    const detailsButton = createElement(
      "button",
      "Ver detalhes",
      "candidate-action-button"
    );

    detailsButton.type = "button";

    const details = createElement(
      "div",
      undefined,
      "candidate-extra-details"
    );

    details.hidden = true;

    detailsButton.addEventListener("click", () => {
      details.hidden = !details.hidden;

      detailsButton.textContent = details.hidden
        ? "Ver detalhes"
        : "Ocultar detalhes";
    });

    const detailFields = [
      ["Telefone", profile.phone],
      ["Experiência profissional", resume.experience],
      ["Último emprego", resume.last_job],
      ["Formação acadêmica", resume.education],
      ["Habilidades", resume.skills],
      ["LinkedIn", resume.linkedin]
    ];

    detailFields.forEach(([label, value]) => {
      if (!value) return;

      const paragraph = createElement("p");
      const strong = createElement("strong", `${label}: `);

      paragraph.append(
        strong,
        document.createTextNode(value)
      );

      details.appendChild(paragraph);
    });

    if (resume.resume_file_path) {
      const pdfButton = createElement(
        "button",
        "Abrir currículo em PDF",
        "candidate-action-button primary"
      );

      pdfButton.type = "button";

      pdfButton.addEventListener("click", async () => {
        pdfButton.disabled = true;
        pdfButton.textContent = "Preparando PDF...";

        try {
          const { data, error } = await db.storage
            .from("candidate-resumes")
            .createSignedUrl(resume.resume_file_path, 120);

          if (error) throw error;

          window.open(data.signedUrl, "_blank", "noopener");

        } catch (error) {
          console.error(error);
          alert("Não foi possível abrir o currículo: " + error.message);
        } finally {
          pdfButton.disabled = false;
          pdfButton.textContent = "Abrir currículo em PDF";
        }
      });

      actions.appendChild(pdfButton);
    }

    actions.appendChild(detailsButton);

    card.append(
      top,
      location,
      summary,
      actions,
      details
    );

    candidatesList.appendChild(card);
  });
}

// FILTROS
[
  keywordFilter,
  areaFilter,
  cityFilter,
  educationFilter,
  statusFilter
].forEach(control => {
  control.addEventListener("input", renderCandidates);
  control.addEventListener("change", renderCandidates);
});

// LIMPAR FILTROS
clearFiltersButton.addEventListener("click", () => {
  keywordFilter.value = "";
  areaFilter.value = "";
  cityFilter.value = "";
  educationFilter.value = "";
  statusFilter.value = "";

  renderCandidates();
});

// SAIR DA CONTA
logoutButton.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert("Não foi possível sair da conta.");
    return;
  }

  window.location.href = "entrar.html";
});

// INICIAR
initializeCandidatesPage().catch(error => {
  console.error(error);
  showError("Ocorreu um erro ao carregar os candidatos.");
});
