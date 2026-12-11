
import Editor from "@monaco-editor/react";

function CodeEditor({ value, onChange }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
        <span className="text-sm font-medium text-slate-300">
          JavaScript
        </span>

        <span className="text-xs text-slate-500">
          JavaScript (Node.js)
        </span>
      </div>

      <Editor
        height="450px"
        language="javascript"
        theme="vs-dark"
        value={value}
        onChange={(newValue) => onChange(newValue ?? "")}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          lineNumbers: "on",
          automaticLayout: true,
          wordWrap: "on",
          scrollBeyondLastLine: false,
          tabSize: 2,
          padding: { top: 16 },
          renderLineHighlight: "line",
        }}
      />
    </div>
  );
}

export default CodeEditor;
