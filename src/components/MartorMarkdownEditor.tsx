/**
 * @file Split/preview Markdown + LaTeX editor component with formatting toolbar.
 */

import React, { useCallback, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Strikethrough,
  Superscript,
  AtSign,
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
  Columns2,
  StickyNote,
  EyeOff,
  SquareDashed,
} from 'lucide-react';
import { MathMarkdown } from './MathMarkdown';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../context/useI18n';
import { canUploadMedia as canUploadMediaPerm } from '../utils/permissions';

interface MartorMarkdownEditorProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rows?: number;
  showHiddenPreview?: boolean;
}

const DIRECTIVE_TOOLBAR_ACTIONS = [
  {
    labelKey: 'editor.insert_sample_io',
    icon: Columns2,
    prefix: '\n:::sample [Ví dụ 1]\n:::input\n',
    suffix: '\n:::\n:::output\nYES\n:::\n:::explain\nGiải thích ngắn gọn tại đây.\n:::\n:::\n',
    fallbackText: '3\n2 5 3',
  },
  {
    labelKey: 'editor.insert_note',
    icon: StickyNote,
    prefix: '\n:::note [Ghi chú]\n',
    suffix: '\n:::\n',
    fallbackText: 'Lưu ý giới hạn đặc biệt hoặc trường hợp biên.',
  },
  {
    labelKey: 'editor.insert_spoiler',
    icon: EyeOff,
    prefix: '\n:::spoiler [Gợi ý]\n',
    suffix: '\n:::\n',
    fallbackText: 'Dùng thuật toán quy hoạch động hoặc tham lam.',
  },
  {
    labelKey: 'editor.insert_hidden_line',
    icon: SquareDashed,
    prefix: '\n:::hidden\n',
    suffix: '\n:::\n',
    fallbackText: 'Dòng văn bản ẩn (không hiển thị nhưng vẫn giữ lại khi sao chép).',
  },
  {
    labelKey: 'editor.insert_inline_tt',
    icon: Code,
    prefix: '\\t{',
    suffix: '}',
    fallbackText: 'YES',
  },
];

const TOOLBAR_ACTIONS = [
  { label: 'Bold', icon: Bold, prefix: '**', suffix: '**', fallbackText: 'bold text' },
  { label: 'Italic', icon: Italic, prefix: '*', suffix: '*', fallbackText: 'italic text' },
  { label: 'Strikethrough', icon: Strikethrough, prefix: '~~', suffix: '~~', fallbackText: 'strikethrough' },
  { label: 'Inline Code', icon: Code, prefix: '`', suffix: '`', fallbackText: 'code' },
  { label: 'Superscript', icon: Superscript, prefix: '<sup>', suffix: '</sup>', fallbackText: '2' },
  { label: 'Mention (@)', icon: AtSign, text: '@', prefix: '@', suffix: '', fallbackText: 'username' },
  { label: 'Heading', icon: Heading2, prefix: '\n## ', suffix: '\n', fallbackText: 'Section Heading' },
  { label: 'Horizontal Rule', icon: Minus, prefix: '\n---\n', suffix: '', fallbackText: '' },
  { label: 'Code Block', icon: Code, prefix: '\n```cpp\n', suffix: '\n```\n', fallbackText: '// code here' },
  { label: 'Inline Math ($...$)', icon: Sigma, text: '$x$', prefix: '$', suffix: '$', fallbackText: 'a + b' },
  { label: 'Display Math ($$...$$)', icon: Sigma, text: '$$', prefix: '\n$$\n', suffix: '\n$$\n', fallbackText: '\\sum_{i=1}^{n} a_i' },
  { label: 'Blockquote', icon: Quote, prefix: '\n> ', suffix: '\n', fallbackText: 'Note or constraint' },
  { label: 'Bullet List', icon: List, prefix: '\n- ', suffix: '\n', fallbackText: 'Item 1' },
  { label: 'Numbered List', icon: ListOrdered, prefix: '\n1. ', suffix: '\n', fallbackText: 'Step 1' },
  { label: 'Link', icon: LinkIcon, prefix: '[', suffix: '](https://example.com)', fallbackText: 'link text' },
  { label: 'Image', icon: ImageIcon, prefix: '![', suffix: '](/media/logo.webp)', fallbackText: 'image description' },
  {
    label: 'Table',
    icon: Table,
    prefix: '\n| Subtask | Points | Constraints |\n|---|---|---|\n| 1 | 30 | ',
    suffix: ' |\n',
    fallbackText: '$N \\le 100$',
  },
];

