import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { editor } from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';

export interface MonacoEditorApi {
  /** Open Monaco's find widget pre-filled with the query. */
  triggerFind: (query: string) => void;
}

// Wire Monaco workers for the Vite build. The webview CSP allows workers from
// blob: and the webview origin, which is how Vite serves `?worker` chunks.
// This must be set before any editor/worker is created.
self.MonacoEnvironment = {
  getWorker(_: unknown, label: string) {
    if (label === 'json') return new jsonWorker();
    return new editorWorker();
  }
};

type Monaco = typeof import('monaco-editor');

// Lazy-load the (very large) Monaco library. It is only fetched once a Monaco
// editor is actually rendered, keeping the sidebar/panel startup fast.
let monacoPromise: Promise<Monaco> | null = null;
const getMonaco = (): Promise<Monaco> => (monacoPromise ??= import('monaco-editor'));

const DARK = window.matchMedia('(prefers-color-scheme: dark)');

/**
 * A self-contained Monaco editor bound to `value`/`onChange`.
 * Monaco is loaded on demand; the editor is created once it resolves.
 */
export function MonacoEditor({
  value,
  language = 'plaintext',
  onChange,
  height = 200,
  readOnly = false,
  apiRef
}: {
  value: string;
  language?: string;
  onChange: (value: string) => void;
  height?: number | string;
  readOnly?: boolean;
  apiRef?: MutableRefObject<MonacoEditorApi | null>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [monaco, setMonaco] = useState<Monaco | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    let alive = true;
    getMonaco().then((m) => {
      if (alive) setMonaco(m);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Create the editor once Monaco is available.
  useEffect(() => {
    if (!monaco || !containerRef.current) return;
    monaco.editor.defineTheme('requestlab', {
      base: DARK.matches ? 'vs-dark' : 'vs',
      inherit: true,
      rules: [],
      colors: { 'editor.background': '#00000000' }
    });
    const editor = monaco.editor.create(containerRef.current, {
      value,
      language,
      theme: 'requestlab',
      automaticLayout: true,
      readOnly,
      minimap: { enabled: false },
      fontSize: 12,
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      tabSize: 2,
      padding: { top: 6, bottom: 6 }
    });
    editorRef.current = editor;
    if (apiRef) {
      apiRef.current = {
        triggerFind: (query: string) =>
          editor.trigger('requestlab-toolbar', 'actions.find', { searchString: query, findInSelection: false })
      };
    }
    const sub = editor.onDidChangeModelContent(() => onChangeRef.current(editor.getValue()));
    return () => {
      sub.dispose();
      editor.dispose();
      editorRef.current = null;
      if (apiRef) apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monaco]);

  // Keep the model language in sync when the prop changes.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (model && model.getLanguageId() !== language) {
      monaco?.editor.setModelLanguage(model, language);
    }
  }, [monaco, language]);

  // Apply external value changes.
  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.getValue() !== value) {
      editor.setValue(value);
    }
  }, [value]);

  return <div ref={containerRef} style={{ height, width: '100%' }} />;
}