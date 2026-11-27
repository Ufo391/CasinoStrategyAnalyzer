// Everything the strategy editor (ui/code-editor.js) needs from CodeMirror 6, bundled into vendor/codemirror.js.
export { EditorState, Compartment, StateEffect, StateField } from '@codemirror/state';
export {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars,
  drawSelection, dropCursor, rectangularSelection, crosshairCursor, Decoration,
} from '@codemirror/view';
export {
  defaultKeymap, history, historyKeymap, indentWithTab, toggleComment,
} from '@codemirror/commands';
export {
  syntaxHighlighting, HighlightStyle, foldGutter, foldKeymap, codeFolding, indentOnInput, bracketMatching, indentUnit,
  foldAll, unfoldAll,
} from '@codemirror/language';
export { javascript } from '@codemirror/lang-javascript';
export { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from '@codemirror/autocomplete';
export { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
export { lintGutter, setDiagnostics } from '@codemirror/lint';
export { tags } from '@lezer/highlight';