export const MartorMarkdownEditor: React.FC<MartorMarkdownEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write problem statement using Markdown and LaTeX ($a + b$, $$\\sum_{i=1}^n i$$)...',
  rows = 12,
  showHiddenPreview = true,
}) => {
  const { token, user } = useAuth();
  const { t } = useI18n();
  const canUploadMedia = canUploadMediaPerm(token, user);
  const [activeMode, setActiveMode] = useState<'editor' | 'preview'>('editor');
  const [uploading, setUploading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = useCallback(
    (prefix: string, suffix: string, fallbackText: string) => {
      const el = textareaRef.current;
      if (!el) {
        const cur = value || '';
        const effectivePrefix =
          prefix.startsWith('\n') && (!cur || cur.endsWith('\n')) ? prefix.slice(1) : prefix;
        onChange(cur + `${effectivePrefix}${fallbackText}${suffix}`);
        return;
      }

      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      const selected = value.slice(start, end) || fallbackText;
      const effectivePrefix =
        prefix.startsWith('\n') && (start === 0 || value[start - 1] === '\n')
          ? prefix.slice(1)
          : prefix;
      const next = value.slice(0, start) + effectivePrefix + selected + suffix + value.slice(end);
      onChange(next);

      requestAnimationFrame(() => {
        el.focus();
        const cursorStart = start + effectivePrefix.length;
        const cursorEnd = cursorStart + selected.length;
        el.setSelectionRange(cursorStart, cursorEnd);
      });
    },
    [onChange, value]
  );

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

  return (
    <div className="rounded-2xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 overflow-hidden shadow-xs">
      {/* Top Tabs + Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900/[0.03] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10">
        <div className="inline-flex rounded-xl p-0.5 bg-slate-900/5 dark:bg-white/10">
          <button
            type="button"
            onClick={() => setActiveMode('editor')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeMode === 'editor'
                ? 'tyyoj-glass text-pink-600 dark:text-pink-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            {t('editor.tab_editor')}
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeMode === 'preview'
                ? 'tyyoj-glass text-pink-600 dark:text-pink-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {t('editor.tab_preview')}
          </button>
        </div>

        {activeMode === 'editor' && (
          <div className="flex flex-wrap items-center gap-1">
            {TOOLBAR_ACTIONS.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => insertSnippet(act.prefix, act.suffix, act.fallbackText)}
                  title={act.label}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  {act.text ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">{act.text}</span>
                  ) : (
                    <Icon className="w-3.5 h-3.5" />
                  )}
                </button>
              );
            })}

            <span className="mx-1 h-4 w-px bg-slate-300/70 dark:bg-white/15" />

            {DIRECTIVE_TOOLBAR_ACTIONS.map((dact) => {
              const DIcon = dact.icon;
              const label = t(dact.labelKey);
              return (
                <button
                  key={dact.labelKey}
                  type="button"
                  data-directive-action={dact.labelKey}
                  onClick={() => insertSnippet(dact.prefix, dact.suffix, dact.fallbackText)}
                  title={label}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-pink-700 dark:text-pink-300 bg-pink-500/8 hover:bg-pink-500/18 border border-pink-500/20 transition cursor-pointer"
                >
                  <DIcon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}

            {canUploadMedia && (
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
                  title={t('editor.upload_image_title')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-pink-500/12 text-pink-600 dark:text-pink-400 hover:bg-pink-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3 h-3" />
                  {uploading ? '...' : t('editor.upload_image')}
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
          className="w-full p-4 bg-white/75 dark:bg-slate-900/75 font-mono text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none resize-y min-h-[240px]"
        />
      ) : (
        <div className="p-5 min-h-[240px] max-h-[520px] overflow-y-auto bg-white/75 dark:bg-slate-900/75">
          {value.trim() ? (
            <MathMarkdown content={value} showHiddenPreview={showHiddenPreview} />
          ) : (
            <p className="text-xs text-slate-400 italic">{t('editor.empty_preview')}</p>
          )}
        </div>
      )}
    </div>
  );
};
