import { chamar } from "./api.js";
import { gravarLocal, lerLocal } from "./armazenamento.js";
import { TODOS } from "./exercicios.js";

const CHAVE = "treino-python"; // progresso de quem pratica sem conta
const VAZIO = { atual: TODOS[0].id, codigo: {}, feitos: {}, dicas: {} };
const ESPERA = 1000; // junta as teclas digitadas em um envio só
const NOVA_TENTATIVA = 5000;
const POR_VEZ = 4;

// Nome de cada campo do site na API.
const CAMPOS = { codigo: "codigo", feitos: "resolvido", dicas: "dicas_vistas" };

const chaveDaConta = (usuario) => `${CHAVE}:${usuario.id}`;
const lerPendentes = (chave) => ({ atual: null, exercicios: {}, ...lerLocal(chave) });
const temPendentes = (p) => Boolean(p.atual) || Object.keys(p.exercicios).length > 0;

function completar(dados) {
  const salvo = { ...VAZIO, ...dados };
  return TODOS.some((ex) => ex.id === salvo.atual) ? salvo : { ...salvo, atual: VAZIO.atual };
}

/** O que veio da API com as mudanças que ainda não foram enviadas por cima. */
function juntar(dados, pendentes) {
  const salvo = { ...dados, atual: pendentes.atual ?? dados.atual };
  for (const [campo, nome] of Object.entries(CAMPOS)) {
    salvo[campo] = { ...dados[campo] };
    for (const [id, mudanca] of Object.entries(pendentes.exercicios)) {
      if (nome in mudanca) salvo[campo][id] = mudanca[nome];
    }
  }
  return completar(salvo);
}

/** Quantos exercícios foram mexidos neste navegador sem conta. */
export function progressoSemConta() {
  const { codigo, feitos, dicas } = completar(lerLocal(CHAVE));
  return new Set([codigo, feitos, dicas].flatMap((campo) => Object.keys(campo))).size;
}

/** Passa o progresso sem conta para a conta, sem apagar nada que ela já tenha. */
export async function levarParaConta({ token, usuario }) {
  const local = lerLocal(CHAVE);
  if (!local) return;
  const conta = await chamar("GET", "/progresso", { token });
  const pendentes = lerPendentes(chaveDaConta(usuario));
  const { codigo, feitos, dicas } = completar(local);
  const mudar = (id, mudanca) => {
    pendentes.exercicios[id] = { ...mudanca, ...pendentes.exercicios[id] };
  };
  for (const id in feitos) {
    if (!conta.feitos[id]) mudar(id, { resolvido: true });
  }
  for (const id in dicas) {
    if (dicas[id] > (conta.dicas[id] ?? 0)) mudar(id, { dicas_vistas: dicas[id] });
  }
  for (const id in codigo) {
    if (!(id in conta.codigo)) mudar(id, { codigo: codigo[id] });
  }
  if (!conta.atual) pendentes.atual ??= local.atual;
  gravarLocal(chaveDaConta(usuario), pendentes);
  gravarLocal(CHAVE, null);
}

/**
 * Guarda o progresso e avisa a tela quando ele muda.
 *
 * Sem conta, fica só no navegador. Com conta, vem da API e cada mudança entra em uma lista
 * de pendentes, também gravada no navegador, até a API confirmar que salvou.
 */
