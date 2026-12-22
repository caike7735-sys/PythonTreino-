import { useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * O editor do VS Code. Ele é grande, então só é baixado quando um exercício abre.
 * O "ref" oferece focar(), irPara(linha, coluna) e trocar(texto), que volta com Ctrl+Z.
 */
export default function EditorMonaco({ ref, valor, lembrete, ...avisos }) {
  const caixa = useRef(null);
  const editor = useRef(null);
  const focarDepois = useRef(false);
  const atuais = useRef(avisos);
  const inicio = useRef({ valor, lembrete });
  const [estado, setEstado] = useState("carregando");

  useEffect(() => {
    atuais.current = avisos;
  });

  useEffect(() => {
    let ativo = true;
    // Os avisos passam por aqui para o editor chamar sempre a versão mais nova.
    const repassar = new Proxy({}, { get: (_, nome) => (dado) => atuais.current[nome](dado) });
    import("../editor/monaco.js").then(
      ({ criarEditor }) => {
        if (!ativo) return;
        editor.current = criarEditor(caixa.current, { ...inicio.current, avisos: repassar });
        setEstado("pronto");
        if (focarDepois.current) editor.current.focar();
      },
      () => ativo && setEstado("falhou"),
    );
    return () => {
      ativo = false;
      editor.current?.encerrar();
      editor.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focar() {
        focarDepois.current = true;
        editor.current?.focar();
      },
      irPara: (linha, coluna) => editor.current?.irPara(linha, coluna),
      trocar: (texto) => editor.current?.trocar(texto),
    }),
    [],
  );

  return (
    <div className="editor">
      <style href="editor" precedence="componentes">{`
        .editor { position: relative; height: 100%; }
        .editor-caixa { position: absolute; inset: 0; }
        .editor-espera { padding: 14px 20px; color: var(--suave); }
        .editor .monaco-editor { outline: 0; }
      `}</style>
      <div className="editor-caixa" ref={caixa} />
      {estado !== "pronto" && (
        <p className="editor-espera" role="status">
          {estado === "carregando"
            ? "Abrindo o editor…"
            : "O editor não carregou. Verifique a internet e recarregue a página."}
        </p>
      )}
    </div>
  );
}
