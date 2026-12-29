
"use strict";

/* WEASY — PUBLICAÇÃO DE VAGAS */

const db = window.EMPREGOS_DB;

const form = document.querySelector("#jobForm");
const message = document.querySelector("#jobMessage");
const reviewMessage = document.querySelector("#jobMessageReview");

const submitButton = document.querySelector("#publishJobButton");
const previewButton = document.querySelector("#previewJobButton");
const backButton = document.querySelector("#backToEditButton");

const stepOne = document.querySelector("#jobStepOne");
const stepTwo = document.querySelector("#jobStepTwo");
const preview = document.querySelector("#jobPreview");

const MAX_PUBLISHED_JOBS = 50;

let currentUser = null;
let companyId = null;
let currentReference = "";

function element(id) {
  return document.getElementById(id);
}

function getValue(id) {
  return element(id)?.value.trim() || "";
}

function showMessage(text, error = false, review = false) {
  const target = review ? reviewMessage : message;
  if (!target) return;

  target.textContent = text;
  target.style.color = error ? "#dc3545" : "#2875ed";
}

function generateReference() {
  const date = new Date();
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("");

  const randomPart = Math.floor(1000 + Math.random() * 9000);

  return `WEA-${datePart}-${randomPart}`;
}

function getFormData() {
  return {
    title: getValue("jobTitle"),
    description: getValue("jobDescription"),
    category_id: getValue("jobCategory"),
    employment_type: getValue("employmentType"),
    work_mode: getValue("workMode"),
    city: getValue("jobCity"),
    state: getValue("jobState").toUpperCase(),
    salary_min: getValue("salaryMin"),
    salary_max: getValue("salaryMax"),

    extra_requirements: {
      reference_number: currentReference,
      hierarchical_level: getValue("hierarchicalLevel"),
      education_level: getValue("educationLevel"),
      experience_level: getValue("experienceLevel"),
      languages: getValue("languages"),
      driver_license: getValue("driverLicense"),
      studies: getValue("studies"),
      additional_requirements: getValue("additionalRequirements"),
      pcd_exclusive: element("pcdExclusive").checked
    }
  };
}

function validateJob(data) {
  if (
    !data.title ||
    !data.description ||
    !data.category_id ||
    !data.employment_type ||
    !data.work_mode ||
    !data.city ||
    !data.state
  ) {
    throw new Error("Preencha todos os campos obrigatórios.");
  }

  if (data.state.length !== 2) {
    throw new Error("Informe a sigla do estado com duas letras.");
  }

  const min = data.salary_min === "" ? null : Number(data.salary_min);
  const max = data.salary_max === "" ? null : Number(data.salary_max);

  if (min !== null && min < 0) {
    throw new Error("O salário mínimo não pode ser negativo.");
  }

  if (max !== null && max < 0) {
    throw new Error("O salário máximo não pode ser negativo.");
  }

  if (min !== null && max !== null && min > max) {
    throw new Error("O salário mínimo não pode ser maior que o máximo.");
  }
}

