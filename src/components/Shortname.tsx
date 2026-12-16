import { useState } from 'react';
import { Copy } from 'lucide-react';
import { useI18n } from '../context/useI18n';

export function Shortname({ prefix, original, value, uid }: {
  prefix: string; original?: string | null; value: string; uid?: string;
}) {
  const { lang } = useI18n();
  const vi = lang === 'vi';
  const [copied, setCopied] = useState(false);
  const name = value.trim();
  const max = prefix === '/blog/' ? 140 : prefix === '/problem/' || prefix === '/contest/' ? 50 : 100;
  const invalid = name.length > max || !/^[a-zA-Z0-9_-]+$/.test(name) || (prefix === '/blog/' && /^\d+$/.test(name));
  return <div className="mt-2 text-xs space-y-1 break-all">
    <div className="font-mono text-sky-700 dark:text-sky-300">{prefix}{encodeURIComponent(name)}</div>
    {invalid && <span role="alert">{vi ? 'Dùng chữ cái không dấu, số, _ hoặc -' : 'Use letters, digits, _ or -'} (1–{max})</span>}
    {original && original !== name && <p className="text-amber-800 dark:text-amber-300">{vi ? 'Liên kết cũ sẽ ngừng hoạt động.' : 'Previous links will stop working.'}</p>}
    {uid && <div className="flex gap-1 items-center border-t border-slate-500/20 pt-2">
      <label className="flex flex-1 gap-2 min-w-0">UID<input className="w-full min-w-0 font-mono bg-transparent" readOnly value={uid}/></label>
      <button type="button" className="inline-flex gap-1" onClick={() => void navigator.clipboard.writeText(uid).then(() => setCopied(true))}>
        <Copy size={14}/>{copied ? (vi ? 'Đã chép' : 'Copied') : (vi ? 'Sao chép' : 'Copy')}
      </button>
    </div>}
  </div>;
}
