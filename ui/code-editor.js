// Code editor of the strategy tab: CodeMirror 6 (bundled in vendor/codemirror.js) with VS Code colours
// (Light+ / Dark+), line numbers, folding of functions and blocks, bracket matching, search and the error
// line of a check. If the bundle cannot be loaded, the plain textarea stays in use (see ui/editor.js).

/** VS Code Light+ and Dark+ token colours. */
const PALETTES = {
  light: {
    bg: '#ffffff', fg: '#1f1f1f', gutter: '#237893', gutterActive: '#0b216f', activeLine: '#f3f6fb', selection: '#add6ff',
    cursor: '#000000', control: '#af00db', storage: '#0000ff', string: '#a31515', number: '#098658', comment: '#008000',
    fn: '#795e26', variable: '#001080', type: '#267f99', regexp: '#811f3f', bracketMatch: '#d9eadb', fold: '#6e7681',
  },
  dark: {
    bg: '#1e1e1e', fg: '#d4d4d4', gutter: '#858585', gutterActive: '#c6c6c6', activeLine: '#2a2d2e', selection: '#264f78',
    cursor: '#aeafad', control: '#c586c0', storage: '#569cd6', string: '#ce9178', number: '#b5cea8', comment: '#6a9955',
    fn: '#dcdcaa', variable: '#9cdcfe', type: '#4ec9b0', regexp: '#d16969', bracketMatch: '#3a3d41', fold: '#8b949e',
  },
};

function isDark() {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'dark') return true;
  if (forced === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function themeExtensions(cm, dark) {
  const p = PALETTES[dark ? 'dark' : 'light'];
  const t = cm.tags;
  const style = cm.HighlightStyle.define([
    { tag: [t.controlKeyword, t.moduleKeyword], color: p.control },
    { tag: [t.definitionKeyword, t.operatorKeyword, t.keyword, t.bool, t.null, t.self, t.atom], color: p.storage },
    { tag: [t.string, t.special(t.string), t.character], color: p.string },
    { tag: [t.number, t.integer, t.float], color: p.number },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: p.comment },
    { tag: t.regexp, color: p.regexp },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName))], color: p.fn },
    { tag: [t.variableName, t.definition(t.variableName), t.propertyName, t.definition(t.propertyName), t.labelName], color: p.variable },
    { tag: [t.className, t.typeName, t.namespace, t.definition(t.className)], color: p.type },
    { tag: [t.operator, t.punctuation, t.bracket, t.separator, t.derefOperator], color: p.fg },
    { tag: t.invalid, color: '#f44747' },
  ]);
  const theme = cm.EditorView.theme({
    '&': { color: p.fg, backgroundColor: p.bg, height: '100%', fontSize: '13px' },
    '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.55' },
    '.cm-content': { caretColor: p.cursor, padding: '8px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: p.cursor, borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: `${p.selection} !important` },
    '.cm-activeLine': { backgroundColor: p.activeLine },
    '.cm-gutters': { backgroundColor: p.bg, color: p.gutter, border: 'none' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent', color: p.gutterActive },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 6px 0 10px', minWidth: '34px' },
    '.cm-foldGutter .cm-gutterElement': { color: p.fold, cursor: 'pointer', padding: '0 4px', fontSize: '15px', lineHeight: '20px' },
    '.cm-foldGutter .cm-gutterElement:hover': { color: p.fg },
    '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: `1px solid ${p.fold}`, color: p.fold, padding: '0 4px', margin: '0 2px', borderRadius: '3px' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: p.bracketMatch, outline: `1px solid ${p.fold}` },
    '.cm-selectionMatch': { backgroundColor: dark ? '#3a3d41' : '#e5ebf1' },
    '.cm-searchMatch': { backgroundColor: dark ? '#613214' : '#f8c9ab', outline: 'none' },
    '.cm-tooltip': { backgroundColor: dark ? '#252526' : '#f3f3f3', color: p.fg, border: `1px solid ${dark ? '#454545' : '#c8c8c8'}` },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: dark ? '#04395e' : '#0060c0', color: '#fff' },
    '.cm-panels': { backgroundColor: dark ? '#252526' : '#f3f3f3', color: p.fg },
    '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy #f14c4c', textUnderlineOffset: '3px' },
    '.cm-diagnostic-error': { borderLeftColor: '#f14c4c' },
  }, { dark });
  return [theme, cm.syntaxHighlighting(style)];
}

