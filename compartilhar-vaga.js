"use strict";

/* WEASY — compartilhar a vaga (WhatsApp, LinkedIn, Facebook e copiar link).
   Arquivo separado de propósito: não altera o vaga.js nem a candidatura.
   Só usa links de compartilhamento comuns: nenhum SDK, rastreador ou dado enviado a terceiros
   até que a pessoa clique em um dos botões. */

(function () {
  const details = document.getElementById("jobDetails");
  const mount = document.getElementById("shareMount");

  if (!details || !mount) return;

  let built = false;

  function cleanUrl() {
    return window.location.href.split("#")[0];
  }

  function externalLink(label, href) {
    const link = document.createElement("a");

    link.className = "btn btn--outline";
    link.textContent = label;
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    return link;
  }

  async function copyLink(url, status) {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "Link copiado!";
    } catch {
      /* Alternativa para navegadores sem permissão de área de transferência */
      const field = document.createElement("textarea");

      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();

      const copied = document.execCommand("copy");
      field.remove();

      status.textContent = copied ? "Link copiado!" : "Não foi possível copiar. Copie o endereço da barra do navegador.";
    }
  }

  function build(title) {
    const url = cleanUrl();
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    const actions = document.createElement("div");
    const status = document.createElement("p");

    section.className = "share-bar";
    section.setAttribute("aria-label", "Compartilhar esta vaga");
    heading.textContent = "Compartilhe esta vaga";
    actions.className = "share-bar__actions";
    status.className = "share-bar__status";
    status.setAttribute("role", "status");

    if (typeof navigator.share === "function") {
      const nativeButton = document.createElement("button");

      nativeButton.type = "button";
      nativeButton.className = "btn btn--primary";
      nativeButton.textContent = "Compartilhar";
      nativeButton.addEventListener("click", async () => {
        try {
          await navigator.share({ title, text: title, url });
        } catch {
          /* pessoa cancelou o compartilhamento: nada a fazer */
        }
      });

      actions.append(nativeButton);
    }

    actions.append(
      externalLink("WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${title} — ${url}`)}`),
      externalLink("LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`),
      externalLink("Facebook", `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)
    );

    const copyButton = document.createElement("button");

    copyButton.type = "button";
    copyButton.className = "btn btn--outline";
    copyButton.textContent = "Copiar link";
    copyButton.addEventListener("click", () => copyLink(url, status));

    actions.append(copyButton);
    section.append(heading, actions, status);
    mount.replaceChildren(section);
  }

  /* Só mostra o bloco depois que a vaga for carregada (se a vaga não existir, não aparece). */
  function check() {
    if (built) return;

    const heading = details.querySelector("h1");

    if (!heading || !heading.textContent.trim()) return;

    built = true;
    observer.disconnect();
    build(heading.textContent.trim());
  }

  const observer = new MutationObserver(check);

  observer.observe(details, { childList: true, subtree: true, characterData: true });
  check();
})();
