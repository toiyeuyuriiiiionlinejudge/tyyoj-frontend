import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Globe,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { MartorMarkdownEditor } from './MartorMarkdownEditor';
import { SearchableUserMultiSelect, LookupUser } from './SearchableUserMultiSelect';
import { useI18n } from '../context/I18nContext';

interface QuotaGrantRow {
  id?: number;
  start_date: string;
  end_date: string;
  additional_problems: number;
  additional_storage_gb: number;
  _delete: boolean;
  _uid: string;
}

interface WpAdminOrganizationEditorProps {
  editSlug: string | null;
  token: string;
  onCancel: () => void;
  onSaved: (message: string, mode: 'close' | 'add_another' | 'continue', savedSlug?: string) => void;
  onDeleted: (slug: string) => void;
  onManageTranslations: (slug: string) => void;
}

function makeUid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const WpAdminOrganizationEditor: React.FC<WpAdminOrganizationEditorProps> = ({
  editSlug,
  token,
  onCancel,
  onSaved,
  onDeleted,
  onManageTranslations,
}) => {
  const { t } = useI18n();
  const isEditing = Boolean(editSlug);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [allUsers, setAllUsers] = useState<LookupUser[]>([]);

  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isUnlisted, setIsUnlisted] = useState(false);
  const [paidCredit, setPaidCredit] = useState<number>(0);
  const [consumedCredit, setConsumedCredit] = useState<number>(0);
  const [about, setAbout] = useState('');
  const [notice, setNotice] = useState('');
  const [logoOverrideImage, setLogoOverrideImage] = useState('');
  const [maxSizeInput, setMaxSizeInput] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [creationDate, setCreationDate] = useState('');
  const [administrators, setAdministrators] = useState<string[]>([]);
  const [quotaGrants, setQuotaGrants] = useState<QuotaGrantRow[]>([]);

  useEffect(() => {
    fetch('/api/v2/admin/users/lookup', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) setAllUsers(d.data);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!editSlug) {
      setSlug('');
      setName('');
      setShortName('');
      setIsOpen(false);
      setIsUnlisted(false);
      setPaidCredit(0);
      setConsumedCredit(0);
      setAbout('');
      setNotice('');
      setLogoOverrideImage('');
      setMaxSizeInput('');
      setAccessCode('');
      setCreationDate('');
      setAdministrators([]);
      setQuotaGrants([]);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    fetch(`/api/v2/admin/organizations/${editSlug}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) {
          const o = d.data;
          setSlug(o.slug || '');
          setName(o.name || '');
          setShortName(o.short_name || '');
          setIsOpen(Boolean(o.is_open));
          setIsUnlisted(Boolean(o.is_unlisted));
          setPaidCredit(Number(o.paid_credit ?? 0));
          setConsumedCredit(Number(o.current_consumed_credit ?? 0));
          setAbout(o.about || '');
          setNotice(o.notice || '');
          setLogoOverrideImage(o.logo_override_image || '');
          setMaxSizeInput(o.max_size != null ? String(o.max_size) : '');
          setAccessCode(o.access_code || '');
          setCreationDate(o.creation_date || o.created_at || '');
          setAdministrators(
            Array.isArray(o.administrators)
              ? o.administrators.map((a: any) => a.username)
              : []
          );
          setQuotaGrants(
            Array.isArray(o.quota_grants)
              ? o.quota_grants.map((g: any) => ({
                  id: g.id,
                  start_date: g.start_date || '',
                  end_date: g.end_date || '',
                  additional_problems: Number(g.additional_problems ?? 0),
                  additional_storage_gb: Number(g.additional_storage_gb ?? 0),
                  _delete: false,
                  _uid: makeUid(),
                }))
              : []
          );
        }
      })
      .catch(() => setErrorMsg('Failed to load organization details'))
      .finally(() => setLoading(false));
  }, [editSlug, token]);

  const submitOrg = async (mode: 'close' | 'add_another' | 'continue') => {
    setSaving(true);
    setErrorMsg(null);

    const trimmedMaxSize = maxSizeInput.trim();
    const maxSizeVal = trimmedMaxSize === '' ? null : Number(trimmedMaxSize);
    if (
      maxSizeVal !== null &&
      (!Number.isInteger(maxSizeVal) || maxSizeVal < 1)
    ) {
      setErrorMsg('Maximum size must be blank or a positive integer.');
      setSaving(false);
      return;
    }

    const activeGrants = quotaGrants
      .filter((g) => !g._delete)
      .map((g) => ({
        start_date: g.start_date,
        end_date: g.end_date,
        additional_problems: Number(g.additional_problems) || 0,
        additional_storage_gb: Number(g.additional_storage_gb) || 0,
      }));

    const payload = {
      slug: slug.trim(),
      name: name.trim(),
      short_name: shortName.trim(),
      is_open: isOpen,
      is_unlisted: isUnlisted,
      paid_credit: Number(paidCredit) || 0,
      about,
      notice,
      logo_override_image: logoOverrideImage.trim(),
      max_size: maxSizeVal,
      access_code: accessCode.trim(),
      administrators,
      quota_grants: activeGrants,
    };

    try {
      const url = isEditing
        ? `/api/v2/admin/organizations/${editSlug}`
        : '/api/v2/admin/organizations';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to save organization');
      } else {
        if (mode === 'add_another') {
          setSlug('');
          setName('');
          setShortName('');
          setIsOpen(false);
          setIsUnlisted(false);
          setPaidCredit(0);
          setConsumedCredit(0);
          setAbout('');
          setNotice('');
          setLogoOverrideImage('');
          setMaxSizeInput('');
          setAccessCode('');
          setCreationDate('');
          setAdministrators([]);
          setQuotaGrants([]);
        }
        onSaved(
          `Organization ${json.slug || slug} ${isEditing ? 'updated' : 'created'}`,
          mode,
          json.slug || slug
        );
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Network error while saving organization');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading organization form for <span className="font-mono font-bold">{editSlug}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('wpadmin.cancel')}
          </button>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-zinc-100">
            {isEditing ? `Change organization: ${editSlug}` : t('admin.add_org')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditing && editSlug && (
            <button
              type="button"
              onClick={() => onManageTranslations(editSlug)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              Manage Translations (VI / EN)
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('add_another')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
          >
            {t('orgs.save_add')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('continue')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold cursor-pointer"
          >
            {t('orgs.save_continue')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('close')}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {t('orgs.save')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-700 dark:text-rose-300 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="p-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-5 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Organization title *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Organization slug *</label>
            <input
              type="text"
              required
              disabled={isEditing}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 disabled:opacity-60 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.short_name')}</label>
            <input
              type="text"
              maxLength={32}
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="e.g. TYY"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
            />
            {t('orgs.is_open')}
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={isUnlisted}
              onChange={(e) => setIsUnlisted(e.target.checked)}
            />
            {t('orgs.is_unlisted')}
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.paid_credit')}</label>
            <input
              type="number"
              step="any"
              value={paidCredit}
              onChange={(e) => setPaidCredit(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.consumed_credit')}</label>
            <input
              type="text"
              readOnly
              value={consumedCredit}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.max_size')}</label>
            <input
              type="number"
              min={1}
              value={maxSizeInput}
              onChange={(e) => setMaxSizeInput(e.target.value)}
              placeholder="Unlimited"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.logo_override')}</label>
            <input
              type="text"
              value={logoOverrideImage}
              onChange={(e) => setLogoOverrideImage(e.target.value)}
              placeholder="https://... or /media/logo.webp"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Access code</label>
            <input
              type="text"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.creation_date')}</label>
            <input
              type="text"
              readOnly
              value={creationDate ? new Date(creationDate).toLocaleString() : 'Set on save'}
              className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Organization description</label>
          <MartorMarkdownEditor
            value={about}
            onChange={setAbout}
            placeholder="Write organization description..."
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">{t('orgs.notice')}</label>
          <MartorMarkdownEditor
            value={notice}
            onChange={setNotice}
            rows={6}
            placeholder="Organization notice banner..."
          />
        </div>

        <SearchableUserMultiSelect
          label={t('orgs.administrators')}
          selected={administrators}
          availableUsers={allUsers}
          onChange={setAdministrators}
        />

        {/* QUOTA GRANTS Inline Table */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {t('orgs.quota_grants')}
            </h3>
            <button
              type="button"
              onClick={() =>
                setQuotaGrants((prev) => [
                  ...prev,
                  {
                    start_date: new Date().toISOString().slice(0, 10),
                    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                    additional_problems: 10,
                    additional_storage_gb: 1.0,
                    _delete: false,
                    _uid: makeUid(),
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('orgs.add_quota_grant')}
            </button>
          </div>

          {quotaGrants.length === 0 ? (
            <div className="text-xs text-slate-400 italic py-2">
              No quota grants configured.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-950 font-semibold border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-2.5">{t('orgs.start_date')}</th>
                    <th className="p-2.5">{t('orgs.end_date')}</th>
                    <th className="p-2.5">{t('orgs.add_problems')}</th>
                    <th className="p-2.5">{t('orgs.add_storage')}</th>
                    <th className="p-2.5 text-center">Delete?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {quotaGrants.map((g, idx) => (
                    <tr key={g._uid} className={g._delete ? 'opacity-50 bg-rose-500/5' : ''}>
                      <td className="p-2">
                        <input
                          type="date"
                          required
                          value={g.start_date}
                          onChange={(e) => {
                            const next = [...quotaGrants];
                            next[idx] = { ...next[idx], start_date: e.target.value };
                            setQuotaGrants(next);
                          }}
                          className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="date"
                          required
                          value={g.end_date}
                          onChange={(e) => {
                            const next = [...quotaGrants];
                            next[idx] = { ...next[idx], end_date: e.target.value };
                            setQuotaGrants(next);
                          }}
                          className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          value={g.additional_problems}
                          onChange={(e) => {
                            const next = [...quotaGrants];
                            next[idx] = {
                              ...next[idx],
                              additional_problems: Number(e.target.value) || 0,
                            };
                            setQuotaGrants(next);
                          }}
                          className="w-24 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="any"
                          value={g.additional_storage_gb}
                          onChange={(e) => {
                            const next = [...quotaGrants];
                            next[idx] = {
                              ...next[idx],
                              additional_storage_gb: Number(e.target.value) || 0,
                            };
                            setQuotaGrants(next);
                          }}
                          className="w-24 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1 text-xs font-mono"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={g._delete}
                          onChange={(e) => {
                            const next = [...quotaGrants];
                            next[idx] = { ...next[idx], _delete: e.target.checked };
                            setQuotaGrants(next);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {isEditing && editSlug && (
          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 flex justify-between items-center">
            <button
              type="button"
              onClick={async () => {
                if (!confirm(`Delete organization ${editSlug}?`)) return;
                const res = await fetch(`/api/v2/admin/organizations/${editSlug}`, {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (res.ok) {
                  onDeleted(editSlug);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Delete Organization
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
