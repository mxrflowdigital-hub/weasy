
"use strict";

const db = window.EMPREGOS_DB;

const form = document.querySelector("#candidateForm");
const message = document.querySelector("#candidateMessage");
const logoutButton = document.querySelector("#logoutButton");

let currentUser = null;
let resumeId = null;

const saveActions = document.querySelector("#saveActions");
const saveReturnLink = document.querySelector("#saveReturnLink");
const returnJobSection = document.querySelector("#returnJob");

/* kind: "info" | "success" | "error" (por padrão, "error" quando error = true) */
function showMessage(text, error = false, kind = error ? "error" : "info") {
  message.textContent = text;
  message.className = `candidate-message candidate-message--${kind}`;

  if (kind !== "success") saveActions.hidden = true;
}

/* Mensagem de sucesso + próximos passos (voltar à vaga / ver vagas). Não redireciona. */
function showSaveSuccess(sentPdf) {
  showMessage(
    sentPdf
      ? "Perfil salvo com sucesso! Seu currículo em PDF também foi enviado."
      : "Perfil salvo com sucesso!",
    false,
    "success"
  );

  if (sentPdf) {
    document.querySelector("#resumeFileStatus").textContent = "Currículo em PDF enviado com sucesso.";
    document.querySelector("#resumeFile").value = "";
  }

  const pending = window.WeasyReturn?.get();

  saveReturnLink.hidden = !pending;
  if (pending) saveReturnLink.href = window.WeasyReturn.jobUrl(pending.id);

  saveActions.hidden = false;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  message.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
}

/* Vaga que o candidato estava vendo antes de entrar / completar o perfil. */
async function showReturnBanner() {
  const pending = window.WeasyReturn?.get();

  if (!returnJobSection || !pending) return;

  try {
    const { data: job, error } = await db
      .from("jobs")
      .select("title")
      .eq("id", pending.id)
      .eq("status", "published")
      .maybeSingle();

    if (error) throw error;

    if (!job) {
      /* A vaga foi encerrada ou removida: não faz sentido voltar a ela. */
      window.WeasyReturn.clear();
      return;
    }

    document.querySelector("#returnJobTitle").textContent = job.title;

  } catch (error) {
    /* Sem rede/permissão: mantém o aviso genérico e o botão de voltar. */
    console.warn("Não foi possível confirmar a vaga pendente:", error);
  }

  document.querySelector("#returnJobLink").href = window.WeasyReturn.jobUrl(pending.id);
  returnJobSection.hidden = false;
}

function forgetReturnJob() {
  window.WeasyReturn?.clear();
  returnJobSection.hidden = true;
  saveReturnLink.hidden = true;
}

document.querySelector("#returnJobDismiss")?.addEventListener("click", forgetReturnJob);
document.querySelector("#returnJobLink")?.addEventListener("click", () => window.WeasyReturn?.clear());
saveReturnLink?.addEventListener("click", () => window.WeasyReturn?.clear());

