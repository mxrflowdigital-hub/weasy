
"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("companyInterestForm");
  const message = document.getElementById("companyInterestMessage");

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = form.querySelector('button[type="submit"]');

    const responsibleName = document
      .getElementById("responsibleName").value.trim();

    const companyName = document
      .getElementById("interestCompany").value.trim();

    const email = document
      .getElementById("interestEmail").value.trim().toLowerCase();

    const whatsapp = document
      .getElementById("interestWhatsapp").value.trim();
      console.log("Tamanho dos campos:", {
  responsavel: responsibleName.length,
  empresa: companyName.length,
  email: email.length,
  whatsapp: whatsapp.length
});

    if (!window.EMPREGOS_DB) {
      message.textContent = "Não foi possível conectar ao sistema. Tente novamente.";
      return;
    }

    button.disabled = true;
    button.textContent = "Enviando...";
    message.textContent = "";

       try {
      const { error } = await window.EMPREGOS_DB
        .from("company_interest")
        .insert({
          responsible_name: responsibleName,
          company_name: companyName,
          email: email,
          whatsapp: whatsapp
        });

      if (error) throw error;

      message.textContent =
        "Interesse cadastrado com sucesso! Em breve teremos novidades.";

      form.reset();
    } catch (error) {
      console.error("Erro ao cadastrar interesse:", error);

      message.textContent =
        "Não foi possível enviar seus dados. Tente novamente.";
    } finally {
      button.disabled = false;
      button.textContent = "Quero acesso antecipado";
    }
  });
});
