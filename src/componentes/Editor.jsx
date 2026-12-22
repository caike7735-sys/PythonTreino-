import { useState } from "react";
import { temToque } from "../toque.js";
import EditorMonaco from "./EditorMonaco.jsx";
import EditorToque from "./EditorToque.jsx";

/** O Monaco, do VS Code, não funciona bem com toque. No celular entra um editor mais leve. */
export default function Editor(props) {
  const [toque] = useState(temToque);
  return toque ? <EditorToque {...props} /> : <EditorMonaco {...props} />;
}
