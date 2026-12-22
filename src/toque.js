/** Celular, tablet ou janela estreita: usa o editor leve e não abre o teclado sem necessidade. */
export const temToque = () => matchMedia("(pointer: coarse), (max-width: 700px)").matches;
