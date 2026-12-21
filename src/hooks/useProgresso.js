import { useEffect, useState, useSyncExternalStore } from "react";
import { criarProgresso } from "../progresso.js";

/** Progresso do aluno: na conta, se houver sessão, ou só neste navegador. */
export function useProgresso(sessao, aoExpirar) {
  const [progresso] = useState(() => criarProgresso(sessao, aoExpirar));
  const foto = useSyncExternalStore(progresso.assinar, progresso.ler);

  useEffect(() => {
    progresso.iniciar();
    return progresso.parar;
  }, [progresso]);

  const { abrir, anotar, carregar, enviar } = progresso;
  return { ...foto, abrir, anotar, carregar, enviar };
}
