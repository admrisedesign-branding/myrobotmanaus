// Desativado em 28/12/2026 por segurança: usava senha fixa visível no código público.
// Se precisar voltar, proteger com variável de ambiente (nunca senha no código).
export default function handler(req, res) {
  res.status(410).json({ error: "Ferramenta desativada." });
}
