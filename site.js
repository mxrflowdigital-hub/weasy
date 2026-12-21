"use strict";

/* WEASY — páginas públicas: cabeçalho, rodapé, planos e animações.
   Uma única fonte para menu, rodapé e preços: editar aqui atualiza todas as páginas.
   Todo o HTML gerado aqui é estático e confiável (nenhum dado de usuário entra nele). */

(function () {
  /* ---------- Conteúdo ---------- */

  const NAV = [
  { href: "index.html", label: "Início" },
  { href: "para-empresas.html", label: "Para empresas" },
    { href: "para-candidatos.html", label: "Para candidatos" },
    { href: "vagas.html", label: "Vagas", also: ["vaga.html"] },
    { href: "planos.html", label: "Planos" },
  ];

  /* Planos exibidos na demonstração. Somente vitrine: não há cobrança nem pagamento. */
   const PLANS = [
    {
      id: "smart",
      name: "Smart",
      cycle: "Cobrança mensal avulsa ou recorrente, sem fidelidade",
      price: "R$ 329/mês",
      note: "Cancele quando quiser",
    },
    {
      id: "plus",
      name: "Plus",
      cycle: "Fidelidade de 12 meses, com cobrança mensal recorrente",
      price: "R$ 279/mês",
      note: "Total de R$ 3.348 em 12 meses. Multa de 20% sobre o saldo restante em caso de cancelamento antecipado.",
    },
    {
      id: "weasy-prime",
      name: "Weasy Prime",
      cycle: "Pagamento total em 12 parcelas de R$ 259",
      price: "R$ 259/mês",
      note: "Total de R$ 3.108 em 12 meses",
      badge: "Mais vantajoso",
    },
  ];

  const PLAN_FEATURES = [
    "Até 50 vagas ativas",
    "Até 4 usuários por empresa",
    "Banco de currículos",
    "Pipeline de candidatos",
    "Busca e compartilhamento de vagas",
  ];

  /* Logo local. Se o arquivo não existir, o símbolo + nome WEASY continuam aparecendo (nunca uma imagem quebrada). */
  const LOGO_SRC = "/logo-weasy.jpeg";

  /* Para onde levam os botões de cadastro de empresa neste momento (pré-lançamento). */
  const COMPANY_SIGNUP_URL = "empresa.html";

  /* ---------- Ícones (sprite) ---------- */

  const SPRITE = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <defs>
    <symbol id="i-briefcase" viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></symbol>
    <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
    <symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
    <symbol id="i-check" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10"/></symbol>
    <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></symbol>
    <symbol id="i-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2A5.5 5.5 0 0 1 21.5 20"/></symbol>
    <symbol id="i-file" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></symbol>
    <symbol id="i-kanban" viewBox="0 0 24 24"><rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="10" rx="1.5"/><rect x="16" y="4" width="5" height="13" rx="1.5"/></symbol>
    <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
    <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></symbol>
    <symbol id="i-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
    <symbol id="i-share" viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></symbol>
    <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></symbol>
    <symbol id="i-building" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4"/></symbol>
  </defs>
</svg>`;

  const icon = (name) =>
    `<svg class="i" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

  /* ---------- Cabeçalho e rodapé ---------- */

  function currentPage() {
    const file = window.location.pathname.split("/").pop();
    return file || "index.html";
  }

  function isCurrent(item) {
    const page = currentPage();
    return page === item.href || (item.also || []).includes(page);
  }

  function headerHtml() {
  const links = NAV.map(
    (item) => `<a href="${item.href}"${isCurrent(item) ? ' aria-current="page"' : ""}>${item.label}</a>`
  ).join("");

  return `
  <div class="container site-header__inner">
    <a href="index.html" class="site-brand" aria-label="WEASY — página inicial" data-brand-slot="header"></a>

    <button class="site-menu-btn" id="siteMenuBtn" type="button"
            aria-label="Abrir menu" aria-expanded="false" aria-controls="siteNav">${icon("menu")}</button>

    <nav class="site-nav" id="siteNav" aria-label="Navegação principal">
      <div class="site-nav__links">${links}</div>
      <div class="site-nav__actions" id="siteAccountArea">
        <a class="btn btn--ghost" href="entrar.html">Entrar</a>
        <a class="btn btn--primary" href="entrar.html">Cadastrar currículo</a>
      </div>
    </nav>
  </div>`;
}

  function footerHtml() {
    const year = new Date().getFullYear();

    return `
  <div class="container site-footer__grid">
    <div class="site-footer__about">
      <p class="site-footer__tagline">Vagas e talentos, do jeito fácil.</p>
    </div>

    <nav aria-label="Rodapé: plataforma">
      <p class="site-footer__title">WEASY</p>
      <a href="para-empresas.html">Para empresas</a>
      <a href="para-candidatos.html">Para candidatos</a>
      <a href="planos.html">Planos</a>
    </nav>

    <nav aria-label="Rodapé: vagas">
      <p class="site-footer__title">Vagas</p>
      <a href="vagas.html">Buscar vagas</a>
      <a href="entrar.html">Cadastrar currículo</a>
    </nav>
  </div>

  <div class="container site-footer__bottom">
    <span>© ${year} WEASY. Todos os direitos reservados.</span>
    <span>Cadastro de candidatos sempre gratuito.</span>
    <span>Um produto <b>MXR Flow</b></span>
  </div>`;
  }

  function lockupHtml() {
    return `<span class="site-brand__mark" aria-hidden="true">${icon("briefcase")}</span><span class="site-brand__name">WEASY</span>`;
  }

  /* Mostra símbolo + nome e só troca pela imagem quando ela realmente carregar. */
  function mountBrands() {
    const slots = document.querySelectorAll("[data-brand-slot]");

    if (!slots.length) return;

    slots.forEach((slot) => {
      slot.innerHTML = lockupHtml();
    });

    const probe = new Image();

    probe.onload = () => {
      slots.forEach((slot) => {
        const logo = document.createElement("img");

        logo.className = "brand-logo";
        logo.src = LOGO_SRC;
       logo.alt = "WEASY";
logo.decoding = "async";

if (slot.dataset.brandSlot === "hero") {
  const pronunciation = document.createElement("span");
  pronunciation.className = "hero-brand__pronunciation";
  pronunciation.textContent = "(uízi)";
  slot.replaceChildren(logo, pronunciation);
} else {
  slot.replaceChildren(logo);
}
      });
    };

    probe.onerror = () => {
      /* sem logo local: mantém o símbolo + nome */
    };

    probe.src = LOGO_SRC;
  }

  function mountLayout() {
    document.body.insertAdjacentHTML("afterbegin", SPRITE);

    const header = document.getElementById("siteHeader");
    const footer = document.getElementById("siteFooter");

    if (header) header.innerHTML = headerHtml();
    if (footer) footer.innerHTML = footerHtml();

    mountBrands();
  }

 function bindMenu() {
  const button = document.getElementById("siteMenuBtn");
  const nav = document.getElementById("siteNav");

  if (!button || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    button.innerHTML = icon(open ? "close" : "menu");
  };

  button.addEventListener("click", () => setOpen(!nav.classList.contains("open")));

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });

  window.matchMedia("(min-width: 901px)").addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });

 } 

