/* ==========================================================
   Weasy — script.js
   1. Config  2. Dados demonstrativos  3. Serviços (futuro Supabase)
   4. Utilitários  5. Renderização  6. Interações  7. Init
   ========================================================== */
"use strict";

/* 1. CONFIG ------------------------------------------------
   Futuro: preencher com as credenciais do projeto Supabase
   (usar apenas a chave pública "anon"; regras de acesso via RLS). */
const CONFIG = {
  SUPABASE_URL: window.EMPREGOS_CONFIG?.SUPABASE_URL || "",
  SUPABASE_ANON_KEY: window.EMPREGOS_CONFIG?.SUPABASE_ANON_KEY || "",
  FEATURED_LIMIT: 6,
};

/* 2. DADOS DEMONSTRATIVOS ----------------------------------
   Conteúdo FICTÍCIO, apenas para visualizar o layout.
   Será substituído por dados da tabela `jobs` / `categories`. */
const STATES = [
  ["AC","Acre"],["AL","Alagoas"],["AP","Amapá"],["AM","Amazonas"],["BA","Bahia"],["CE","Ceará"],
  ["DF","Distrito Federal"],["ES","Espírito Santo"],["GO","Goiás"],["MA","Maranhão"],["MT","Mato Grosso"],
  ["MS","Mato Grosso do Sul"],["MG","Minas Gerais"],["PA","Pará"],["PB","Paraíba"],["PR","Paraná"],
  ["PE","Pernambuco"],["PI","Piauí"],["RJ","Rio de Janeiro"],["RN","Rio Grande do Norte"],
  ["RS","Rio Grande do Sul"],["RO","Rondônia"],["RR","Roraima"],["SC","Santa Catarina"],
  ["SP","São Paulo"],["SE","Sergipe"],["TO","Tocantins"],
];

const CATEGORIES = [
  { id: "tecnologia", name: "Tecnologia", icon: "code" },
  { id: "vendas", name: "Vendas e Comércio", icon: "shop" },
  { id: "marketing", name: "Marketing", icon: "megaphone" },
  { id: "saude", name: "Saúde", icon: "heart" },
  { id: "educacao", name: "Educação", icon: "cap" },
  { id: "logistica", name: "Logística", icon: "truck" },
  { id: "industria", name: "Indústria e Manutenção", icon: "wrench" },
  { id: "administrativo", name: "Administrativo e Financeiro", icon: "chart" },
];


/* 3. SERVIÇOS — SUPABASE */



const JobsService = {
  async list(filters = {}) {
    const db = window.EMPREGOS_DB;

    if (!db) {
      throw new Error("Conexão com o banco não encontrada.");
    }

    let query = db
      .from("jobs")
      .select(`
        id,
        title,
        city,
        state,
        employment_type,
        work_mode,
        category_id,
        companies(name)
      `)
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (filters.cargo) {
      query = query.ilike("title", `%${filters.cargo}%`);
    }

    if (filters.cidade) {
      query = query.ilike("city", `%${filters.cidade}%`);
    }

    if (filters.estado) {
      query = query.eq("state", filters.estado);
    }

    if (filters.category) {
      query = query.eq("category_id", filters.category);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Erro ao buscar vagas:", error);
      throw error;
    }

    const jobs = (data || []).map((j) => ({
      id: j.id,
      title: j.title,
      company: j.companies?.name || "Empresa",
      city: j.city,
      state: j.state,
      category: j.category_id,
      type: j.employment_type,
      mode: j.work_mode,
    }));

    return filterJobs(jobs, filters);
  },
};






const CategoriesService = {
  async list() {

    const db = window.EMPREGOS_DB;

    if (!db) {
      throw new Error("Conexão com o banco não encontrada.");
    }

    const { data, error } = await db
      .from("categories")
      .select("id, name, icon")
      .order("name");

    if (error) throw error;

    return data || [];
  },
};

/* 4. UTILITÁRIOS ------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const norm = (s = "") => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (name) => name.replace(/[^A-Za-zÀ-ú0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const icon = (n) => `<svg class="i"><use href="#i-${n}"/></svg>`;
let categoryNames = new Map(); // id -> nome, carregado do banco (ver loadCategoryNames)
const categoryName = (id) => categoryNames.get(id) ?? CATEGORIES.find((c) => c.id === id)?.name ?? "";

/* Rótulos em português dos valores gravados no banco (usados na busca por palavra-chave). */
const EMPLOYMENT_LABELS = { clt: "CLT", pj: "PJ", internship: "Estágio", temporary: "Temporário", freelance: "Freelancer", apprentice: "Jovem aprendiz" };
const WORK_MODE_LABELS = { onsite: "Presencial", remote: "Remoto", hybrid: "Híbrido" };

function filterJobs(jobs, f) {
  const cargo = norm(f.cargo), kw = norm(f.keyword), cidade = norm(f.cidade);
  return jobs.filter((j) => {
    const blob = norm(`${j.title} ${j.company} ${categoryName(j.category)} ${j.type} ${EMPLOYMENT_LABELS[j.type] ?? ""} ${j.mode} ${WORK_MODE_LABELS[j.mode] ?? ""} ${j.city}`);
    return (!cargo || norm(j.title).includes(cargo))
      && (!kw || blob.includes(kw))
      && (!cidade || norm(j.city).includes(cidade))
      && (!f.estado || j.state === f.estado)
      && (!f.category || j.category === f.category);
  });
}

/* 5. RENDERIZAÇÃO ----------------------------------------- */

