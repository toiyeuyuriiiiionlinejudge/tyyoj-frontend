import React, { useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Heading2,
  Minus,
  Code,
  Sigma,
  Quote,
  List,
  ListOrdered,
  Link as LinkIcon,
  Image as ImageIcon,
  Table,
  Eye,
  Edit3,
  Upload,
} from 'lucide-react';
import { MathMarkdown } from './MathMarkdown';
import { useAuth } from '../context/AuthContext';

interface MartorMarkdownEditorProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rows?: number;
}

export const MartorMarkdownEditor: React.FC<MartorMarkdownEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write problem statement using Markdown and LaTeX ($a + b$, $$\\sum_{i=1}^n i$$)...',
  rows = 12,
}) => {
  const { token } = useAuth();
  const [activeMode, setActiveMode] = useState<'editor' | 'preview'>('editor');
  const [uploading, setUploading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = (prefix: string, suffix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange((value || '') + `${prefix}${fallbackText}${suffix}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const handleImageUpload = async (file: File) => {
    if (!token) return;
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': file.type || 'image/png',
          'X-Filename': file.name,
        },
        body: buf,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        insertSnippet(`![${file.name}](`, ')', data.url);
      }
    } catch {
      // Ignore network errors cleanly
    } finally {
      setUploading(false);
    }
  };

  const toolbarActions = [
    { label: 'Bold', icon: Bold, onClick: () => insertSnippet('**', '**', 'bold text') },
    { label: 'Italic', icon: Italic, onClick: () => insertSnippet('*', '*', 'italic text') },
    { label: 'Heading', icon: Heading2, onClick: () => insertSnippet('\n## ', '\n', 'Section Heading') },
    { label: 'Horizontal Rule', icon: Minus, onClick: () => insertSnippet('\n---\n', '', '') },
    { label: 'Code Block', icon: Code, onClick: () => insertSnippet('\n```cpp\n', '\n```\n', '// code here') },
    { label: 'Inline Math ($...$)', icon: Sigma, text: '$x$', onClick: () => insertSnippet('$', '$', 'a + b') },
    { label: 'Display Math ($$...$$)', icon: Sigma, text: '$$', onClick: () => insertSnippet('\n$$\n', '\n$$\n', '\\sum_{i=1}^{n} a_i') },
    { label: 'Blockquote', icon: Quote, onClick: () => insertSnippet('\n> ', '\n', 'Note or constraint') },
    { label: 'Bullet List', icon: List, onClick: () => insertSnippet('\n- ', '\n', 'Item 1') },
    { label: 'Numbered List', icon: ListOrdered, onClick: () => insertSnippet('\n1. ', '\n', 'Step 1') },
    { label: 'Link', icon: LinkIcon, onClick: () => insertSnippet('[', '](https://example.com)', 'link text') },
    { label: 'Image', icon: ImageIcon, onClick: () => insertSnippet('![', '](/media/logo.webp)', 'image description') },
    {
      label: 'Table',
      icon: Table,
      onClick: () =>
        insertSnippet(
          '\n| Subtask | Points | Constraints |\n|---|---|---|\n| 1 | 30 | ',
          ' |\n',
          '$N \\le 100$'
        ),
    },
  ];

  return (
    <div className="rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden shadow-xs">
      {/* Top Tabs + Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800">
        <div className="inline-flex rounded-xl p-0.5 bg-slate-200/70 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setActiveMode('editor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeMode === 'editor'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            Editor
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeMode === 'preview'
                ? 'bg-white dark:bg-zinc-700 text-rose-600 dark:text-rose-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>
        </div>

        {activeMode === 'editor' && (
          <div className="flex flex-wrap items-center gap-1">
            {toolbarActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  title={act.label}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-200/80 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  {act.text ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">{act.text}</span>
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </button>
              );
            })}

            {token && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload local image"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3 h-3" />
                  {uploading ? '...' : 'Upload'}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Editor Body or Live Preview */}
      {activeMode === 'editor' ? (
        <textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full p-4 bg-white dark:bg-zinc-950 font-mono text-xs sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none resize-y min-h-[240px]"
        />
      ) : (
        <div className="p-5 min-h-[240px] max-h-[520px] overflow-y-auto bg-white dark:bg-zinc-950">
          {value.trim() ? (
            <MathMarkdown content={value} />
          ) : (
            <p className="text-xs text-slate-400 italic">Nothing to preview yet.</p>
          )}
        </div>
      )}
    </div>
  );
};
