
"use strict";

/* ==========================================================
   WEASY — PAINEL ADMINISTRATIVO PREMIUM
   Candidaturas + Indicadores independentes
   ========================================================== */

const db = window.EMPREGOS_DB;

/* 1. CONFIGURAÇÃO */

const PAGE_SIZE = 20;
const SEARCH_LIMIT = 50;
const PDF_LINK_SECONDS = 120;
const RESUME_BUCKET = "candidate-resumes";

const APP_COLUMNS = {
  id: "id",
  job: "job_id",
  candidate: "candidate_id",
  status: "status",
  createdAt: "created_at",
};

const C = APP_COLUMNS;

const STATUS = {
  pending: "Nova",
  viewed: "Em análise",
  approved: "Aprovada",
  rejected: "Reprovada",
};

const STATUS_ORDER = ["pending", "viewed", "approved", "rejected"];
const CONFIRM_STATUSES = new Set(["approved", "rejected"]);

const EMPLOYMENT_LABELS = {
  clt: "CLT",
  pj: "PJ",
  internship: "Estágio",
  temporary: "Temporário",
  freelance: "Freelancer",
  apprentice: "Jovem aprendiz",
};

const WORK_MODE_LABELS = {
  onsite: "Presencial",
  remote: "Remoto",
  hybrid: "Híbrido",
};

/* 2. UTILITÁRIOS */

const $ = (selector, root = document) => root.querySelector(selector);

const els = {
  gate: $("#adminGate"),
  app: $("#adminApp"),
  user: $("#adminUser"),
  logout: $("#logoutButton"),
  filterForm: $("#filterForm"),
  searchInput: $("#searchInput"),
  statusFilters: $("#statusFilters"),
  summary: $("#adminSummary"),
  error: $("#adminError"),
  tableWrap: $("#tableWrap"),
  body: $("#applicationsBody"),
  empty: $("#adminEmpty"),
  pagination: $("#pagination"),
  prev: $("#prevPage"),
  next: $("#nextPage"),
  pageInfo: $("#pageInfo"),
  detailDialog: $("#detailDialog"),
  detailTitle: $("#detailTitle"),
  detailBody: $("#detailBody"),
  detailClose: $("#detailClose"),
  confirmDialog: $("#confirmDialog"),
  confirmText: $("#confirmText"),
  confirmOk: $("#confirmOk"),
  toast: $("#adminToast"),

  metrics: {
    subscribers: $("#metricSubscribers"),
    companies: $("#metricCompanies"),
    applications: $("#adminTotalApplications"),
    topJobsName: $("#metricTopJobsName"),
    topJobsCount: $("#metricTopJobsCount"),
    topApplicationsName: $("#metricTopApplicationsName"),
    topApplicationsCount: $("#metricTopApplicationsCount"),
    updatedAt: $("#metricsUpdatedAt"),
    topJobsChart: $("#top10JobsChart"),
    topApplicationsChart: $("#top10ApplicationsChart"),
    companyActivityBody: $("#adminCompanyActivityBody"),
  },
};

const state = {
  page: 1,
  status: "",
  term: "",
  total: 0,
  rows: [],
  related: {
    profiles: new Map(),
    jobs: new Map(),
    companies: new Map(),
  },
  loadId: 0,
  detailId: 0,
  current: null,
  statusSection: null,
  statusChanged: false,
  busy: false,
};

function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);

  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;

  if (options.attrs) {
    Object.entries(options.attrs).forEach(([name, value]) => {
      node.setAttribute(name, value);
    });
  }

  node.append(...children);
  return node;
}

function formatDate(value) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatDateOnly(value) {
  if (!value) return "—";

  const parts = String(value).split("-");
  if (parts.length !== 3) return "—";

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatMoney(value) {
  const number = Number(value);

  if (value === null || value === undefined || Number.isNaN(number)) {
    return null;
  }

  return number.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function placeText(city, state) {
  return [city, state].filter(Boolean).join(" - ");
}

function unique(list) {
  return [...new Set(list)];
}

function escapeLike(term) {
  return term.replace(/[\\%_]/g, (char) => `\\${char}`);
}

let toastTimer;

function showToast(message, isError = false) {
  if (!els.toast) return;

  els.toast.textContent = message;
  els.toast.classList.toggle("admin-toast--error", isError);
  els.toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    els.toast.classList.remove("show");
  }, 3500);
}

function showError(message) {
  els.error.textContent = message;
  els.error.hidden = false;
}

function clearError() {
  els.error.textContent = "";
  els.error.hidden = true;
}

function candidateName(row) {
  return state.related.profiles.get(row[C.candidate])?.full_name
    || "Candidato sem nome";
}

function statusBadge(status) {
  const known = Object.hasOwn(STATUS, status);

  return el("span", {
    className: `admin-status admin-status--${known ? status : "unknown"}`,
    text: known ? STATUS[status] : status || "—",
  });
}

/* 3. ACESSO */

