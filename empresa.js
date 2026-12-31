"use strict";

const db = window.EMPREGOS_DB;

const form = document.querySelector("#companyForm");
const message = document.querySelector("#companyMessage");
const logoutButton = document.querySelector("#logoutButton");

let currentUser = null;
let companyId = null;
let applicationsChart = null;
let companyJobs = [];
let currentJobFilter = "published";

function showMessage(text, error = false) {
  if (!message) return;
  message.textContent = text;
  message.style.color = error ? "#dc3545" : "#2875ed";
}

function createElement(tag, text, className) {
  const element = document.createElement(tag);

  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;

  return element;
}

/* =========================================
   NOME DA EMPRESA
========================================= */

function updateCompanyName(name) {
  const companyName = name || "Área empresarial";

  const sidebarName = document.querySelector("#sidebarCompanyName");
  const eyebrow = document.querySelector("#companyTopbarEyebrow");

  if (sidebarName) sidebarName.textContent = companyName;
  if (eyebrow) eyebrow.textContent = companyName;
}

/* =========================================
   GRÁFICO DE CANDIDATURAS
========================================= */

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

/* =========================================
   INICIALIZAÇÃO
========================================= */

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

    const session = sessionData.session;
    currentUser = session.user;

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

    // Verifica se o acesso gratuito está válido ou se existe assinatura ativa.
    const accessResponse = await fetch(
      "/.netlify/functions/company-access-check",
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${session.access_token}`
        },
        cache: "no-store"
      }
    );

    const accessResult = await accessResponse.json();

    if (!accessResponse.ok) {
      throw new Error(
        accessResult.error || "Não foi possível verificar seu acesso."
      );
    }

    if (accessResult.allowed !== true) {
      showMessage(
        "Seu acesso gratuito venceu ou foi removido. Entre em contato com a Weasy para continuar.",
        true
      );
      return;
    }

    const { data: company, error: companyError } = await db
      .from("companies")
      .select("id, name, cnpj, description, website, city, state, contact_phone, contact_email")
      .eq("owner_id", currentUser.id)
      .maybeSingle();

    if (companyError) throw companyError;

    if (company) {
      companyId = company.id;

      document.querySelector("#companyName").value = company.name || "";
      document.querySelector("#companyCnpj").value = company.cnpj || "";
      document.querySelector("#companyPhone").value = company.contact_phone || "";
      document.querySelector("#companyEmail").value = company.contact_email || "";
      document.querySelector("#companyCity").value = company.city || "";
      document.querySelector("#companyState").value = company.state || "";
      document.querySelector("#companyWebsite").value = company.website || "";
      document.querySelector("#companyDescription").value =
        company.description || "";

      updateCompanyName(company.name);

      await loadCompanyJobs();
      await loadCompanyEvents();
      await loadCompanyMembers();

    } else {
      updateCompanyName("Área empresarial");
      await loadCompanyJobs();
    }

  } catch (error) {
    console.error(error);
    showMessage("Erro ao carregar a empresa: " + error.message, true);
  }
}

/* =========================================
   CARREGAR VAGAS
========================================= */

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

    updateJobsLimit(0);
    renderApplicationsChart([], []);
    return;
  }

  list.replaceChildren();
  recent.replaceChildren();

  const { data: jobs, error } = await db
    .from("jobs")
    .select("id, title, city, state, status, created_at, closure_note")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    list.textContent = "Não foi possível carregar suas vagas.";
    recent.textContent = "Não foi possível carregar as atividades.";
    return;
  }

  companyJobs = jobs || [];
  renderDashboardFinalizedJobs();

  const publishedJobs = companyJobs.filter(
    job => job.status === "published"
  );

  document.querySelector("#jobsCount").textContent =
    publishedJobs.length;

  updateJobsLimit(publishedJobs.length);

  if (companyJobs.length === 0) {
    list.textContent = "Nenhuma vaga cadastrada.";
    recent.textContent = "Você ainda não cadastrou vagas.";

    document.querySelector("#applicationsCount").textContent = "0";
    emptyJobsCount.textContent = "0";

    renderApplicationsChart([], []);
    return;
  }

  const jobIds = companyJobs.map(job => job.id);

  const { data: applications, error: applicationsError } = await db
    .from("applications")
    .select("job_id")
    .in("job_id", jobIds);

  if (applicationsError) {
    console.error(applicationsError);

    document.querySelector("#applicationsCount").textContent = "—";
    emptyJobsCount.textContent = "—";

    renderApplicationsChart([], []);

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

    const jobsWithoutCandidates = companyJobs.filter(
      job => !applicationCounts.has(job.id)
    ).length;

    emptyJobsCount.textContent = jobsWithoutCandidates;

    renderApplicationsChart(companyJobs, applications);
  }

  renderRecentJobs(companyJobs);
  renderJobsList();
}

/* =========================================
   LIMITE DE 50 VAGAS
========================================= */

function updateJobsLimit(total) {
  const display = document.querySelector("#jobsLimitDisplay");
  const small = document.querySelector("#publishedJobsLimit");

  if (display) display.textContent = `${total}/50 vagas`;
  if (small) small.textContent = `${total} de 50 vagas publicadas`;
}

/* =========================================
   ATIVIDADES RECENTES
========================================= */

function renderRecentJobs(jobs) {
  const recent = document.querySelector("#dashboardRecentJobs");

  recent.replaceChildren();

  if (!jobs.length) {
    recent.textContent = "Você ainda não cadastrou vagas.";
    return;
  }

  jobs.slice(0, 4).forEach(job => {
    const item = createElement("article", undefined, "company-job-item");

    const location =
      `${job.city || ""}${job.state ? " - " + job.state : ""}`;

    item.append(
      createElement("h3", job.title || "Vaga sem título"),
      createElement("p", location),
      createElement(
        "span",
        getJobStatusLabel(job.status),
        "company-job-status"
      )
    );

    recent.appendChild(item);
  });
}

/* =========================================
   FILTROS E LISTA DE VAGAS
========================================= */

function getJobStatusLabel(status) {
  const labels = {
    published: "Ativa",
    draft: "Rascunho",
    closed: "Congelada",
    frozen: "Congelada",
    finished: "Encerrada",
    cancelled: "Cancelada"
  };

  return labels[status] || status || "Indefinido";
}

function renderDashboardFinalizedJobs() {
  const target = document.querySelector("#dashboardFinalizedJobs");
  if (!target) return;
  target.replaceChildren();

  const finalized = companyJobs.filter(job =>
    job.status === "finished" || job.status === "cancelled"
  );

  if (!finalized.length) {
    target.textContent = "Nenhuma vaga finalizada até o momento.";
    return;
  }

  finalized.forEach(job => {
    const item = createElement("article", undefined, "company-job-item");
    item.append(
      createElement("h3", job.title || "Vaga sem título"),
      createElement(
        "p",
        `${job.status === "finished" ? "Encerrada" : "Cancelada"}${job.closure_note ? " — " + job.closure_note : ""}`
      )
    );
    target.appendChild(item);
  });
}

async function finalizeCompanyJob(job, finalStatus) {
  const action = finalStatus === "finished" ? "encerrar" : "cancelar";
  const observation = window.prompt("Adicione uma observação sobre esta decisão (opcional):");
  if (observation === null) return;

  if (!window.confirm(`Confirma ${action} a vaga "${job.title}"?`)) return;

  try {
    const { error } = await db.from("jobs")
      .update({
        status: finalStatus,
        closure_note: observation.trim() || null
      })
      .eq("id", job.id)
      .eq("company_id", companyId);

    if (error) throw error;
    await loadCompanyJobs();
  } catch (error) {
    console.error(error);
    alert("Não foi possível atualizar a vaga: " + error.message);
  }
}

function renderJobsList() {
  const list = document.querySelector("#companyJobsList");

  list.replaceChildren();

  let filteredJobs = companyJobs;

  if (currentJobFilter === "published") {
    filteredJobs = companyJobs.filter(
      job => job.status === "published"
    );
  }

  if (currentJobFilter === "closed") {
    filteredJobs = companyJobs.filter(
      job => job.status === "closed" || job.status === "frozen"
    );
  }

  if (currentJobFilter === "finalized") {
    filteredJobs = companyJobs.filter(job =>
      job.status === "finished" || job.status === "cancelled"
    );
  }

  if (!filteredJobs.length) {
    list.textContent = "Nenhuma vaga encontrada nesta categoria.";
    return;
  }

  filteredJobs.forEach(job => {
    const card = createElement("article", undefined, "company-job-item");

    const title = createElement(
      "h3",
      job.title || "Vaga sem título"
    );

    const location = createElement(
      "p",
      `${job.city || ""}${job.state ? " - " + job.state : ""}`
    );

    const status = createElement(
      "span",
      getJobStatusLabel(job.status),
      "company-job-status"
    );

    const candidatesButton = createElement(
      "button",
      "Gerenciar processo",
      "company-candidates-button"
    );

    candidatesButton.type = "button";

    candidatesButton.addEventListener("click", () => {
      window.location.href =
        `candidatos-empresa.html?job=${encodeURIComponent(job.id)}`;
    });

    const copyButton = createElement(
      "button",
      "Copiar link da vaga",
      "company-pdf-button"
    );

    copyButton.type = "button";

    copyButton.addEventListener("click", async () => {
      const url = new URL("vaga.html", window.location.origin);
      url.searchParams.set("id", job.id);

      try {
        await navigator.clipboard.writeText(url.href);
        copyButton.textContent = "Link copiado!";
      } catch (error) {
        window.prompt("Copie o link da vaga:", url.href);
      }
    });

    const toggleJobButton = createElement(
      "button",
      job.status === "published" ? "Congelar vaga" : "Reativar vaga",
      "company-pdf-button"
    );
    toggleJobButton.type = "button";
    toggleJobButton.hidden = ["finished", "cancelled"].includes(job.status);
    toggleJobButton.addEventListener("click", async () => {
      const nextStatus = job.status === "published" ? "closed" : "published";
      if (nextStatus === "published") {
        const activeCount = companyJobs.filter(item => item.status === "published").length;
        if (activeCount >= 50) {
          alert("Sua empresa já atingiu o limite de 50 vagas ativas.");
          return;
        }
      }
      toggleJobButton.disabled = true;
      try {
        const { error: updateError } = await db
          .from("jobs")
          .update({ status: nextStatus })
          .eq("id", job.id)
          .eq("company_id", companyId);
        if (updateError) throw updateError;
        await loadCompanyJobs();
      } catch (updateError) {
        console.error(updateError);
        alert("Não foi possível alterar o status da vaga: " + updateError.message);
      } finally {
        toggleJobButton.disabled = false;
      }
    });

    const observation = createElement(
      "p",
      job.closure_note ? `Observação: ${job.closure_note}` : "",
      "company-job-observation"
    );

    const finishButton = createElement("button", "Encerrar vaga", "company-pdf-button");
    finishButton.type = "button";
    finishButton.disabled = ["finished", "cancelled"].includes(job.status);
    finishButton.addEventListener("click", () => finalizeCompanyJob(job, "finished"));

    card.append(
      title,
      location,
      status,
      ...(job.closure_note ? [observation] : []),
      candidatesButton,
      copyButton,
      toggleJobButton,
      finishButton
    );

    list.appendChild(card);
  });
}

document.addEventListener("weasy:job-filter", event => {
  currentJobFilter = event.detail.filter;
  renderJobsList();
});

/* =========================================
   SALVAR DADOS DA EMPRESA
========================================= */

form.addEventListener("submit", async event => {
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
      description: document.querySelector("#companyDescription").value.trim(),
      contact_phone: document.querySelector("#companyPhone").value.trim() || null,
      contact_email: document.querySelector("#companyEmail").value.trim() || null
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

    updateCompanyName(companyData.name);

    showMessage("Dados salvos. Confira as informações e clique em Confirmar dados.");
    const confirmButton = document.querySelector("#confirmCompanySave");
    confirmButton.hidden = false;
    confirmButton.onclick = () => {
      confirmButton.hidden = true;
      showMessage("Dados da empresa confirmados com sucesso!");
    };

    await loadCompanyJobs();
    await loadCompanyEvents();
    await loadCompanyMembers();

  } catch (error) {
    console.error(error);
    showMessage("Não foi possível salvar: " + error.message, true);

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Salvar dados da empresa";
  }
});

/* =========================================
   AGENDA — CALENDÁRIO E COMPROMISSOS
========================================= */

let companyEvents = [];
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = localDateKey(new Date());
let editingEventId = null;

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function eventDateKey(value) {
  const date = new Date(value);
  return localDateKey(date);
}

function formatEventTime(value) {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

async function loadCompanyEvents() {
  const list = document.querySelector("#companyEventsList");
  if (!list) return;
  if (!companyId) {
    list.textContent = "Salve os dados da empresa antes de usar a agenda.";
    renderCompanyCalendar();
    return;
  }

  list.textContent = "Carregando compromissos...";
  const { data: events, error } = await db
    .from("company_events")
    .select("*")
    .eq("company_id", companyId)
    .order("starts_at", { ascending: true });

  if (error) {
    console.error(error);
    list.textContent = "Não foi possível carregar a agenda.";
    return;
  }

  companyEvents = events || [];
  renderCompanyCalendar();
  renderSelectedDayEvents();
}

function renderCompanyCalendar() {
  const grid = document.querySelector("#companyCalendarGrid");
  const title = document.querySelector("#calendarMonthTitle");
  if (!grid || !title) return;

  title.textContent = calendarMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  title.textContent = title.textContent.charAt(0).toLocaleUpperCase("pt-BR") + title.textContent.slice(1);
  grid.replaceChildren();

  const firstWeekday = calendarMonth.getDay();
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  const todayKey = localDateKey(new Date());

  for (let i = 0; i < firstWeekday; i++) {
    const blank = createElement("div", undefined, "company-calendar-empty");
    blank.setAttribute("aria-hidden", "true");
    grid.appendChild(blank);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day);
    const key = localDateKey(date);
    const dayEvents = companyEvents.filter(item => eventDateKey(item.starts_at) === key);
    const button = createElement("button", undefined, "company-calendar-day");
    button.type = "button";
    button.setAttribute("aria-label", `${day} de ${calendarMonth.toLocaleDateString("pt-BR", { month: "long" })}, ${dayEvents.length} compromisso(s)`);
    if (key === todayKey) button.classList.add("is-today");
    if (key === selectedCalendarDate) button.classList.add("is-selected");
    button.appendChild(createElement("span", String(day), "company-calendar-day-number"));
    if (dayEvents.length) {
      button.appendChild(createElement("span", `${dayEvents.length} ${dayEvents.length === 1 ? "evento" : "eventos"}`, "company-calendar-event-count"));
      button.classList.add("has-events");
    }
    button.addEventListener("click", () => {
      selectedCalendarDate = key;
      renderCompanyCalendar();
      renderSelectedDayEvents();
    });
    grid.appendChild(button);
  }
}

function renderSelectedDayEvents() {
  const list = document.querySelector("#companyEventsList");
  const heading = document.querySelector("#selectedDateTitle");
  if (!list) return;

  const [year, month, day] = selectedCalendarDate.split("-").map(Number);
  const selectedDate = new Date(year, month - 1, day);
  if (heading) heading.textContent = `Compromissos de ${selectedDate.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}`;

  const dayEvents = companyEvents.filter(item => eventDateKey(item.starts_at) === selectedCalendarDate);
  list.replaceChildren();
  if (!dayEvents.length) {
    list.appendChild(createElement("p", "Nenhum compromisso neste dia.", "company-calendar-empty-message"));
    return;
  }

  dayEvents.forEach(item => {
    const card = createElement("article", undefined, "company-event-item");
    const info = createElement("div");
    const timeText = item.ends_at
      ? `${formatEventTime(item.starts_at)} – ${formatEventTime(item.ends_at)}`
      : formatEventTime(item.starts_at);
    info.append(createElement("h4", item.title), createElement("p", timeText));
    if (item.description) info.appendChild(createElement("p", item.description));

    const actions = createElement("div", undefined, "company-event-actions");
    const editButton = createElement("button", "Editar");
    editButton.type = "button";
    editButton.addEventListener("click", () => openEventEditor(item));
    const deleteButton = createElement("button", "Excluir");
    deleteButton.type = "button";
    deleteButton.addEventListener("click", async () => {
      if (!confirm("Deseja excluir este compromisso?")) return;
      const { error } = await db.from("company_events").delete().eq("id", item.id).eq("company_id", companyId);
      if (error) {
        console.error(error);
        alert("Não foi possível excluir o compromisso.");
        return;
      }
      await loadCompanyEvents();
    });
    actions.append(editButton, deleteButton);
    card.append(info, actions);
    list.appendChild(card);
  });
}

function openEventEditor(item = null) {
  const editor = document.querySelector("#companyEventEditor");
  const form = document.querySelector("#companyEventForm");
  if (!editor || !form) return;
  editingEventId = item ? item.id : null;
  document.querySelector("#eventEditorTitle").textContent = item ? "Editar compromisso" : "Novo compromisso";
  document.querySelector("#eventTitle").value = item?.title || "";
  document.querySelector("#eventStart").value = item ? toLocalInputValue(item.starts_at) : `${selectedCalendarDate}T09:00`;
  document.querySelector("#eventEnd").value = item?.ends_at ? toLocalInputValue(item.ends_at) : "";
  document.querySelector("#eventDescription").value = item?.description || "";
  const message = document.querySelector("#eventMessage");
  message.textContent = "";
  message.classList.remove("error");
  editor.hidden = false;
  editor.scrollIntoView({ behavior: "smooth", block: "start" });
}

function toLocalInputValue(value) {
  const date = new Date(value);
  const pad = number => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const eventForm = document.querySelector("#companyEventForm");
if (eventForm) {
  eventForm.addEventListener("submit", async event => {
    event.preventDefault();
    const eventMessage = document.querySelector("#eventMessage");
    const submitButton = eventForm.querySelector("button[type='submit']");
    if (!companyId) {
      eventMessage.textContent = "Salve os dados da empresa primeiro.";
      eventMessage.classList.add("error");
      return;
    }

    const title = document.querySelector("#eventTitle").value.trim();
    const startsAt = document.querySelector("#eventStart").value;
    const endsAt = document.querySelector("#eventEnd").value;
    const description = document.querySelector("#eventDescription").value.trim();
    if (endsAt && new Date(endsAt) < new Date(startsAt)) {
      eventMessage.textContent = "O horário de término não pode ser anterior ao início.";
      eventMessage.classList.add("error");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Salvando...";
    try {
      const payload = {
        company_id: companyId,
        title,
        description,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: endsAt ? new Date(endsAt).toISOString() : null
      };
      let result;
      if (editingEventId) {
        result = await db.from("company_events").update(payload).eq("id", editingEventId).eq("company_id", companyId);
      } else {
        result = await db.from("company_events").insert({ ...payload, created_by: currentUser.id });
      }
      if (result.error) throw result.error;

      selectedCalendarDate = startsAt.slice(0, 10);
      calendarMonth = new Date(Number(selectedCalendarDate.slice(0, 4)), Number(selectedCalendarDate.slice(5, 7)) - 1, 1);
      eventForm.reset();
      document.querySelector("#companyEventEditor").hidden = true;
      editingEventId = null;
      await loadCompanyEvents();
    } catch (error) {
      console.error(error);
      eventMessage.textContent = "Não foi possível salvar o compromisso.";
      eventMessage.classList.add("error");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Salvar compromisso";
    }
  });
}

document.querySelector("#newEventButton")?.addEventListener("click", () => openEventEditor());
document.querySelector("#cancelEventButton")?.addEventListener("click", () => {
  document.querySelector("#companyEventEditor").hidden = true;
  eventForm?.reset();
  editingEventId = null;
});
document.querySelector("#calendarPrev")?.addEventListener("click", () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
  renderCompanyCalendar();
});
document.querySelector("#calendarNext")?.addEventListener("click", () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
  renderCompanyCalendar();
});
document.querySelector("#calendarToday")?.addEventListener("click", () => {
  const today = new Date();
  calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  selectedCalendarDate = localDateKey(today);
  renderCompanyCalendar();
  renderSelectedDayEvents();
});

/* =========================================
   EQUIPE — LISTAR USUÁRIOS
========================================= */

async function loadCompanyMembers() {
  const list = document.querySelector("#companyMembersList");

  if (!list || !companyId) return;

  list.textContent = "Carregando usuários...";

  const { data: members, error } = await db
    .from("company_members")
    .select("id, user_id, email, role, active, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error(error);
    list.textContent = "Não foi possível carregar os usuários.";
    return;
  }

  list.replaceChildren();

  if (!members || !members.length) {
    list.textContent = "Nenhum funcionário adicional cadastrado.";
    return;
  }

  members.forEach(member => {
    const item = createElement(
      "article",
      undefined,
      "company-member-item"
    );

    const info = createElement("div");

    const roleLabels = {
      admin: "Administrador",
      recruiter: "Recrutador",
      viewer: "Somente visualização"
    };

    info.append(
      createElement("h4", member.email || "E-mail não registrado"),
      createElement("p", roleLabels[member.role] || member.role),
      createElement("p", member.active ? "Acesso ativo" : "Acesso desativado")
    );

    const status = createElement("span", member.active ? "Acesso ativo" : "Acesso desativado", "company-member-status");
    const toggleButton = createElement("button", member.active ? "Desativar acesso" : "Reativar acesso", "company-member-toggle");
    toggleButton.type = "button";
    toggleButton.addEventListener("click", async () => {
      if (!member.active) {
        const activeCount = members.filter(item => item.active).length;
        if (activeCount >= 3) {
          alert("O limite é de 4 usuários por empresa, incluindo o responsável.");
          return;
        }
      }
      toggleButton.disabled = true;
      try {
        const { error: updateError } = await db.from("company_members")
          .update({ active: !member.active })
          .eq("id", member.id)
          .eq("company_id", companyId);
        if (updateError) throw updateError;
        await loadCompanyMembers();
      } catch (updateError) {
        console.error(updateError);
        alert("Não foi possível alterar o acesso: " + updateError.message);
      } finally {
        toggleButton.disabled = false;
      }
    });

    item.append(info, status, toggleButton);
    list.appendChild(item);
  });
}

/* =========================================
   EQUIPE — CONVIDAR USUÁRIO
========================================= */

const memberForm = document.querySelector("#companyMemberForm");

if (memberForm) {
  memberForm.addEventListener("submit", async event => {
    event.preventDefault();

    const memberMessage = document.querySelector("#memberMessage");
    const submitButton = memberForm.querySelector("button[type='submit']");

    if (!companyId) {
      memberMessage.textContent = "Salve os dados da empresa primeiro.";
      memberMessage.classList.add("error");
      return;
    }

    const email = document.querySelector("#memberEmail").value.trim();
    const role = document.querySelector("#memberRole").value;

    submitButton.disabled = true;
    submitButton.textContent = "Enviando convite...";

    try {
      const { data: sessionData } = await db.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        throw new Error("Sua sessão expirou. Entre novamente.");
      }

      const response = await fetch(
        "/.netlify/functions/company-invite",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${accessToken}`
          },
          body: JSON.stringify({
            email,
            role,
            companyId
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Não foi possível enviar o convite.");
      }

      memberForm.reset();

      memberMessage.classList.remove("error");
      memberMessage.textContent =
        "Convite enviado com sucesso!";

      await loadCompanyMembers();

    } catch (error) {
      console.error(error);
      memberMessage.classList.add("error");
      memberMessage.textContent = error.message;

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "+ Adicionar usuário";
    }
  });
}

/* =========================================
   SAIR DA CONTA
========================================= */

logoutButton.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    showMessage("Não foi possível sair da conta.", true);
    return;
  }

  window.location.href = "entrar.html";
});

/* =========================================
   INICIAR PAINEL
========================================= */

initializeCompanyPage();