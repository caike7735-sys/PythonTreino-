// Worker separado do que executa o código: a ajuda continua mesmo com um programa rodando.
let atender;

self.onmessage = async ({ data }) => {
  if (data.base) {
    try {
      const { loadPyodide } = await import(/* @vite-ignore */ `${data.base}pyodide.mjs`);
      const py = await loadPyodide({ indexURL: data.base });
      await py.loadPackage("jedi", { messageCallback() {} });
      py.runPython(data.corretor);
      py.runPython(data.linguagem);
      atender = py.globals.get("atender");
      self.postMessage({ pronto: true });
    } catch (erro) {
      self.postMessage({ falha: String(erro) });
    }
    return;
  }
  const { id, acao, dados } = data;
  try {
    self.postMessage({ id, resposta: atender(acao, JSON.stringify(dados)) });
  } catch {
    self.postMessage({ id, resposta: "null" }); // código pela metade pode confundir o Jedi
  }
};
