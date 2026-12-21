// localStorage que não quebra o site quando está bloqueado ou cheio.

export function lerLocal(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave));
  } catch {
    return null;
  }
}

export function gravarLocal(chave, valor) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* sem armazenamento, segue só na memória */
  }
}
