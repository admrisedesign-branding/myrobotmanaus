// Recebe as telas de feedback (matriculados e evento) e grava no Capta.
//
// Substitui o api/kommo-feedback.js, que gravava direto no Kommo e em lugar
// nenhum mais — saindo do Kommo, essas respostas iriam para o nada. Agora
// viram linha de pesquisa no Capta, com NPS, comentário e o resto do
// formulário.
//
// O token fica aqui, no servidor: a página nunca o vê.
//
// Variáveis: CAPTA_URL (opcional) · CAPTA_SLUG · CAPTA_TOKEN

function extras(e) {
  if (!e || typeof e !== "object") return {};
  const txt = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);
  return {
    gosta: Array.isArray(e.gosta) ? e.gosta.slice(0, 10).map(x => String(x).slice(0, 60)) : undefined,
    mudou: txt(e.mudou, 1000),
    melhorar: txt(e.melhorar, 1000),
    ano: txt(e.ano, 20),
    nascimento: txt(e.nascimento, 10),
    novidades: e.novidades === true ? true : undefined,
    contato_equipe: txt(e.contato_equipe, 200),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const base  = process.env.CAPTA_URL  || "https://capta.riseagencia.com";
  const slug  = process.env.CAPTA_SLUG || "my-robot-manaus";
  const token = process.env.CAPTA_TOKEN;
  if (!token) {
    console.warn("CAPTA_TOKEN ausente: feedback não foi gravado");
    // não derruba a tela: quem respondeu segue para o agradecimento
    return res.status(200).json({ ok: false, motivo: "sem token" });
  }

  try {
    const b = req.body || {};
    // progresso: até que passo a família chegou (o Capta guarda só o maior)
    if (b.progresso) {
      if (!/^[0-9a-f-]{36}$/i.test(String(b.capta_lead_id || ""))) return res.status(200).json({ ok: false });
      await fetch(`${base}/api/capta-feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, token, progresso: true, lead_id: String(b.capta_lead_id), crianca: String(b.crianca || "").slice(0, 60), passo: b.passo, passos: b.passos }),
      }).catch(() => {});
      return res.status(200).json({ ok: true });
    }
    // consulta: "essa família já respondeu?" — o link volta direto para a tela final em qualquer aparelho
    if (b.consulta) {
      if (!/^[0-9a-f-]{36}$/i.test(String(b.capta_lead_id || ""))) return res.status(200).json({ respondeu: false });
      const rc = await fetch(`${base}/api/capta-feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, token, pesquisa: "Matriculados", consulta: true, lead_id: String(b.capta_lead_id), crianca: String(b.crianca || "").slice(0, 60) }),
      });
      const dc = rc.ok ? await rc.json().catch(() => ({})) : {};
      return res.status(200).json({ respondeu: !!dc.respondeu });
    }
    const nps = (b.nps === 0 || b.nps) ? Number(b.nps) : null;
    // "evento: Feira X" → pesquisa própria do evento; sem isso, é a dos matriculados
    const pesquisa = b.origem_feedback
      ? String(b.origem_feedback).slice(0, 80)
      : "Matriculados";

    const corpo = {
      slug, token,
      pesquisa,
      telefone: String(b.telefone || "").replace(/\D/g, ""),
      // id do lead no Capta (link personalizado da Retrospectiva); sem ele o Capta tenta pelo telefone
      lead_id: /^[0-9a-f-]{36}$/i.test(String(b.capta_lead_id || "")) ? String(b.capta_lead_id) : undefined,
      nota: nps,
      comentario: String(b.comentario || "").trim(),
      canal: "site",
      respostas: {
        responsavel: String(b.responsavel || "").trim() || undefined,
        aluno: String(b.aluno || "").trim() || undefined,
        email: String(b.email || "").trim() || undefined,
        bairro: String(b.bairro || "").trim() || undefined,
        permite_uso: !!b.permite_uso,
        // campos extras da Retrospectiva, só os que a gente conhece
        ...extras(b.extra),
        // id do lead no Kommo, só como referência do histórico; o Capta acha
        // o lead pelo telefone
        kommo_lead_id: String(b.lead_id || "").replace(/\D/g, "") || undefined,
      },
    };

    const r = await fetch(`${base}/api/capta-feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    if (!r.ok) {
      console.error("Capta feedback:", r.status, await r.text().catch(() => ""));
      return res.status(200).json({ ok: false });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Falha ao gravar feedback:", err);
    // a tela de agradecimento não pode depender disso
    return res.status(200).json({ ok: false });
  }
}
