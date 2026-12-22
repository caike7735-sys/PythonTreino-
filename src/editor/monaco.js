// O editor do VS Code (Monaco), com as cores e os padrões do tema Dark Modern.
import "monaco-editor/nls/lang/pt-br.js"; // precisa vir antes do editor
import * as monaco from "monaco-editor/editor.js";
import "monaco-editor/features/register.all.js";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import { conf, language } from "monaco-editor/languages/definitions/python/python.js";
import { ajudar } from "../python/linguagem.js";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

const NOME = "[a-zA-Z_À-ÿ][\\wÀ-ÿ]*";
const controle =
  "as assert async await break case continue del elif else except finally for from if import match pass raise return try while with yield";
const palavras = "False None True and class def global in is lambda nonlocal not or self";
const tipos =
  "bool bytearray bytes complex dict float frozenset int list object set str tuple type range enumerate zip map filter reversed";
const casos = (outro) => ({
  cases: { "@controle": "control", "@palavras": "keyword", "@tipos": "type", "@default": outro },
});

monaco.languages.register({ id: "python", extensions: [".py"] });
monaco.languages.setLanguageConfiguration("python", conf);
monaco.languages.setMonarchTokensProvider("python", {
  ...language,
  controle: controle.split(" "),
  palavras: palavras.split(" "),
  tipos: tipos.split(" "),
  tokenizer: {
    ...language.tokenizer,
    root: [
      { include: "@whitespace" },
      [/0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+/, "number"],
      [/(\d[\d_]*)?\.?\d[\d_]*([eE][+-]?\d+)?[jJ]?/, "number"],
      { include: "@strings" },
      [/[,:;]/, "delimiter"],
      [/[{}[\]()]/, "@brackets"],
      [new RegExp(`@${NOME}`), "function"],
      [new RegExp(`(def)(\\s+)(${NOME})`), ["keyword", "white", "function"]],
      [new RegExp(`(class)(\\s+)(${NOME})`), ["keyword", "white", "type"]],
      [new RegExp(`${NOME}(?=\\s*\\()`), casos("function")],
      [new RegExp(NOME), casos("variable")],
    ],
    whitespace: [
      [/\s+/, "white"],
      [/#.*$/, "comment"],
      [/'''/, "string", "@endDocString"],
      [/"""/, "string", "@endDblDocString"],
    ],
  },
});

monaco.editor.defineTheme("treino", {
  base: "vs-dark",
  inherit: true,
  rules: [
    ["control", "C586C0"],
    ["keyword", "569CD6"],
    ["type", "4EC9B0"],
    ["function", "DCDCAA"],
    ["variable", "9CDCFE"],
    ["identifier", "9CDCFE"],
    ["string", "CE9178"],
    ["string.escape", "CE9178"],
    ["number", "B5CEA8"],
    ["comment", "6A9955"],
  ].map(([token, foreground]) => ({ token, foreground })),
  colors: {
    "editor.background": "#1F1F1F",
    "editor.foreground": "#CCCCCC",
    "editorLineNumber.foreground": "#6E7681",
    "editorLineNumber.activeForeground": "#CCCCCC",
    "editorWidget.background": "#202020",
    "editor.placeholder.foreground": "#989898",
  },
});

const Tipo = monaco.languages.CompletionItemKind;
const TIPOS = {
  function: Tipo.Function,
  class: Tipo.Class,
  module: Tipo.Module,
  keyword: Tipo.Keyword,
  property: Tipo.Property,
  instance: Tipo.Variable,
  statement: Tipo.Variable,
  param: Tipo.Variable,
};

const pedir = (acao, modelo, { lineNumber, column }) =>
  ajudar(acao, modelo.getValue(), lineNumber, column - 1);
const faixa = ({ linha, coluna, tamanho }) =>
  new monaco.Range(linha, coluna + 1, linha, coluna + 1 + tamanho);
const bloco = ({ titulo, texto }) => [
  { value: `\`\`\`python\n${titulo}\n\`\`\`` },
  ...(texto ? [{ value: `\`\`\`text\n${texto}\n\`\`\`` }] : []),
];

monaco.languages.registerCompletionItemProvider("python", {
  triggerCharacters: ["."],
  async provideCompletionItems(modelo, posicao) {
    const achados = await pedir("completar", modelo, posicao);
    const { startColumn, endColumn } = modelo.getWordUntilPosition(posicao);
    const { lineNumber } = posicao;
    return {
      suggestions: (achados ?? []).map(({ nome, tipo }, indice) => ({
        label: nome,
        insertText: nome,
        kind: TIPOS[tipo] ?? Tipo.Text,
        // Nomes com _ vão para o fim, como no VS Code.
        sortText: nome.replace(/^_+/, (tracos) => "~".repeat(tracos.length)),
        range: new monaco.Range(lineNumber, startColumn, lineNumber, endColumn),
        indice,
      })),
    };
  },
  async resolveCompletionItem(item) {
    const r = await ajudar("detalhar", item.indice);
    return r ? { ...item, detail: r.titulo, documentation: r.texto } : item;
  },
});

monaco.languages.registerHoverProvider("python", {
  async provideHover(modelo, posicao) {
    if (!modelo.getWordAtPosition(posicao)) return null;
    const r = await pedir("explicar_nome", modelo, posicao);
    return r && { contents: bloco(r) };
  },
});

monaco.languages.registerSignatureHelpProvider("python", {
  signatureHelpTriggerCharacters: ["(", ","],
  signatureHelpRetriggerCharacters: [")"],
  async provideSignatureHelp(modelo, posicao) {
    const achadas = await pedir("assinaturas", modelo, posicao);
    if (!achadas?.length) return null;
    return {
      value: {
        activeSignature: 0,
        activeParameter: achadas[0].atual,
        signatures: achadas.map(({ titulo, texto, parametros }) => ({
          label: titulo,
          documentation: texto,
          parameters: parametros.map((label) => ({ label })),
        })),
      },
      dispose() {},
    };
  },
});

const locais = async (acao, modelo, posicao) =>
  ((await pedir(acao, modelo, posicao)) ?? []).map((l) => ({ uri: modelo.uri, range: faixa(l) }));

monaco.languages.registerDefinitionProvider("python", {
  provideDefinition: (modelo, posicao) => locais("definicao", modelo, posicao),
});
monaco.languages.registerReferenceProvider("python", {
  provideReferences: (modelo, posicao) => locais("referencias", modelo, posicao),
});
monaco.languages.registerRenameProvider("python", {
  async provideRenameEdits(modelo, posicao, text) {
    const achados = await locais("referencias", modelo, posicao);
    if (!achados.length) return { edits: [], rejectReason: "Este nome não pode ser trocado." };
    return {
      edits: achados.map(({ uri, range }) => ({
        resource: uri,
        versionId: modelo.getVersionId(),
        textEdit: { range, text },
      })),
    };
  },
});

/** Sublinha os problemas no código e devolve a lista para o painel. */
async function conferir(modelo) {
  const versao = modelo.getVersionId();
  const lista = await ajudar("problemas", modelo.getValue());
  if (!lista || modelo.isDisposed() || modelo.getVersionId() !== versao) return null;
  const { Error, Warning } = monaco.MarkerSeverity;
  monaco.editor.setModelMarkers(
    modelo,
    "python",
    lista.map((p) => ({
      startLineNumber: p.linha,
      endLineNumber: p.linha,
      startColumn: p.coluna,
      endColumn: p.fim,
      severity: p.grave ? Error : Warning,
      message: `${p.texto}\n${p.ajuda}`,
      source: "Python",
    })),
  );
  return lista;
}

/** Cria o editor. "avisos": aoMudar, aoMover, aoConferir, aoExecutar, aoTestar e aoIrTerminal. */
export function criarEditor(caixa, { valor, lembrete, avisos }) {
  const modelo = monaco.editor.createModel(valor, "python");
  modelo.setEOL(monaco.editor.EndOfLineSequence.LF);
  modelo.updateOptions({ tabSize: 4, insertSpaces: true });
  const editor = monaco.editor.create(caixa, {
    model: modelo,
    theme: "treino",
    automaticLayout: true,
    fixedOverflowWidgets: true,
    ariaLabel: "Código Python",
    placeholder: lembrete,
    fontFamily: "Consolas, 'Courier New', monospace",
    fontSize: matchMedia("(max-width: 960px)").matches ? 16 : 14,
    autoIndent: "full",
    wordBasedSuggestions: "off",
    minimap: { enabled: caixa.clientWidth > 620 },
    guides: { indentation: true },
    padding: { top: 6 },
    scrollbar: { alwaysConsumeMouseWheel: false },
  });

  let relogio;
  const agendar = (tempo) => {
    clearTimeout(relogio);
    relogio = setTimeout(async () => {
      const lista = await conferir(modelo);
      if (lista) avisos.aoConferir(lista);
    }, tempo);
  };
  editor.onDidChangeModelContent(() => {
    avisos.aoMudar(modelo.getValue());
    agendar(400);
  });
  editor.onDidChangeCursorPosition(({ position }) => avisos.aoMover(position));
  agendar(0);

  const { KeyCode, KeyMod } = monaco;
  editor.addCommand(KeyCode.F5, () => avisos.aoExecutar());
  editor.addCommand(KeyMod.CtrlCmd | KeyCode.F5, () => avisos.aoExecutar());
  editor.addCommand(KeyMod.CtrlCmd | KeyCode.Enter, () => avisos.aoTestar());
  editor.addCommand(KeyMod.CtrlCmd | KeyCode.Backquote, () => avisos.aoIrTerminal());
  editor.addCommand(KeyCode.Insert, () => {}); // sem o modo de sobrescrever (OVR)

  return {
    focar: () => editor.focus(),
    irPara(lineNumber, column) {
      editor.setPosition({ lineNumber, column });
      editor.revealLineInCenterIfOutsideViewport(lineNumber);
      editor.focus();
    },
    trocar(text) {
      editor.pushUndoStop();
      editor.executeEdits("treino", [{ range: modelo.getFullModelRange(), text }]);
      editor.pushUndoStop();
      editor.focus();
    },
    encerrar() {
      clearTimeout(relogio);
      editor.dispose();
      modelo.dispose();
    },
  };
}