async function bindCandidateAvatar() {
  // O avatar será exclusivo da página inicial.
  if (currentPage() !== "index.html") return;

  const db = window.EMPREGOS_DB;
  const accountArea = document.getElementById("siteAccountArea");

  if (!db || !accountArea) return;

  try {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError) throw sessionError;

    const user = sessionData.session?.user;
    if (!user) return;

    // Preserva o acesso dos administradores.
    const { data: admin, error: adminError } = await db
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) throw adminError;
    if (admin) return;

    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!profile || profile.role !== "candidate") return;

    const name = profile.full_name || user.email || "Candidato";

    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");

    const avatar = document.createElement("button");
    avatar.type = "button";
    avatar.className = "account-avatar";
    avatar.textContent = initials || "C";
    avatar.setAttribute("aria-label", "Abrir menu da conta");
    avatar.setAttribute("aria-expanded", "false");

    const menu = document.createElement("div");
    menu.className = "account-menu";
    menu.hidden = true;

    const panelLink = document.createElement("a");
    panelLink.href = "candidato.html";
    panelLink.textContent = "Meu painel";
    panelLink.className = "account-menu__link";

    const logout = document.createElement("button");
    logout.type = "button";
    logout.textContent = "Sair";
    logout.className = "account-menu__logout";

    menu.append(panelLink, logout);
    accountArea.replaceChildren(avatar, menu);

    avatar.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      avatar.setAttribute("aria-expanded", String(!menu.hidden));
    });

    document.addEventListener("click", (event) => {
      if (!accountArea.contains(event.target)) {
        menu.hidden = true;
        avatar.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        menu.hidden = true;
        avatar.setAttribute("aria-expanded", "false");
      }
    });

    logout.addEventListener("click", async () => {
      logout.disabled = true;
      logout.textContent = "Saindo...";

      const { error } = await db.auth.signOut();

      if (error) {
        console.error("[WEASY] Erro ao sair:", error);
        logout.disabled = false;
        logout.textContent = "Sair";
        return;
      }

      window.location.reload();
    });

  } catch (error) {
    console.warn("[WEASY] Não foi possível carregar o avatar:", error);
  }
}

  /* ---------- Planos (somente vitrine) ---------- */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildPlan(plan, ctaLabel) {
    const card = el("article", `plan${plan.badge ? " plan--featured" : ""}`);

    const list = el("ul", "plan__features");

    PLAN_FEATURES.forEach((feature) => {
      const item = el("li");
      item.insertAdjacentHTML("beforeend", icon("check"));
      item.append(document.createTextNode(feature));
      list.append(item);
    });

    const cta = el("a", `btn btn--lg ${plan.badge ? "btn--primary" : "btn--outline"}`, ctaLabel);
    cta.href = COMPANY_SIGNUP_URL;

    card.append(
      el("h3", "plan__name", plan.name),
      ...(plan.badge ? [el("span", "plan__badge", plan.badge)] : []),
      el("p", "plan__cycle", plan.cycle),
      el("p", "plan__price price", plan.price),
      el("p", "plan__note", plan.note),
      list,
      cta
    );

    return card;
  }

  function renderPlans() {
    document.querySelectorAll("[data-plans]").forEach((container) => {
      const label = container.dataset.plansCta || "Começar agora";
      container.replaceChildren(...PLANS.map((plan) => buildPlan(plan, label)));
    });
  }

  /* ---------- Detalhes ---------- */

  function revealOnScroll() {
    const items = document.querySelectorAll(".site-reveal");

    if (!("IntersectionObserver" in window)) {
      items.forEach((item) => item.classList.add("in"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    items.forEach((item) => observer.observe(item));
  }

  /* Imagem externa que não carrega: some e deixa o fundo de reserva aparecer. */
  function handleBrokenImages() {
    document.querySelectorAll("img[data-fallback]").forEach((image) => {
      const hide = () => image.classList.add("is-broken");

      image.addEventListener("error", hide);
      if (image.complete && image.naturalWidth === 0) hide();
    });
  }

  /* Número REAL de vagas publicadas (nada de valores fixos). Se falhar ou for zero, o item não aparece. */
  async function loadLiveJobs() {
    const target = document.querySelector("[data-live-jobs]");

    if (!target || !window.EMPREGOS_DB) return;

    try {
      const { count, error } = await window.EMPREGOS_DB
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("status", "published");

      if (error || !count) return;

      target.querySelector("[data-live-count]").textContent = new Intl.NumberFormat("pt-BR").format(count);
      target.hidden = false;
    } catch (error) {
      console.warn("[WEASY] Não foi possível contar as vagas ativas:", error);
    }
  }

  /* ---------- Início ---------- */

  mountLayout();
  bindMenu();
  bindCandidateAvatar();
  renderPlans();
  revealOnScroll();
  handleBrokenImages();
  loadLiveJobs();

})();