function formatSalary(value) {
  if (value === "" || value === null || value === undefined) {
    return "Não informado";
  }

  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function addPreviewLine(label, value) {
  if (value === "" || value === null || value === undefined) return;

  const paragraph = document.createElement("p");
  const strong = document.createElement("strong");

  strong.textContent = `${label}: `;

  paragraph.append(
    strong,
    document.createTextNode(String(value))
  );

  preview.appendChild(paragraph);
}

function renderPreview(data) {
  preview.replaceChildren();

  const title = document.createElement("h3");
  title.textContent = data.title;

  const description = document.createElement("p");
  description.textContent = data.description;

  preview.append(title, description);

  addPreviewLine(
    "Localização",
    `${data.city} - ${data.state}`
  );

  addPreviewLine("Tipo de contratação", data.employment_type);
  addPreviewLine("Modelo de trabalho", data.work_mode);

  addPreviewLine(
    "Faixa salarial",
    `${formatSalary(data.salary_min)} até ${formatSalary(data.salary_max)}`
  );

  addPreviewLine(
    "Nível hierárquico",
    data.extra_requirements.hierarchical_level
  );

  addPreviewLine(
    "Escolaridade",
    data.extra_requirements.education_level
  );

  addPreviewLine(
    "Experiência",
    data.extra_requirements.experience_level
  );

  addPreviewLine(
    "Idiomas",
    data.extra_requirements.languages
  );

  addPreviewLine(
    "CNH",
    data.extra_requirements.driver_license
  );

  addPreviewLine(
    "Cursos e conhecimentos",
    data.extra_requirements.studies
  );

  addPreviewLine(
    "Requisitos adicionais",
    data.extra_requirements.additional_requirements
  );

  addPreviewLine(
    "Referência",
    data.extra_requirements.reference_number
  );

  addPreviewLine(
    "Vaga exclusiva PCD",
    data.extra_requirements.pcd_exclusive ? "Sim" : "Não"
  );
}

function showReview() {
  try {
    const data = getFormData();
    validateJob(data);

    renderPreview(data);

    stepOne.hidden = true;
    stepTwo.hidden = false;

    element("stepOneIndicator").classList.remove("active");
    element("stepTwoIndicator").classList.add("active");

    showMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

  } catch (error) {
    showMessage(error.message, true);
  }
}

function backToEdit() {
  stepTwo.hidden = true;
  stepOne.hidden = false;

  element("stepTwoIndicator").classList.remove("active");
  element("stepOneIndicator").classList.add("active");

  showMessage("");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

/* CATEGORIAS */

async function loadCategories() {
  const select = element("jobCategory");

  const { data, error } = await db
    .from("categories")
    .select("*")
    .order("name");

  if (error) throw error;

  select.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Selecione uma área";
  select.appendChild(placeholder);

  (data || []).forEach(category => {
    const option = document.createElement("option");

    option.value = category.id;
    option.textContent = category.name;

    select.appendChild(option);
  });
}

/* AUTENTICAÇÃO E EMPRESA */

async function initializePage() {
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
      throw new Error("Esta área é exclusiva para empresas.");
    }

    const { data: company, error: companyError } = await db
      .from("companies")
      .select("id")
      .eq("owner_id", currentUser.id)
      .maybeSingle();

    if (companyError) throw companyError;

    if (!company) {
      throw new Error("Cadastre os dados da empresa antes de publicar vagas.");
    }

    companyId = company.id;

    currentReference = generateReference();
    element("referenceNumber").value = currentReference;

    await loadCategories();

  } catch (error) {
    console.error(error);
    showMessage(error.message || "Erro ao preparar a publicação.", true);
  }
}

/* PRÓXIMO — REVISÃO */

previewButton.addEventListener("click", showReview);

/* VOLTAR PARA EDIÇÃO */

backButton.addEventListener("click", backToEdit);

/* PUBLICAR */

form.addEventListener("submit", async event => {
  event.preventDefault();

  if (!companyId || !currentUser) {
    showMessage(
      "Não foi possível identificar sua empresa. Entre novamente.",
      true,
      true
    );
    return;
  }

  let data;

  try {
    data = getFormData();
    validateJob(data);
  } catch (error) {
    backToEdit();
    showMessage(error.message, true);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Publicando...";

  try {
    const { count, error: countError } = await db
      .from("jobs")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("status", "published");

    if (countError) throw countError;

    if ((count || 0) >= MAX_PUBLISHED_JOBS) {
      throw new Error(
        "Sua empresa já atingiu o limite de 50 vagas publicadas."
      );
    }

    const jobData = {
      company_id: companyId,
      title: data.title,
      description: data.description,
      category_id: data.category_id,
      employment_type: data.employment_type,
      work_mode: data.work_mode,
      city: data.city,
      state: data.state,
      salary_min:
        data.salary_min === "" ? null : Number(data.salary_min),
      salary_max:
        data.salary_max === "" ? null : Number(data.salary_max),
      extra_requirements: data.extra_requirements,
      status: "published"
    };

    const { data: newJob, error: insertError } = await db
      .from("jobs")
      .insert(jobData)
      .select("id")
      .single();

    if (insertError) throw insertError;

    showMessage("Vaga publicada com sucesso!", false, true);

    submitButton.textContent = "Vaga publicada!";

    const nextLink = document.createElement("a");
    nextLink.href =
      `candidatos-empresa.html?job=${encodeURIComponent(newJob.id)}`;
    nextLink.className = "publish-submit";
    nextLink.style.textDecoration = "none";
    nextLink.textContent = "Próximo: gerenciar candidatos";

    submitButton.insertAdjacentElement("afterend", nextLink);

  } catch (error) {
    console.error(error);
    showMessage(
      error.message || "Não foi possível publicar a vaga.",
      true,
      true
    );

    submitButton.disabled = false;
    submitButton.textContent = "Publicar vaga";
  }
});

/* INICIAR */

initializePage();
