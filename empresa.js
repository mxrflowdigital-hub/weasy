
"use strict";

const db = window.EMPREGOS_DB;

const form = document.querySelector("#companyForm");
const message = document.querySelector("#companyMessage");
const logoutButton = document.querySelector("#logoutButton");

let currentUser = null;
let companyId = null;
let applicationsChart = null;

function showMessage(text, error = false) {
  message.textContent = text;
  message.style.color = error ? "#dc3545" : "#2875ed";
}

function createElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

/* GRÁFICO DE CANDIDATURAS */

function renderApplicationsChart(jobs, applications) {
  const canvas = document.querySelector("#applicationsChart");
  const emptyMessage = document.querySelector("#chartEmptyMessage");

  if (!canvas || !emptyMessage) return;

  if (applicationsChart) {
    applicationsChart.destroy();
    applicationsChart = null;
  }

  if (typeof Chart === "undefined") {
    emptyMessage.hidden = false;
    emptyMessage.textContent = "Não foi possível carregar o gráfico.";
    canvas.hidden = true;
    return;
  }

  if (!jobs || jobs.length === 0) {
    canvas.hidden = true;
    emptyMessage.hidden = false;
    emptyMessage.textContent =
      "Cadastre uma vaga para começar a visualizar os resultados.";
    return;
  }

  const applicationCounts = new Map();

  applications.forEach(application => {
    applicationCounts.set(
      application.job_id,
      (applicationCounts.get(application.job_id) || 0) + 1
    );
  });

  const labels = jobs.map(job => job.title || "Vaga sem título");

  const values = jobs.map(
    job => applicationCounts.get(job.id) || 0
  );

  canvas.hidden = false;
  emptyMessage.hidden = true;

  applicationsChart = new Chart(canvas, {
    type: "bar",

    data: {
      labels,
      datasets: [{
        label: "Candidaturas",
        data: values,
        backgroundColor: "#2875ed",
        hoverBackgroundColor: "#175fcf",
        borderRadius: 7,
        borderSkipped: false,
        maxBarThickness: 48
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          display: false
        },

        tooltip: {
          callbacks: {
            label: context =>
              `${context.parsed.y} candidatura(s)`
          }
        }
      },

      scales: {
        x: {
          grid: {
            display: false
          },
          ticks: {
            color: "#778399",
            maxRotation: 0,
            minRotation: 0
          }
        },

        y: {
          beginAtZero: true,
          ticks: {
            precision: 0,
            stepSize: 1,
            color: "#778399"
          },
          grid: {
            color: "#edf0f5"
          }
        }
      }
    }
  });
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
    } else {
      await loadCompanyJobs();
    }

  } catch (error) {
    console.error(error);
    showMessage("Erro ao carregar a empresa: " + error.message, true);
  }
}

async function loadCompanyJobs() {
  const list = document.querySelector("#companyJobsList");
  const recent = document.querySelector("#dashboardRecentJobs");
  const emptyJobsCount = document.querySelector("#emptyJobsCount");

  if (!companyId) {
    list.textContent = "Cadastre os dados da empresa para começar.";
    recent.textContent = "Suas atividades aparecerão aqui.";

    document.querySelector("#jobsCount").textContent = "0";
    document.querySelector("#applicationsCount").textContent = "0";
    emptyJobsCount.textContent = "0";

    renderApplicationsChart([], []);
    return;
  }

  list.replaceChildren();
  recent.replaceChildren();

  const { data: jobs, error } = await db
    .from("jobs")
    .select("id, title, city, state, status, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    list.textContent = "Não foi possível carregar suas vagas.";
    recent.textContent = "Não foi possível carregar as atividades.";
    return;
  }

  const publishedJobs = jobs.filter(
    job => job.status === "published"
  );

  document.querySelector("#jobsCount").textContent =
    publishedJobs.length;

  if (jobs.length === 0) {
    list.textContent = "Nenhuma vaga cadastrada.";
    recent.textContent = "Você ainda não cadastrou vagas.";

    document.querySelector("#applicationsCount").textContent = "0";
    emptyJobsCount.textContent = "0";

    renderApplicationsChart([], []);
    return;
  }

  const jobIds = jobs.map(job => job.id);

  const { data: applications, error: applicationsError } = await db
    .from("applications")
    .select("job_id")
    .in("job_id", jobIds);

  if (applicationsError) {
    console.error(applicationsError);

    document.querySelector("#applicationsCount").textContent = "—";
    emptyJobsCount.textContent = "—";

    const canvas = document.querySelector("#applicationsChart");
    const emptyMessage = document.querySelector("#chartEmptyMessage");

    if (applicationsChart) {
      applicationsChart.destroy();
      applicationsChart = null;
    }

    canvas.hidden = true;
    emptyMessage.hidden = false;
    emptyMessage.textContent =
      "Não foi possível carregar os dados do gráfico.";

  } else {
    const applicationCounts = new Map();

    applications.forEach(application => {
      applicationCounts.set(
        application.job_id,
        (applicationCounts.get(application.job_id) || 0) + 1
      );
    });

    document.querySelector("#applicationsCount").textContent =
      applications.length;

    const jobsWithoutCandidates = jobs.filter(
      job => !applicationCounts.has(job.id)
    ).length;

    emptyJobsCount.textContent = jobsWithoutCandidates;

    renderApplicationsChart(jobs, applications);
  }

  const statusLabels = {
    published: "Publicada",
    draft: "Rascunho",
    closed: "Encerrada"
  };

  // ATIVIDADES RECENTES NO DASHBOARD

  jobs.slice(0, 4).forEach(job => {
    const item = createElement(
      "article",
      undefined,
      "company-job-item"
    );

    item.append(
      createElement("h3", job.title),
      createElement(
        "p",
        `${job.city || ""}${job.state ? " - " + job.state : ""}`
      ),
      createElement(
        "span",
        statusLabels[job.status] || job.status,
        "company-job-status"
      )
    );

    recent.appendChild(item);
  });

  // LISTA COMPLETA NA ABA VAGAS

  jobs.forEach(job => {
    const card = createElement(
      "article",
      undefined,
      "company-job-item"
    );

    const title = createElement("h3", job.title);

    const location = createElement(
      "p",
      `${job.city || ""}${job.state ? " - " + job.state : ""}`
    );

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

    candidatesButton.addEventListener("click", () => {
      window.location.href =
        `candidatos-empresa.html?job=${encodeURIComponent(job.id)}`;
    });

    card.append(
      title,
      location,
      status,
      candidatesButton
    );

    list.appendChild(card);
  });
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
