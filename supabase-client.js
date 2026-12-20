/* Weasy — conexão Supabase */
"use strict";

(function () {
  const config = window.EMPREGOS_CONFIG;

  if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY) {
    console.error("Weasy: configurações do Supabase não encontradas.");
    return;
  }

  if (!window.supabase?.createClient) {
    console.error("Weasy: biblioteca Supabase não carregada.");
    return;
  }

  window.EMPREGOS_DB = window.supabase.createClient(
  config.SUPABASE_URL,
  config.SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

  console.log("Weasy: conexão Supabase inicializada.");
})();