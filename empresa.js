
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

  document.querySelector("#jobsCount").textContent = publishedJobs.length;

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
  } else {
    document.querySelector("#applicationsCount").textContent = count || 0;
  }

  jobs.forEach(job => {
    const card = document.createElement("article");
    card.className = "company-job-item";

    const title = document.createElement("h3");
    title.textContent = job.title;

    const location = document.createElement("p");
    location.textContent = `${job.city} - ${job.state}`;

    const status = document.createElement("span");
    const statusLabels = {
      published: "Publicada",
      draft: "Rascunho",
      closed: "Encerrada"
    };

    status.textContent = statusLabels[job.status] || job.status;
    status.className = "company-job-status";

    card.append(title, location, status);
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
