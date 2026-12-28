
"use strict";

const db = window.EMPREGOS_DB;

const form = document.querySelector("#jobForm");
const message = document.querySelector("#jobMessage");
const submitButton = form.querySelector(".publish-submit");
const categorySelect = document.querySelector("#jobCategory");

const MAX_PUBLISHED_JOBS = 50;

let currentUser = null;
let companyId = null;

function showMessage(text, error = false) {
  message.textContent = text;
  message.style.color = error ? "#ff8585" : "#8db8ff";
}

async function initializePage() {
  try {
    if (!db) throw new Error("Conexão com o banco não encontrada.");

    await loadCategories();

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
      window.location.href = "candidato.html";
      return;
    }

    const { data: company, error: companyError } = await db
      .from("companies")
      .select("id")
      .eq("owner_id", currentUser.id)
      .maybeSingle();

    if (companyError) throw companyError;

    if (!company) {
      showMessage(
        "Cadastre os dados da sua empresa antes de publicar uma vaga.",
        true
      );
      submitButton.disabled = true;
      return;
    }

    companyId = company.id;

  } catch (error) {
    console.error("ERRO NA PÁGINA DE PUBLICAÇÃO:", error);
    showMessage(error.message || "Erro ao carregar a página.", true);
  }
}

async function loadCategories() {
  categorySelect.innerHTML =
    '<option value="">Carregando categorias...</option>';

  const { data, error } = await db
    .from("categories")
    .select("id, name")
    .order("name");

  if (error) throw error;

  if (!data || data.length === 0) {
    categorySelect.innerHTML =
      '<option value="">Nenhuma categoria encontrada</option>';
    return;
  }

  categorySelect.innerHTML =
    '<option value="">Selecione uma categoria</option>';

  data.forEach(category => {
    categorySelect.add(new Option(category.name, category.id));
  });
}

async function getPublishedJobsCount() {
  const { count, error } = await db
    .from("jobs")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("status", "published");

  if (error) throw error;

  return count || 0;
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  if (!currentUser || !companyId) {
    showMessage("Não foi possível identificar sua empresa.", true);
    return;
  }

  const salaryMinValue =
    document.querySelector("#jobSalaryMin").value;

  const salaryMaxValue =
    document.querySelector("#jobSalaryMax").value;

  const salaryMin = salaryMinValue
    ? Number(salaryMinValue)
    : null;

  const salaryMax = salaryMaxValue
    ? Number(salaryMaxValue)
    : null;

  if (
    salaryMin !== null &&
    salaryMax !== null &&
    salaryMin > salaryMax
  ) {
    showMessage(
      "O salário mínimo não pode ser maior que o máximo.",
      true
    );
    return;
  }

  const jobData = {
    company_id: companyId,
    title: document.querySelector("#jobTitle").value.trim(),
    description: document.querySelector("#jobDescription").value.trim(),
    category_id: categorySelect.value || null,
    employment_type: document.querySelector("#jobType").value,
    work_mode: document.querySelector("#jobMode").value,
    city: document.querySelector("#jobCity").value.trim(),
    state: document.querySelector("#jobState").value.trim().toUpperCase(),
    salary_min: salaryMin,
    salary_max: salaryMax,
    status: "published"
  };

  submitButton.disabled = true;
  submitButton.textContent = "Verificando limite...";

  try {
    const publishedCount = await getPublishedJobsCount();

    if (publishedCount >= MAX_PUBLISHED_JOBS) {
      showMessage(
        "Sua empresa já atingiu o limite de 50 vagas publicadas. Encerre uma vaga antes de publicar outra.",
        true
      );
      return;
    }

    submitButton.textContent = "Publicando...";

    const { error } = await db
      .from("jobs")
      .insert(jobData);

    if (error) {
      if (
        error.message &&
        error.message.includes("Limite de 50 vagas")
      ) {
        showMessage(
          "Sua empresa já atingiu o limite de 50 vagas publicadas. Encerre uma vaga antes de publicar outra.",
          true
        );
        return;
      }

      throw error;
    }

    showMessage("Vaga publicada com sucesso!");

    form.reset();
    await loadCategories();

  } catch (error) {
    console.error("ERRO AO PUBLICAR:", error);
    showMessage(
      error.message || "Não foi possível publicar a vaga.",
      true
    );

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Publicar vaga";
  }
});

initializePage();