function showGate(message, isError = false) {
  els.gate.textContent = message;
  els.gate.classList.toggle("admin-gate--error", isError);
  els.gate.hidden = false;
}

async function requireAdmin() {
  if (!db) {
    showGate("Não foi possível conectar ao servidor.", true);
    return null;
  }

  const { data: sessionData, error: sessionError } =
    await db.auth.getSession();

  if (sessionError) {
    console.error(sessionError);
    showGate("Não foi possível verificar sua sessão.", true);
    return null;
  }

  const session = sessionData?.session;

  if (!session) {
    window.location.replace("entrar.html");
    return null;
  }

  const { data, error } = await db
    .from("admins")
    .select("user_id")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error) {
    console.error("[Weasy/Admin] Falha ao consultar admins:", error);
    showGate("Não foi possível verificar seu acesso.", true);
    return null;
  }

  if (!data) {
    showGate("Acesso restrito aos administradores da Weasy.", true);

    setTimeout(() => {
      window.location.replace("index.html");
    }, 2500);

    return null;
  }

  return session.user;
}

/* 4. CONSULTAS */

async function selectByIds(table, columns, ids, column = "id") {
  if (!ids.length) return [];

  const { data, error } = await db
    .from(table)
    .select(columns)
    .in(column, ids);

  if (error) throw error;

  return data || [];
}

async function searchIds(term) {
  const pattern = `%${escapeLike(term)}%`;

  const [people, titles, companies] = await Promise.all([
    db.from("profiles")
      .select("id")
      .ilike("full_name", pattern)
      .limit(SEARCH_LIMIT),

    db.from("jobs")
      .select("id")
      .ilike("title", pattern)
      .limit(SEARCH_LIMIT),

    db.from("companies")
      .select("id")
      .ilike("name", pattern)
      .limit(SEARCH_LIMIT),
  ]);

  [people, titles, companies].forEach((result) => {
    if (result.error) throw result.error;
  });

  let jobIds = titles.data.map((job) => job.id);
  const companyIds = companies.data.map((company) => company.id);

  if (companyIds.length) {
    const { data, error } = await db
      .from("jobs")
      .select("id")
      .in("company_id", companyIds)
      .limit(SEARCH_LIMIT);

    if (error) throw error;

    jobIds = unique([
      ...jobIds,
      ...data.map((job) => job.id),
    ]);
  }

  return {
    candidateIds: people.data.map((person) => person.id),
    jobIds,
  };
}

async function fetchApplications({ page, status, term }) {
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = db
    .from("applications")
    .select("*", { count: "exact" })
    .order(C.createdAt, { ascending: false })
    .range(from, to);

  if (status) query = query.eq(C.status, status);

  if (term) {
    const { candidateIds, jobIds } = await searchIds(term);
    const conditions = [];

    if (candidateIds.length) {
      conditions.push(`${C.candidate}.in.(${candidateIds.join(",")})`);
    }

    if (jobIds.length) {
      conditions.push(`${C.job}.in.(${jobIds.join(",")})`);
    }

    if (!conditions.length) return { rows: [], total: 0 };

    query = query.or(conditions.join(","));
  }

  const { data, error, count } = await query;

  if (error) throw error;

  return {
    rows: data || [],
    total: count ?? 0,
  };
}

function validateColumns(row) {
  const missing = Object.values(C).filter((name) => !(name in row));

  if (missing.length) {
    const error = new Error(
      `A tabela applications não possui: ${missing.join(", ")}.`
    );

    error.code = "APP_COLUMNS";
    throw error;
  }
}

async function fetchRelated(rows) {
  const candidateIds = unique(
    rows.map((row) => row[C.candidate]).filter(Boolean)
  );

  const jobIds = unique(
    rows.map((row) => row[C.job]).filter(Boolean)
  );

  const [profiles, jobs] = await Promise.all([
    selectByIds("profiles", "id, full_name, phone, city, state, created_at", candidateIds),
    selectByIds("jobs", "id, title, city, state, company_id", jobIds),
  ]);

  const companyIds = unique(
    jobs.map((job) => job.company_id).filter(Boolean)
  );

  const companies = await selectByIds(
    "companies",
    "id, name",
    companyIds
  );

  return {
    profiles: new Map(profiles.map((item) => [item.id, item])),
    jobs: new Map(jobs.map((item) => [item.id, item])),
    companies: new Map(companies.map((item) => [item.id, item])),
  };
}

/* 5. INDICADORES INDEPENDENTES */

function setMetric(element, value) {
  if (element) element.textContent = String(value);
}

function setRanking(nameElement, countElement, name, count) {
  setMetric(nameElement, name || "Ainda sem dados");
  setMetric(countElement, count ?? 0);
}

