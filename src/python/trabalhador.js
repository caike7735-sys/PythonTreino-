// Roda em um Web Worker: assim um laço infinito pode ser interrompido sem travar a página.
// A primeira mensagem traz { base, corretor }. As seguintes são pedidos de correção em JSON.
let corrigir;

self.onmessage = async ({ data }) => {
  if (data.base) {
    try {
      self.importScripts(`${data.base}pyodide.js`);
      const py = await self.loadPyodide({ indexURL: data.base });
      py.runPython(data.corretor);
      corrigir = py.globals.get("corrigir");
      self.postMessage({ pronto: true });
    } catch (erro) {
      self.postMessage({ falha: String(erro) });
    }
    return;
  }
  try {
    self.postMessage({ resposta: corrigir(data.pedido) });
  } catch (erro) {
    self.postMessage({ quebrou: String(erro) });
  }
};
