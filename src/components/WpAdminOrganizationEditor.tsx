import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from '../components/Shortname';
/**
 * @file Full admin organization editor for metadata, quotas, tags, and member/admin roles.
 */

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
import { useI18n } from '../context/useI18n';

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
  const { t, lang } = useI18n();
  const [identity,setIdentity]=useState<{id:number;uid?:string}>();
  const isEditing = Boolean(editSlug);

  const [loading, setLoading] = useState(Boolean(editSlug));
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
    if (!editSlug) return;
    let active = true;

    fetch(`/api/v2/admin/organizations/${editSlug}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d.data) return;
        const o = d.data;
            setIdentity(o);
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
            ? o.administrators.map((a: { username: string }) => a.username)
            : []
        );
        setQuotaGrants(
          Array.isArray(o.quota_grants)
            ? o.quota_grants.map((g: Partial<QuotaGrantRow>) => ({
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
      })
      .catch(() => {
        if (active) setErrorMsg('Failed to load organization details');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [editSlug, token]);

  const submitOrg = async (mode: 'close' | 'add_another' | 'continue') => {
    if(!confirmRename(editSlug,slug,lang==='vi'))return;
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
        expected_id:isEditing?identity?.id:undefined,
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
      const json = await res.json().catch(()=>({}));
      if(res.status===409){setErrorMsg(conflictMessage(lang==='vi'));return};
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
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error while saving organization');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="tyyoj-glass rounded-2xl p-8 text-center text-sm text-slate-600 dark:text-slate-300">
        {t('admin.loading_workspace')} <span className="font-mono font-bold">{editSlug}</span>...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="sticky top-14 z-20 tyyoj-glass-header flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            className="tyyoj-btn-secondary inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('wpadmin.cancel')}
          </button>
          <h2 className="font-display text-base sm:text-lg font-medium text-slate-900 dark:text-white truncate">
            {isEditing ? `${t('orgs.edit_org')}: ${editSlug}` : t('admin.add_org')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditing && editSlug && (
            <button
              type="button"
              onClick={() => onManageTranslations(editSlug)}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {t('admin.title_translations')}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('add_another')}
            className="tyyoj-btn-secondary px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            {t('orgs.save_add')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('continue')}
            className="tyyoj-btn-secondary px-3.5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            {t('orgs.save_continue')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitOrg('close')}
            className="tyyoj-btn-primary inline-flex items-center gap-1.5 px-5 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer"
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

      <div className="p-6 rounded-2xl tyyoj-glass space-y-5 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Organization title *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Organization slug *</label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-slate-900/[0.03] dark:bg-white/[0.03] disabled:opacity-60 px-3 py-2 text-xs font-mono"
            />
<Shortname prefix="/organization/" original={editSlug} value={slug} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.short_name')}</label>
            <input
              type="text"
              maxLength={32}
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="e.g. TYY"
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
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
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.consumed_credit')}</label>
            <input
              type="text"
              readOnly
              value={consumedCredit}
              className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-500"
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
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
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
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Access code</label>
            <input
              type="text"
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              className="w-full rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">{t('orgs.creation_date')}</label>
            <input
              type="text"
              readOnly
              value={creationDate ? new Date(creationDate).toLocaleString() : 'Set on save'}
              className="w-full rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-slate-500"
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
        <div className="space-y-3 pt-2 border-t border-slate-900/10 dark:border-white/10">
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
            <div className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
              {t('wpadmin.no_quota_grants')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-900/10 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.03] font-semibold border-b border-slate-900/10 dark:border-white/10">
                  <tr>
                    <th className="p-2.5">{t('orgs.start_date')}</th>
                    <th className="p-2.5">{t('orgs.end_date')}</th>
                    <th className="p-2.5">{t('orgs.add_problems')}</th>
                    <th className="p-2.5">{t('orgs.add_storage')}</th>
                    <th className="p-2.5 text-center">Delete?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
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
                          className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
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
                          className="rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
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
                          className="w-24 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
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
                          className="w-24 rounded-lg border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 px-2 py-1 text-xs font-mono"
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
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/10 flex justify-between items-center">
            <button
              type="button"
              onClick={async () => {
                if (!confirm(`${t('admin.confirm_delete_org')} ${editSlug}?`)) return;
                const res = await fetch(`/api/v2/admin/organizations/${editSlug}`, {
                  method: 'DELETE',
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (res.ok) {
                  onDeleted(editSlug);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg border border-rose-500/35 bg-rose-500/12 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {t('admin.delete_org_btn')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