async function fetchAllRows(table, columns, pageSize = 1000) {
  const rows = [];
  let from = 0;

  while (true) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .range(from, from + pageSize - 1);

    if (error) throw error;

    const page = data || [];
    rows.push(...page);

    if (page.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function fetchMetricCount(table, column = "id") {
  const { count, error } = await db
    .from(table)
    .select(column, { count: "exact", head: true });

  if (error) throw error;

  return count ?? 0;
}

async function loadSubscribersMetric() {
  try {
    const count = await fetchMetricCount("subscriptions");
    setMetric(els.metrics.subscribers, count);
  } catch (error) {
    console.error("[Weasy/Admin] Falha no indicador de assinaturas:", error);
    setMetric(els.metrics.subscribers, "Indisponível");
  }
}

async function loadCompaniesMetric() {
  try {
    const count = await fetchMetricCount("companies");
    setMetric(els.metrics.companies, count);
  } catch (error) {
    console.error("[Weasy/Admin] Falha no indicador de empresas:", error);
    setMetric(els.metrics.companies, "Indisponível");
  }
}

async function loadApplicationsMetric() {
  try {
    const count = await fetchMetricCount("applications");
    setMetric(els.metrics.applications, count);
  } catch (error) {
    console.error("[Weasy/Admin] Falha no indicador de candidaturas:", error);
    setMetric(els.metrics.applications, "Indisponível");
  }
}

let topJobsChartInstance = null;
let topApplicationsChartInstance = null;

function renderTopTenChart(canvas, previous, rows, label) {
  if (!canvas || typeof Chart === "undefined") return previous;
  if (previous) previous.destroy();

  const top = rows.slice(0, 10);

  return new Chart(canvas, {
    type: "bar",
    data: {
      labels: top.map((item) => item.name),
      datasets: [{
        label,
        data: top.map((item) => item.count),
        backgroundColor: "#2875ed",
        borderRadius: 6,
      }],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0 } },
        y: { grid: { display: false } },
      },
    },
  });
}