function jobCard(j) {
  return `
  <article class="job reveal">
    <div class="job__top">
      <div class="job__logo" aria-hidden="true">${esc(initials(j.company))}</div>
      <div>
        <div class="job__company">${esc(j.company)}</div>
      </div>
      <span class="badge">Vaga disponível</span>
    </div>

    <h3>${esc(j.title)}</h3>

    <ul class="job__meta">
      <li>${icon("pin")}${esc(j.city)}, ${esc(j.state)}</li>
    </ul>

    <div class="tags">
      ${categoryName(j.category) ? `<span class="tag">${esc(categoryName(j.category))}</span>` : ""}
    </div>

    <div class="job__foot">
      <span>Consulte os detalhes da oportunidade</span>
      <a href="vaga.html?id=${encodeURIComponent(j.id)}" class="btn btn--outline">Ver vaga</a>
    </div>
  </article>`;
}


/* Carrega uma única vez o mapa id -> nome das categorias do banco. */
let categoryNamesRequest = null;
function loadCategoryNames() {
  categoryNamesRequest ??= CategoriesService.list()
    .then((list) => new Map(list.map((c) => [c.id, c.name])))
    .catch((error) => {
      console.warn("[Weasy/Vagas] Não foi possível carregar os nomes das categorias:", error);
      categoryNamesRequest = null; // tenta de novo na próxima busca
      return new Map();
    });
  return categoryNamesRequest;
}

async function renderJobs(filters = {}, { searched = false } = {}) {
  const grid = $("#jobsGrid");
  let jobs;

  try {
    categoryNames = await loadCategoryNames();
    jobs = await JobsService.list(filters);
  } catch (error) {
    console.error("[Weasy/Vagas] Falha ao carregar as vagas:", error);
    grid.innerHTML = `<div class="empty">Não foi possível carregar as vagas agora. Tente novamente em instantes.</div>`;
    return;
  }

  if (!jobs.length && !Object.values(filters).some(Boolean)) {
    console.info(
      "[Weasy/Vagas] A consulta não retornou vagas publicadas. Se elas existem no Supabase, " +
      "as políticas RLS de public.jobs provavelmente não permitem leitura pública (veja jobs-public-read.sql)."
    );
  }

  const isAllJobsPage = window.location.pathname.endsWith("vagas.html");
  const limit = isAllJobsPage ? 50 : CONFIG.FEATURED_LIMIT;

  if ($("#jobsTitle")) {
    $("#jobsTitle").textContent = searched
      ? "Resultados da busca"
      : isAllJobsPage ? "Todas as vagas" : "Vagas em destaque";
  }

  grid.innerHTML = jobs.length
    ? jobs.slice(0, searched ? 50 : limit).map(jobCard).join("")
    : `<div class="empty">Nenhuma vaga encontrada. Tente alterar os filtros da busca.</div>`;

  observeReveal();
}

async function renderCategories() {
  const grid = $("#catsGrid");

  if (!grid) return;

  const cats = await CategoriesService.list();

  grid.innerHTML = cats.map((c) => `
    <button class="cat reveal" data-cat="${esc(c.id)}">
      <span class="cat__icon">${icon(c.icon)}</span>
      <span><strong>${esc(c.name)}</strong><small>Ver vagas</small></span>
    </button>`).join("");
}


function renderStates() {
  $("#stateSelect").insertAdjacentHTML("beforeend", STATES.map(([uf, n]) => `<option value="${uf}">${n}</option>`).join(""));
}

/* 6. INTERAÇÕES ------------------------------------------- */
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

function scrollToJobs() { $("#vagas").scrollIntoView({ behavior: "smooth" }); }

function bindUI() {
  // Menu mobile
const btn = $("#menuBtn"), nav = $("#nav");

if (btn && nav) {
  const setMenu = (open) => {
    nav.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open);
    btn.innerHTML = icon(open ? "close" : "menu");
  };

  btn.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => {
    if (e.target.closest("a")) setMenu(false);
  });
}

  // Busca vagas cadastradas no Supabase
  const searchForm = $("#searchForm");

if (searchForm) {
  searchForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const f = Object.fromEntries(new FormData(e.target));

    await renderJobs(f, { searched: true });

    if ($("#vagas")) {
      scrollToJobs();
    }

    toast("Busca realizada com sucesso!");
  });
}

  // Buscas rápidas
  $$("[data-quick]").forEach((b) => b.addEventListener("click", async () => {
  const keywordInput = $("#searchForm [name=keyword]");

  if (keywordInput) {
    keywordInput.value = b.dataset.quick;
  }

  await renderJobs({ keyword: b.dataset.quick }, { searched: true });

  if ($("#vagas")) {
    scrollToJobs();
  }
}));

  // Delegação: categorias e funcionalidades ainda não implementadas
  document.addEventListener("click", async (e) => {
    const cat = e.target.closest("[data-cat]");
    if (cat) {
      await renderJobs({ category: cat.dataset.cat }, { searched: true });
      scrollToJobs();
      return;
    }
    const soon = e.target.closest("[data-soon]");
    if (soon) {
      e.preventDefault();
      toast(`${soon.dataset.soon}: disponível nas próximas etapas do projeto.`);
    }
  });
}

let io;
function observeReveal() {
  io ??= new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: 0.12 });
  $$(".reveal:not(.in)").forEach((el) => io.observe(el));
}

/* 7. INIT -------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  if ($("#year")) {
    $("#year").textContent = new Date().getFullYear();
  }

  if ($("#stateSelect")) {
    renderStates();
  }

  bindUI();

  await renderJobs();

  if ($("#catsGrid")) {
    await renderCategories();
  }

  observeReveal();
});
