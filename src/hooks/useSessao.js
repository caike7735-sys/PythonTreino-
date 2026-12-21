import { useCallback, useState } from "react";
import { API } from "../api.js";
import { gravarLocal, lerLocal } from "../armazenamento.js";

const CHAVE = "treino-python-sessao";

/** Quem está usando o site: {token, usuario}, {visitante: true} ou null (ainda não escolheu). */
export function useSessao() {
  const [sessao, setSessao] = useState(() => (API ? lerLocal(CHAVE) : { visitante: true }));
  const [aviso, setAviso] = useState("");

  const mudar = useCallback((nova, novoAviso = "") => {
    gravarLocal(CHAVE, nova);
    setSessao(nova);
    setAviso(novoAviso);
  }, []);
  const expirar = useCallback(() => mudar(null, "Sua sessão terminou. Entre de novo."), [mudar]);

  return { sessao, aviso, mudar, expirar };
}