async function loadCompanyRankings() {
  try {
    const [jobs, applications] = await Promise.all([
      fetchAllRows("jobs", "id, company_id, status"),
      fetchAllRows("applications", "job_id, candidate_id"),
    ]);

    const publishedJobs = jobs.filter((job) => job.status === "published");
    const jobsByCompany = new Map();
    const jobCompanyMap = new Map(jobs.map((job) => [job.id, job.company_id]));
    const candidatesByCompany = new Map();

    publishedJobs.forEach((job) => {
      if (!job.company_id) return;

      jobsByCompany.set(
        job.company_id,
        (jobsByCompany.get(job.company_id) || 0) + 1
      );
    });

    applications.forEach((application) => {
      const companyId = jobCompanyMap.get(application.job_id);

      if (!companyId || !application.candidate_id) return;

      if (!candidatesByCompany.has(companyId)) {
        candidatesByCompany.set(companyId, new Set());
      }

      candidatesByCompany.get(companyId).add(application.candidate_id);
    });

    const companyIds = unique([
      ...jobsByCompany.keys(),
      ...candidatesByCompany.keys(),
    ]);

    const companies = await selectByIds("companies", "id, name", companyIds);
    const names = new Map(
      companies.map((company) => [company.id, company.name || "Empresa sem nome"])
    );

    const jobsRanking = [...jobsByCompany.entries()]
      .map(([id, count]) => ({
        id,
        name: names.get(id) || "Empresa",
        count,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));

    const candidatesRanking = [...candidatesByCompany.entries()]
      .map(([id, candidates]) => ({
        id,
        name: names.get(id) || "Empresa",
        count: candidates.size,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));

    topJobsChartInstance = renderTopTenChart(
      els.metrics.topJobsChart,
      topJobsChartInstance,
      jobsRanking,
      "Vagas publicadas"
    );

    topApplicationsChartInstance = renderTopTenChart(
      els.metrics.topApplicationsChart,
      topApplicationsChartInstance,
      candidatesRanking,
      "Currículos recebidos"
    );

    const topJobs = jobsRanking[0];
    const topCandidates = candidatesRanking[0];

    setRanking(
      els.metrics.topJobsName,
      els.metrics.topJobsCount,
      topJobs?.name || "Ainda sem dados",
      topJobs?.count || 0
    );

    setRanking(
      els.metrics.topApplicationsName,
      els.metrics.topApplicationsCount,
      topCandidates?.name || "Ainda sem dados",
      topCandidates?.count || 0
    );

    const activity = companyIds.map((id) => {
      const published = jobsByCompany.get(id) || 0;
      const candidates = candidatesByCompany.get(id)?.size || 0;

      return {
        id,
        name: names.get(id) || "Empresa",
        published,
        candidates,
        total: published + candidates,
      };
    }).sort((a, b) =>
      b.total - a.total ||
      b.candidates - a.candidates ||
      b.published - a.published
    ).slice(0, 10);

    if (els.metrics.companyActivityBody) {
      els.metrics.companyActivityBody.replaceChildren();

      if (!activity.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "Ainda não há movimentações registradas.";

        row.append(cell);
        els.metrics.companyActivityBody.append(row);
      } else {
        activity.forEach((item, index) => {
          const row = document.createElement("tr");

          [
            String(index + 1),
            item.name,
            String(item.published),
            String(item.candidates),
            String(item.total),
          ].forEach((value) => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.append(cell);
          });

          els.metrics.companyActivityBody.append(row);
        });
      }
    }
  } catch (error) {
    console.error("[Weasy/Admin] Falha nos rankings das empresas:", error);

    setRanking(
      els.metrics.topJobsName,
      els.metrics.topJobsCount,
      "Indisponível",
      "—"
    );

    setRanking(
      els.metrics.topApplicationsName,
      els.metrics.topApplicationsCount,
      "Indisponível",
      "—"
    );

    if (els.metrics.companyActivityBody) {
      els.metrics.companyActivityBody.textContent =
        "Não foi possível carregar a movimentação das empresas.";
    }
  }
}

async function loadBusinessMetrics() {
  const metricElements = els.metrics;
  if (!metricElements) return;

  await Promise.all([
    loadSubscribersMetric(),
    loadCompaniesMetric(),
    loadApplicationsMetric(),
    loadCompanyRankings(),
  ]);

  if (metricElements.updatedAt) {
    metricElements.updatedAt.textContent =
      `Atualizado em ${new Date().toLocaleString("pt-BR")}`;
  }
}

/* 6. CONTADORES DE CANDIDATURAS */

async function loadCounts() {
  try {
    const requests = [
      db.from("applications").select(C.id, {
        count: "exact",
        head: true,
      }),

      ...STATUS_ORDER.map((status) =>
        db.from("applications")
          .select(C.id, { count: "exact", head: true })
          .eq(C.status, status)
      ),
    ];

    const results = await Promise.all(requests);
    const keys = ["all", ...STATUS_ORDER];

    results.forEach((result, index) => {
      const badge = $(`[data-count="${keys[index]}"]`);

      if (badge) {
        badge.textContent = result.error
          ? "–"
          : String(result.count ?? 0);
      }
    });
  } catch (error) {
    console.error("[Weasy/Admin] Falha ao carregar contadores:", error);
  }
}

/* 7. ALTERAÇÃO DE STATUS */

async function updateStatus(applicationId, newStatus) {
  const { data, error } = await db.rpc(
    "admin_update_application_status",
    {
      p_application_id: applicationId,
      p_status: newStatus,
    }
  );

  if (error) {
    if (error.code === "PGRST202") {
      throw new Error(
        'A função "admin_update_application_status" não foi encontrada.'
      );
    }

    if (error.code === "42501") {
      throw new Error("Sem permissão para alterar o status.");
    }

    throw error;
  }

  if (data === false) {
    throw new Error("Nenhuma candidatura foi atualizada.");
  }

  if (data !== true) {
    throw new Error("Resposta inesperada ao atualizar o status.");
  }
}

/* 8. LISTA DE CANDIDATURAS */

async function loadApplications() {
  const loadId = ++state.loadId;

  els.tableWrap.setAttribute("aria-busy", "true");
  els.summary.textContent = "Carregando candidaturas...";
  clearError();

  try {
    const { rows, total } = await fetchApplications({
      page: state.page,
      status: state.status,
      term: state.term,
    });

    if (rows.length) validateColumns(rows[0]);

    const related = await fetchRelated(rows);

    if (loadId !== state.loadId) return;

    if (!rows.length && total > 0 && state.page > 1) {
      state.page = Math.ceil(total / PAGE_SIZE);
      await loadApplications();
      return;
    }

    state.rows = rows;
    state.total = total;
    state.related = related;

    renderList();
  } catch (error) {
    if (loadId !== state.loadId) return;

    console.error("[Weasy/Admin] Falha ao carregar candidaturas:", error);

    state.rows = [];
    state.total = 0;

    renderList({ failed: true });

    showError(
      error.code === "APP_COLUMNS"
        ? error.message
        : `Não foi possível carregar as candidaturas: ${error.message || "erro desconhecido."}`
    );
  } finally {
    if (loadId === state.loadId) {
      els.tableWrap.removeAttribute("aria-busy");
    }
  }
}

function cell(label, children) {
  return el("td", {
    attrs: { "data-label": label },
  }, [
    el("div", { className: "admin-cell" }, children),
  ]);
}

function buildRow(row) {
  const profile = state.related.profiles.get(row[C.candidate]);
  const job = state.related.jobs.get(row[C.job]);
  const company = state.related.companies.get(job?.company_id);

  const detailsButton = el("button", {
    className: "admin-btn",
    text: "Ver detalhes",
    attrs: {
      type: "button",
      "aria-label": `Ver detalhes da candidatura de ${candidateName(row)}`,
    },
  });

  detailsButton.addEventListener("click", () => openDetails(row));

  return el("tr", {}, [
    cell("Candidato", [
      el("strong", { text: candidateName(row) }),
      el("small", {
        text: placeText(profile?.city, profile?.state) || "Local não informado",
      }),
    ]),

    cell("Vaga", [
      el("strong", { text: job?.title || "Vaga não encontrada" }),
      el("small", { text: placeText(job?.city, job?.state) }),
    ]),

    cell("Empresa", [
      document.createTextNode(company?.name || "—"),
    ]),

    cell("Data", [
      document.createTextNode(formatDate(row[C.createdAt])),
    ]),

    cell("Status", [
      statusBadge(row[C.status]),
    ]),

    cell("Ações", [
      detailsButton,
    ]),
  ]);
}

function renderRows() {
  els.body.replaceChildren(...state.rows.map(buildRow));
}

function renderList({ failed = false } = {}) {
  renderRows();

  const totalPages = Math.max(1, Math.ceil(state.total / PAGE_SIZE));
  const hasRows = state.rows.length > 0;
  const filtering = Boolean(state.status || state.term);

  els.tableWrap.hidden = !hasRows;
  els.empty.hidden = hasRows || failed;

  els.empty.textContent = filtering
    ? "Nenhuma candidatura encontrada com estes filtros."
    : "Nenhuma candidatura encontrada.";

  els.pagination.hidden = totalPages <= 1;
  els.pageInfo.textContent = `Página ${state.page} de ${totalPages}`;
  els.prev.disabled = state.page <= 1;
  els.next.disabled = state.page >= totalPages;

  els.summary.textContent = failed
    ? ""
    : `${state.total} ${state.total === 1 ? "candidatura" : "candidaturas"}` +
      (filtering ? " (filtro aplicado)" : "");
}

/* 9. DETALHES E CURRÍCULO */

function field(label, value, {
  wide = false,
  text = false,
  node = null,
} = {}) {
  const dd = el("dd", {
    className: text ? "admin-text" : "",
  });

  if (node) {
    dd.append(node);
  } else {
    dd.textContent = value || "—";
  }

  return el("div", {
    className: `admin-field${wide ? " admin-field--wide" : ""}`,
  }, [
    el("dt", { text: label }),
    dd,
  ]);
}

function section(title, children) {
  return el("section", {
    className: "admin-section",
  }, [
    el("h3", { text: title }),
    ...children,
  ]);
}

function safeLink(url) {
  try {
    const parsed = new URL(url);

    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return el("a", {
        text: url,
        attrs: {
          href: parsed.href,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      });
    }
  } catch {
    /* URL inválida. */
  }

  return document.createTextNode(url);
}

function renderStatusSection() {
  const row = state.current;
  if (!row || !state.statusSection) return;

  const current = row[C.status];

  const buttons = STATUS_ORDER.map((key) => {
    const button = el("button", {
      className: `admin-status-btn admin-status-btn--${key}`,
      text: STATUS[key],
      attrs: {
        type: "button",
        "aria-pressed": String(current === key),
      },
    });

    button.disabled = current === key || state.busy;
    button.addEventListener("click", () => requestStatusChange(key));

    return button;
  });

  state.statusSection.replaceChildren(
    el("h3", { text: "Andamento" }),

    el("p", {}, [
      document.createTextNode("Status atual: "),
      statusBadge(current),
    ]),

    el("div", {
      className: "admin-status-actions",
    }, buttons)
  );
}

function buildResumeSection(resume) {
  if (!resume) {
    return section("Currículo", [
      el("p", {
        className: "admin-muted",
        text: "Este candidato ainda não preencheu o currículo.",
      }),
    ]);
  }

  const skills = Array.isArray(resume.skills) ? resume.skills : [];

  const fields = el("dl", {
    className: "admin-fields",
  }, [
    field("Objetivo profissional", resume.professional_title),
    field("Último emprego", resume.last_job),

    field("LinkedIn", null, {
      node: resume.linkedin ? safeLink(resume.linkedin) : document.createTextNode("—"),
    }),

    field("Habilidades", null, {
      wide: true,
      node: skills.length
        ? el("div", {
            className: "admin-chips",
          }, skills.map((skill) => el("span", {
            className: "admin-chip",
            text: skill,
          })))
        : document.createTextNode("—"),
    }),

    field("Resumo profissional", resume.summary, {
      wide: true,
      text: true,
    }),

    field("Experiência profissional", resume.experience, {
      wide: true,
      text: true,
    }),

    field("Formação acadêmica", resume.education, {
      wide: true,
      text: true,
    }),
  ]);

  const pdfStatus = el("p", {
    className: "admin-pdf-status",
    attrs: { role: "status" },
  });

  const children = [fields];

  if (resume.resume_file_path) {
    const pdfButton = el("button", {
      className: "admin-btn admin-btn--primary",
      text: "Abrir currículo em PDF",
      attrs: { type: "button" },
    });

    pdfButton.addEventListener("click", () => {
      openResumePdf(resume.resume_file_path, pdfButton, pdfStatus);
    });

    children.push(
      el("div", {
        attrs: { style: "margin-top:18px" },
      }, [pdfButton]),
      pdfStatus
    );
  } else {
    children.push(
      el("p", {
        className: "admin-muted",
        text: "Nenhum currículo em PDF foi enviado.",
      })
    );
  }

  return section("Currículo", children);
}

function buildJobSection(row, job) {
  const company = state.related.companies.get(job?.company_id);

  if (!job) {
    return section("Vaga", [
      el("p", {
        className: "admin-muted",
        text: "Vaga não encontrada.",
      }),
    ]);
  }

  const min = formatMoney(job.salary_min);
  const max = formatMoney(job.salary_max);
  const salary = min && max ? `${min} a ${max}` : min || max;

  return section("Vaga", [
    el("dl", {
      className: "admin-fields",
    }, [
      field("Título", job.title),
      field("Empresa", company?.name),
      field("Local", placeText(job.city, job.state)),
      field("Candidatura enviada em", formatDate(row[C.createdAt])),
      field("Tipo de contratação", EMPLOYMENT_LABELS[job.employment_type] || job.employment_type),
      field("Modalidade", WORK_MODE_LABELS[job.work_mode] || job.work_mode),
      field("Faixa salarial", salary),
      field("Descrição", job.description, {
        wide: true,
        text: true,
      }),
    ]),
  ]);
}

async function openDetails(row) {
  const detailId = ++state.detailId;

  state.current = row;
  state.statusChanged = false;

  const profile = state.related.profiles.get(row[C.candidate]);

  els.detailTitle.textContent = candidateName(row);

  els.detailBody.replaceChildren(
    el("p", {
      className: "admin-muted",
      text: "Carregando detalhes...",
    })
  );

  if (!els.detailDialog.open) els.detailDialog.showModal();

  try {
    const [resumes, jobs] = await Promise.all([
      row[C.candidate]
        ? db
            .from("resumes")
            .select("professional_title, summary, experience, education, skills, linkedin, last_job, resume_file_path")
            .eq("candidate_id", row[C.candidate])
            .limit(1)
            .then(({ data, error }) => {
              if (error) throw error;
              return data || [];
            })
        : Promise.resolve([]),

      selectByIds(
        "jobs",
        "id, title, description, city, state, employment_type, work_mode, salary_min, salary_max, company_id",
        [row[C.job]].filter(Boolean)
      ),
    ]);

    if (detailId !== state.detailId) return;

    const candidateSection = section("Candidato", [
      el("dl", {
        className: "admin-fields",
      }, [
        field("Nome", profile?.full_name),
        field("Telefone", profile?.phone),
        field("Cidade", placeText(profile?.city, profile?.state)),
        field("Data de liberação / cadastro", formatDate(profile?.created_at)),
      ]),
    ]);

    state.statusSection = el("section", {
      className: "admin-section",
    });

    els.detailBody.replaceChildren(
      state.statusSection,
      candidateSection,
      buildResumeSection(resumes[0] || null),
      buildJobSection(row, jobs[0] || null)
    );

    renderStatusSection();
  } catch (error) {
    if (detailId !== state.detailId) return;

    console.error("[Weasy/Admin] Falha ao carregar detalhes:", error);

    els.detailBody.replaceChildren(
      el("p", {
        className: "admin-pdf-status admin-pdf-status--error",
        text: `Não foi possível carregar os detalhes: ${error.message}`,
      })
    );
  }
}

async function openResumePdf(path, button, statusElement) {
  statusElement.className = "admin-pdf-status";
  statusElement.replaceChildren();

  const popup = window.open("", "_blank");
  if (popup) popup.opener = null;

  button.disabled = true;
  statusElement.textContent = "Gerando link seguro...";

  try {
    const { data, error } = await db.storage
      .from(RESUME_BUCKET)
      .createSignedUrl(path, PDF_LINK_SECONDS);

    if (error) throw error;

    if (popup) {
      popup.location.href = data.signedUrl;
      statusElement.textContent =
        `Link temporário aberto em nova aba (válido por ${PDF_LINK_SECONDS / 60} minutos).`;
    } else {
      statusElement.replaceChildren(
        document.createTextNode("O navegador bloqueou a nova aba. "),

        el("a", {
          text: "Clique aqui para abrir o PDF",
          attrs: {
            href: data.signedUrl,
            target: "_blank",
            rel: "noopener noreferrer",
          },
        }),

        document.createTextNode(
          ` (link válido por ${PDF_LINK_SECONDS / 60} minutos).`
        )
      );
    }
  } catch (error) {
    if (popup) popup.close();

    console.error("[Weasy/Admin] Falha ao gerar link do PDF:", error);

    statusElement.className = "admin-pdf-status admin-pdf-status--error";
    statusElement.textContent =
      "Não foi possível gerar o link do PDF. Verifique as permissões do armazenamento.";
  } finally {
    button.disabled = false;
  }
}

/* 10. CONFIRMAÇÃO E STATUS */

function askConfirmation(message, confirmLabel) {
  return new Promise((resolve) => {
    els.confirmText.textContent = message;
    els.confirmOk.textContent = confirmLabel;

    els.confirmDialog.returnValue = "cancel";

    els.confirmDialog.addEventListener(
      "close",
      () => resolve(els.confirmDialog.returnValue === "confirm"),
      { once: true }
    );

    els.confirmDialog.showModal();
  });
}

async function requestStatusChange(newStatus) {
  const row = state.current;

  if (!row || state.busy || row[C.status] === newStatus) return;

  if (CONFIRM_STATUSES.has(newStatus)) {
    const job = state.related.jobs.get(row[C.job]);

    const confirmed = await askConfirmation(
      `Deseja marcar a candidatura de ${candidateName(row)}${job ? ` para a vaga "${job.title}"` : ""} como "${STATUS[newStatus]}"?`,
      newStatus === "approved" ? "Aprovar candidatura" : "Reprovar candidatura"
    );

    if (!confirmed) return;
  }

  state.busy = true;
  renderStatusSection();

  try {
    await updateStatus(row[C.id], newStatus);

    row[C.status] = newStatus;
    state.statusChanged = true;

    renderRows();

    await Promise.all([
      loadCounts(),
      loadBusinessMetrics(),
    ]);

    showToast(`Status alterado para "${STATUS[newStatus]}".`);
  } catch (error) {
    console.error("[Weasy/Admin] Falha ao atualizar status:", error);
    showToast(error.message || "Não foi possível atualizar o status.", true);
  } finally {
    state.busy = false;
    renderStatusSection();
  }
}

/* 11. EVENTOS */

function setStatusFilter(status) {
  state.status = status;
  state.page = 1;

  els.statusFilters
    .querySelectorAll("[data-status]")
    .forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.status === status)
      );
    });

  loadApplications();
}

