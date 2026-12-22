import { useCallback, useEffect, useState } from "react";

const ler = () => location.hash.match(/^#redefinir=(.+)$/)?.[1] ?? null;

/** Token que vem no link do e-mail de nova senha (…/#redefinir=token), ou null. */
export function useLinkSenha() {
  const [token, setToken] = useState(ler);

  useEffect(() => {
    const mudou = () => setToken(ler());
    window.addEventListener("hashchange", mudou);
    return () => window.removeEventListener("hashchange", mudou);
  }, []);

  const limpar = useCallback(() => {
    if (ler()) history.replaceState(null, "", location.pathname + location.search);
    setToken(null);
  }, []);

  return { token, limpar };
}
