/** Endereço da API. Sem ele, o site funciona só com o progresso no navegador. */
export const API = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export class ErroApi extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status; // 0 quando o servidor nem respondeu
  }
}

export async function chamar(metodo, caminho, { token, corpo } = {}) {
  const texto = corpo && JSON.stringify(corpo);
  let resposta;
  try {
    resposta = await fetch(API + caminho, {
      method: metodo,
      headers: {
        ...(texto && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: texto,
      signal: AbortSignal.timeout(20000),
      // Deixa o envio terminar mesmo se a aba fechar (o navegador limita a 64 KB).
      keepalive: (texto?.length ?? 0) < 15000,
    });
  } catch {
    throw new ErroApi("Não consegui falar com o servidor. Verifique a internet.", 0);
  }
  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => null);
  if (resposta.ok && dados) return dados;
  const detalhe = typeof dados?.detail === "string" ? dados.detail : null;
  const padrao =
    resposta.status === 422
      ? "Confira os dados preenchidos."
      : "O servidor teve um problema. Tente de novo.";
  throw new ErroApi(detalhe ?? padrao, resposta.status);
}