function applySearch() {
  const term = els.searchInput.value.trim();
  if (term === state.term) return;

  state.term = term;
  state.page = 1;

  loadApplications();
}

function bindEvents() {
  els.statusFilters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (button) setStatusFilter(button.dataset.status);
  });

  els.filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applySearch();
  });

  let searchTimer;

  els.searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applySearch, 450);
  });

  els.prev.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      loadApplications();
    }
  });

  els.next.addEventListener("click", () => {
    state.page += 1;
    loadApplications();
  });

  els.detailClose.addEventListener("click", () => {
    els.detailDialog.close();
  });

  els.detailDialog.addEventListener("click", (event) => {
    if (event.target === els.detailDialog) {
      els.detailDialog.close();
    }
  });

  els.detailDialog.addEventListener("close", () => {
    state.detailId += 1;
    state.current = null;
    state.statusSection = null;

    if (state.statusChanged && state.status) {
      loadApplications();
    }

    state.statusChanged = false;
  });

  els.logout.addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      showToast("Não foi possível sair da conta.", true);
      return;
    }

    window.location.href = "entrar.html";
  });

  db.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      window.location.replace("entrar.html");
    }
  });
}

/* 12. INICIALIZAÇÃO E CONTATOS */

async function adminAccessToken() {
  const { data } = await db.auth.getSession();
  return data.session?.access_token;
}