async function initializeCandidatePage() {
  if (!db) {
    showMessage("Não foi possível conectar ao servidor.", true);
    return;
  }

  try {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const session = sessionData.session;

    if (!session) {
      window.location.href = "entrar.html";
      return;
    }

    currentUser = session.user;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("full_name, phone, city, state, role")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile || profile.role !== "candidate") {
      showMessage("Esta área é exclusiva para candidatos.", true);
      return;
    }

    document.querySelector("#fullName").value =
      profile.full_name || "";

    document.querySelector("#phone").value =
      profile.phone || "";

    document.querySelector("#city").value =
      profile.city || "";
      document.querySelector("#state").value =
  profile.state || "";

    const { data: resume, error: resumeError } = await db
      .from("resumes")
      .select("id, professional_title, summary, experience, education, skills, linkedin, last_job, resume_file_path")
      .eq("candidate_id", currentUser.id)
      .maybeSingle();

    if (resumeError) throw resumeError;

    if (resume) {
      resumeId = resume.id;
      const fileStatus = document.querySelector("#resumeFileStatus");

if (resume.resume_file_path) {
  const { data: signedUrlData, error: signedUrlError } = await db.storage
    .from("candidate-resumes")
    .createSignedUrl(resume.resume_file_path, 600);

  if (signedUrlError) throw signedUrlError;

  fileStatus.innerHTML = `
    <p>Seu currículo PDF já está cadastrado.</p>
    <a href="${signedUrlData.signedUrl}" target="_blank" rel="noopener noreferrer">
      Visualizar ou baixar currículo
    </a>
  `;
} else {
  fileStatus.textContent = "Nenhum currículo PDF enviado ainda.";
}

      document.querySelector("#professionalTitle").value =
        resume.professional_title || "";
        document.querySelector("#linkedin").value =
  resume.linkedin || "";

document.querySelector("#lastJob").value =
  resume.last_job || "";

      document.querySelector("#summary").value =
        resume.summary || "";

      document.querySelector("#experience").value =
        resume.experience || "";

      document.querySelector("#education").value =
        resume.education || "";

      document.querySelector("#skills").value =
        Array.isArray(resume.skills)
          ? resume.skills.join(", ")
          : "";
    }

    await showReturnBanner();

  } catch (error) {
    console.error(error);
    showMessage("Erro ao carregar seu perfil: " + error.message, true);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    showMessage("Você precisa entrar na sua conta.", true);
    return;
  }

  const submitButton = form.querySelector("button[type='submit']");

  submitButton.disabled = true;
  submitButton.textContent = "Salvando...";

  try {
    const fullName = document.querySelector("#fullName").value.trim();
    const phone = document.querySelector("#phone").value.trim();
    const city = document.querySelector("#city").value.trim();
    const resumeFile = document.querySelector("#resumeFile").files[0];

if (resumeFile) {
  if (resumeFile.type !== "application/pdf") {
    showMessage("Envie apenas arquivos PDF.", true);
    return;
  }

  if (resumeFile.size > 5 * 1024 * 1024) {
    showMessage("O currículo deve ter no máximo 5 MB.", true);
    return;
  }
}
    const state = document.querySelector("#state").value.trim().toUpperCase();

    const { error: profileError } = await db
      .from("profiles")
      .update({
  full_name: fullName,
  phone,
  city,
  state
})
      .eq("id", currentUser.id);

    if (profileError) throw profileError;

    const skills = document.querySelector("#skills").value
      .split(",")
      .map(skill => skill.trim())
      .filter(Boolean);

    const resumeData = {
  candidate_id: currentUser.id,
  professional_title: document.querySelector("#professionalTitle").value.trim(),
  summary: document.querySelector("#summary").value.trim(),
  experience: document.querySelector("#experience").value.trim(),
  education: document.querySelector("#education").value.trim(),
  skills,
  linkedin: document.querySelector("#linkedin").value.trim(),
  last_job: document.querySelector("#lastJob").value.trim()
};

    let resumeResult;

    if (resumeId) {
      resumeResult = await db
        .from("resumes")
        .update(resumeData)
        .eq("id", resumeId);
    } else {
      resumeResult = await db
        .from("resumes")
        .insert(resumeData)
        .select("id")
        .single();

      if (resumeResult.data) {
        resumeId = resumeResult.data.id;
      }
    }

    if (resumeResult.error) throw resumeResult.error;
    if (resumeFile) {
  const { data: currentResume, error: currentError } = await db
    .from("resumes")
    .select("resume_file_path")
    .eq("id", resumeId)
    .single();

  if (currentError) throw currentError;

  const oldFilePath = currentResume.resume_file_path;
  const filePath = `${currentUser.id}/${crypto.randomUUID()}.pdf`;

  const { error: uploadError } = await db.storage
    .from("candidate-resumes")
    .upload(filePath, resumeFile, {
      contentType: "application/pdf",
      upsert: false
    });

  if (uploadError) throw uploadError;

  const { error: pathError } = await db
    .from("resumes")
    .update({ resume_file_path: filePath })
    .eq("id", resumeId);

  if (pathError) {
    await db.storage.from("candidate-resumes").remove([filePath]);
    throw pathError;
  }

  if (oldFilePath) {
    const { error: deleteError } = await db.storage
      .from("candidate-resumes")
      .remove([oldFilePath]);

    if (deleteError) {
      console.error("Não foi possível remover o PDF anterior:", deleteError);
    }
  }
}

    showSaveSuccess(Boolean(resumeFile));

  } catch (error) {
    console.error(error);
    showMessage("Não foi possível salvar: " + error.message, true);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Salvar meu perfil";
  }
});

logoutButton.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    showMessage("Não foi possível sair da conta.", true);
    return;
  }

  window.WeasyReturn?.clear();
  window.location.href = "entrar.html";
});

initializeCandidatePage();
