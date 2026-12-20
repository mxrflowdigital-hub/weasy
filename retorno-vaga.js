"use strict";

/* Weasy — memória da vaga que o candidato estava vendo.
   Quando o candidato sai de vaga.html para entrar/criar conta ou completar o
   perfil, guardamos o id da vaga para oferecer um botão de volta a ela.
   Só o id é guardado (nunca dados pessoais) e expira em poucas horas. */

(function () {
  const KEY = "weasy:return-job";
  const TTL_MS = 3 * 60 * 60 * 1000; // 3 horas
  const JOB_PAGE = "vaga.html";
  const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/; // uuid ou id numérico

  function read() {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  }

  function clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* armazenamento indisponível: ignora */
    }
  }

  function isValidId(id) {
    return typeof id === "string" && ID_PATTERN.test(id);
  }

  function save(id) {
    if (!isValidId(id)) return false;

    try {
      localStorage.setItem(KEY, JSON.stringify({ id, savedAt: Date.now() }));
      return true;
    } catch {
      return false;
    }
  }

  /* Retorna { id, savedAt } ou null (também descarta valores inválidos ou vencidos). */
  function get() {
    const value = read();

    if (!value) return null;

    const valid =
      isValidId(value.id) &&
      Number.isFinite(value.savedAt) &&
      Date.now() - value.savedAt <= TTL_MS;

    if (!valid) {
      clear();
      return null;
    }

    return value;
  }

  function jobUrl(id) {
    return `${JOB_PAGE}?id=${encodeURIComponent(id)}`;
  }

  /* Veio de uma página de vaga do próprio site? Então lembra qual era. */
  function captureFromReferrer() {
    try {
      if (!document.referrer) return;

      const ref = new URL(document.referrer);
      const isJobPage = /\/vaga(\.html)?$/.test(ref.pathname);

      if (ref.origin === window.location.origin && isJobPage) {
        save(ref.searchParams.get("id"));
      }
    } catch {
      /* referrer ausente ou inválido: ignora */
    }
  }

  /* Alternativa explícita: entrar.html?vaga=ID ou candidato.html?vaga=ID */
  function captureFromQuery() {
    try {
      save(new URLSearchParams(window.location.search).get("vaga"));
    } catch {
      /* ignora */
    }
  }

  window.WeasyReturn = { save, get, clear, jobUrl };

  captureFromQuery();
  captureFromReferrer();
})();