async function loadAdminCompanyEmails() {
  const container = $("#adminCompanyEmails");
  if (!container) return;

  try {
    const token = await adminAccessToken();

    const response = await fetch("/.netlify/functions/admin-companies", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Falha ao consultar empresas.");
    }

    container.replaceChildren();

    if (!result.companies?.length) {
      container.textContent = "Nenhuma empresa cadastrada.";
      return;
    }

    result.companies.forEach((company) => {
      const label = document.createElement("label");
      label.className = "admin-company-email-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "company-email-check";
      checkbox.value = company.email || "";
      checkbox.disabled = !company.email;

      const text = document.createElement("span");
      text.textContent =
        `${company.name || "Empresa"} — ${company.email || "E-mail não localizado"} — cadastro: ${formatDate(company.created_at)}`;

      label.append(checkbox, text);
      container.append(label);
    });
  } catch (error) {
    container.textContent = error.message;
  }
}

/* 13. ACESSOS GRATUITOS */

function createTableCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  return cell;
}

function freeAccessStatus(grant) {
  if (grant.status) return grant.status;

  if (grant.revoked_at) return "Removido";

  if (grant.expires_at) {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (grant.expires_at < today) return "Expirado";
  }

  return "Ativo";
}

async function removeFreeAccess(userId, name) {
  const confirmed = await askConfirmation(
    `Deseja remover o acesso gratuito de ${name}? Essa ação não cancela assinaturas pagas.`,
    "Remover acesso"
  );

  if (!confirmed) return;

  try {
    const token = await adminAccessToken();

    const response = await fetch("/.netlify/functions/admin-free-user", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "remove",
        userId,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Não foi possível remover o acesso.");
    }

    showToast("Acesso gratuito removido.");
    await loadAdminFreeAccess();
  } catch (error) {
    console.error("[Weasy/Admin] Erro ao remover acesso:", error);
    showToast(error.message, true);
  }
}