/**
 * Creates the CodeMirror editor in `parent`.
 * @returns {Promise<{getValue, setValue, focus, goToLine, setError, destroy}>}
 */
export async function createCodeEditor(parent, { value = '', onChange = () => {}, label = 'Code' } = {}) {
  const cm = await import('../vendor/codemirror.js');
  const themeSlot = new cm.Compartment();
  let silent = false;

  const extensions = [
    cm.lineNumbers(),
    cm.foldGutter({ openText: '⌄', closedText: '›' }),
    cm.lintGutter(),
    cm.highlightActiveLineGutter(),
    cm.highlightSpecialChars(),
    cm.history(),
    cm.drawSelection(),
    cm.dropCursor(),
    cm.EditorState.allowMultipleSelections.of(true),
    cm.indentOnInput(),
    cm.indentUnit.of('  '),
    cm.EditorState.tabSize.of(2),
    cm.bracketMatching(),
    cm.closeBrackets(),
    cm.autocompletion(),
    cm.rectangularSelection(),
    cm.crosshairCursor(),
    cm.highlightActiveLine(),
    cm.highlightSelectionMatches(),
    cm.javascript(),
    cm.keymap.of([
      ...cm.closeBracketsKeymap,
      ...cm.defaultKeymap,
      ...cm.searchKeymap,
      ...cm.historyKeymap,
      ...cm.foldKeymap,
      ...cm.completionKeymap,
      cm.indentWithTab,
    ]),
    themeSlot.of(themeExtensions(cm, isDark())),
    cm.EditorView.contentAttributes.of({ 'aria-label': label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
    cm.EditorView.updateListener.of((update) => {
      if (update.docChanged && !silent) onChange();
    }),
  ];
  const view = new cm.EditorView({ parent, state: cm.EditorState.create({ doc: value, extensions }) });

  // Follow the light/dark setting of the page.
  const applyTheme = () => view.dispatch({ effects: themeSlot.reconfigure(themeExtensions(cm, isDark())) });
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener?.('change', applyTheme);
  const observer = new MutationObserver(applyTheme);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const lineRange = (line) => {
    const doc = view.state.doc;
    if (!line || line < 1 || line > doc.lines) return null;
    return doc.line(line);
  };

  return {
    kind: 'codemirror',
    getValue: () => view.state.doc.toString(),
    /** New document with a fresh undo history (switching strategies cannot be undone into another one). */
    setValue(text) {
      silent = true;
      view.setState(cm.EditorState.create({ doc: text, extensions }));
      view.dispatch({ effects: themeSlot.reconfigure(themeExtensions(cm, isDark())) });
      silent = false;
      view.scrollDOM.scrollTop = 0;
    },
    focus: () => view.focus(),
    goToLine(line) {
      const l = lineRange(line);
      if (!l) return;
      view.dispatch({ selection: { anchor: l.from, head: l.to }, effects: cm.EditorView.scrollIntoView(l.from, { y: 'center' }) });
      view.focus();
    },
    /** Marks the error of a check (line 1-based) or clears it with null. */
    setError(line, message) {
      const l = lineRange(line);
      const diagnostics = l ? [{ from: l.from, to: Math.max(l.to, l.from), severity: 'error', message: message || 'Fehler' }] : [];
      view.dispatch(cm.setDiagnostics(view.state, diagnostics));
    },
    foldAll: () => cm.foldAll(view),
    unfoldAll: () => cm.unfoldAll(view),
    destroy() {
      observer.disconnect();
      media?.removeEventListener?.('change', applyTheme);
      view.destroy();
    },
  };
}
