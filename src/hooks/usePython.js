import { useEffect, useMemo, useRef, useState } from "react";
import { criarPython } from "../python/cliente.js";

export function usePython() {
  const python = useRef(null);
  const [estado, setEstado] = useState("carregando");

  useEffect(() => {
    const esta = criarPython(setEstado);
    python.current = esta;
    return () => esta.encerrar();
  }, []);

  return useMemo(
    () => ({
      estado,
      pedir: (pedido) => python.current.pedir(pedido),
      executar: (codigo, avisos) => python.current.executar(codigo, avisos),
      responder: (linha) => python.current.responder(linha),
      interromper: (forcar) => python.current?.interromper(forcar),
      sair: () => python.current?.sair(),
    }),
    [estado],
  );
}