async function loadAdminFreeAccess() {
  const card = $("#adminFreeUserCard");
  if (!card) return;

  try {
    const token = await adminAccessToken();

    const response = await fetch("/.netlify/functions/admin-free-user", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await response.json();

    if (!response.ok) {
      card.hidden = true;

      if (response.status !== 403) {
        console.warn("[Weasy/Admin] Acesso cortesia:", result.error);
      }

      return;
    }

    if (!result.isOwner) {
      card.hidden = true;
      return;
    }

    card.hidden = false;

    const body = $("#adminFreeAccessBody");
    if (!body) return;

    body.replaceChildren();

    if (!result.grants?.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 6;
      cell.textContent = "Nenhuma empresa liberada gratuitamente ainda.";

      row.append(cell);
      body.append(row);
      return;
    }

    result.grants.forEach((grant) => {
      const row = document.createElement("tr");
      const status = freeAccessStatus(grant);

      row.append(
        createTableCell(grant.full_name || "—"),
        createTableCell(grant.email || "—"),
        createTableCell(formatDate(grant.granted_at)),
        createTableCell(formatDateOnly(grant.expires_at)),
        createTableCell(status)
      );

      const actionCell = document.createElement("td");

      if (status === "Ativo") {
        const removeButton = document.createElement("button");

        removeButton.type = "button";
        removeButton.className = "admin-btn";
        removeButton.textContent = "Remover";

        removeButton.addEventListener("click", () => {
          removeFreeAccess(
            grant.user_id,
            grant.full_name || grant.email || "esta empresa"
          );
        });

        actionCell.append(removeButton);
      } else {
        actionCell.textContent = "—";
      }

      row.append(actionCell);
      body.append(row);
    });
  } catch (error) {
    card.hidden = true;
    console.error(
      "[Weasy/Admin] Não foi possível carregar acessos gratuitos:",
      error
    );
  }
}

/* 14. FERRAMENTAS ADMINISTRATIVAS */

function bindAdminCompanyTools() {
  const selectAll = $("#selectAllCompanyEmails");
  const copy = $("#copyCompanyEmails");
  const form = $("#adminFreeUserForm");

  selectAll?.addEventListener("click", () => {
    const boxes = [
      ...document.querySelectorAll(".company-email-check:not(:disabled)"),
    ];

    const allChecked =
      boxes.length > 0 && boxes.every((box) => box.checked);

    boxes.forEach((box) => {
      box.checked = !allChecked;
    });

    selectAll.textContent = allChecked
      ? "Selecionar todos"
      : "Desmarcar todos";
  });

  copy?.addEventListener("click", async () => {
    const emails = [
      ...document.querySelectorAll(".company-email-check:checked"),
    ]
      .map((box) => box.value)
      .filter(Boolean);

    if (!emails.length) {
      showToast("Selecione pelo menos um e-mail.", true);
      return;
    }

    try {
      await navigator.clipboard.writeText(emails.join("; "));
      showToast(`${emails.length} e-mail(s) copiado(s).`);
    } catch {
      showToast("Não foi possível copiar os e-mails.", true);
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const message = $("#adminFreeUserMessage");
    const button = form.querySelector("button[type='submit']");
    const name = $("#freeUserName")?.value.trim();
    const email = $("#freeUserEmail")?.value.trim();
    const expiresAt = $("#freeUserExpiresAt")?.value;

    if (!expiresAt) {
      message.textContent = "Informe a data limite de acesso.";
      return;
    }

    button.disabled = true;
    message.textContent = "Enviando convite gratuito para empresa...";

    try {
      const token = await adminAccessToken();

      const response = await fetch("/.netlify/functions/admin-free-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name,
          email,
          expiresAt,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Não foi possível liberar o usuário."
        );
      }

      message.textContent =
        `Convite de empresa enviado. Validade até ${formatDateOnly(expiresAt)}.`;

      form.reset();

      await loadAdminFreeAccess();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

/* 15. INICIALIZAÇÃO */

async function initializeAdminPage() {
  try {
    const user = await requireAdmin();
    if (!user) return;

    els.gate.hidden = true;
    els.app.hidden = false;
    els.user.textContent = user.email || "Administrador";

    bindEvents();
    bindAdminCompanyTools();

    await Promise.all([
      loadApplications(),
      loadCounts(),
      loadBusinessMetrics(),
      loadAdminCompanyEmails(),
      loadAdminFreeAccess(),
    ]);
  } catch (error) {
    console.error("[Weasy/Admin] Erro ao iniciar o painel:", error);

    els.app.hidden = true;

    showGate(
      "Ocorreu um erro ao carregar o painel. Tente novamente.",
      true
    );
  }
}

initializeAdminPage();