export function criarProgresso(sessao, aoExpirar) {
  const token = sessao?.token;
  const chave = token ? chaveDaConta(sessao.usuario) : CHAVE;
  let pendentes = token ? lerPendentes(chave) : null;
  let foto = token
    ? { estado: "carregando", envio: "salvo", salvo: completar() }
    : { estado: "pronto", envio: null, salvo: completar(lerLocal(CHAVE)) };
  let ligado = false;
  let carga = 0;
  let relogio;
  let enviando = null;
  const ouvintes = new Set();

  function mudar(parte) {
    foto = { ...foto, ...parte };
    ouvintes.forEach((avisar) => avisar());
  }

  function agendar(espera) {
    clearTimeout(relogio);
    if (ligado) relogio = setTimeout(enviar, espera);
  }

  async function carregar() {
    const esta = ++carga;
    mudar({ estado: "carregando" });
    try {
      const dados = await chamar("GET", "/progresso", { token });
      if (esta !== carga) return;
      mudar({ estado: "pronto", salvo: juntar(dados, pendentes) });
      if (temPendentes(pendentes)) enviar();
    } catch (erro) {
      if (esta !== carga) return;
      if (erro.status === 401) aoExpirar();
      else mudar({ estado: "falhou" });
    }
  }

  // Só sai da lista o que não mudou de novo durante o envio.
  function confirmarExercicio(id, enviado) {
    const resto = Object.entries(pendentes.exercicios[id] ?? {}).filter(
      ([nome, valor]) => enviado[nome] !== valor,
    );
    const exercicios = { ...pendentes.exercicios, [id]: Object.fromEntries(resto) };
    if (!resto.length) delete exercicios[id];
    pendentes = { ...pendentes, exercicios };
  }

  /** Devolve true se a API recusou o valor. */
  async function entregar(metodo, caminho, corpo, confirmar) {
    let recusado = false;
    try {
      await chamar(metodo, caminho, { token, corpo });
    } catch (erro) {
      // 422: a API nunca vai aceitar este valor, então não adianta insistir.
      if (erro.status !== 422) throw erro;
      recusado = true;
    }
    confirmar();
    gravarLocal(chave, temPendentes(pendentes) ? pendentes : null);
    return recusado;
  }

  async function enviarTudo() {
    let recusado = false;
    while (temPendentes(pendentes)) {
      const { atual, exercicios } = pendentes;
      const envios = Object.entries(exercicios).map(([id, mudanca]) => {
        const confirmar = () => confirmarExercicio(id, mudanca);
        return () => entregar("PATCH", `/progresso/${id}`, mudanca, confirmar);
      });
      if (atual) {
        const confirmar = () => {
          if (pendentes.atual === atual) pendentes = { ...pendentes, atual: null };
        };
        envios.push(() => entregar("PUT", "/progresso/atual", { exercicio_id: atual }, confirmar));
      }
      for (let i = 0; i < envios.length; i += POR_VEZ) {
        const respostas = await Promise.allSettled(
          envios.slice(i, i + POR_VEZ).map((envio) => envio()),
        );
        const falha = respostas.find((r) => r.status === "rejected");
        if (falha) throw falha.reason;
        recusado ||= respostas.some((r) => r.value);
      }
    }
    return recusado;
  }

  /** Manda os pendentes agora. Nunca falha: o que não foi continua na lista. */
  function enviar() {
    clearTimeout(relogio);
    if (!token || foto.estado !== "pronto") return Promise.resolve();
    enviando ??= enviarTudo()
      .then(
        (recusado) => mudar({ envio: recusado ? "recusado" : "salvo" }),
        (erro) => {
          if (erro.status === 401) return aoExpirar();
          mudar({ envio: "sem-conexao" });
          agendar(NOVA_TENTATIVA);
        },
      )
      .finally(() => {
        enviando = null;
      });
    return enviando;
  }

  function registrar(novos) {
    pendentes = novos;
    gravarLocal(chave, pendentes);
    if (foto.envio !== "sem-conexao") mudar({ envio: "salvando" });
    agendar(ESPERA);
  }

  const aoVoltarInternet = () => enviar();
  const aoEsconder = () => {
    if (document.visibilityState === "hidden" && temPendentes(pendentes)) enviar();
  };

  return {
    ler: () => foto,
    assinar(avisar) {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    iniciar() {
      if (!token) return;
      ligado = true;
      window.addEventListener("online", aoVoltarInternet);
      document.addEventListener("visibilitychange", aoEsconder);
      carregar();
    },
    parar() {
      ligado = false;
      carga++;
      clearTimeout(relogio);
      window.removeEventListener("online", aoVoltarInternet);
      document.removeEventListener("visibilitychange", aoEsconder);
    },
    carregar,
    enviar,
    abrir(id) {
      if (id === foto.salvo.atual) return;
      mudar({ salvo: { ...foto.salvo, atual: id } });
      if (token) registrar({ ...pendentes, atual: id });
      else gravarLocal(CHAVE, foto.salvo);
    },
    // anotar("feitos", id, true) muda só aquele exercício
    anotar(campo, id, valor) {
      if (foto.salvo[campo][id] === valor) return;
      mudar({ salvo: { ...foto.salvo, [campo]: { ...foto.salvo[campo], [id]: valor } } });
      if (!token) return gravarLocal(CHAVE, foto.salvo);
      const mudanca = { ...pendentes.exercicios[id], [CAMPOS[campo]]: valor };
      registrar({ ...pendentes, exercicios: { ...pendentes.exercicios, [id]: mudanca } });
    },
  };
}
