/**
 * @file Bilingual global contestant rankings leaderboard (/rankings and /users)
 * with debounced search, sort selector, skeletons, and cursor-friendly pagination.
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Search, Users } from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { PaginationBar } from '../components/PaginationBar';
import { useI18n } from '../context/useI18n';
import { useDebounce } from '../hooks/useDebounce';

interface UserItem {
  id: number;
  username: string;
  avatar_url?: string;
  display_rank: string;
  points: number;
  rating: number;
  is_staff?: boolean;
}

const PAGE_SIZE = 25;

/**
 * Paginated global user leaderboard supporting Vietnamese & English UI and debounced search.
 */
export const UsersView: React.FC = () => {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [sortOrder, setSortOrder] = useState<'points_desc' | 'rating_desc' | 'username_asc'>('points_desc');
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const requestKey = `${page}:${sortOrder}:${debouncedSearch}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      order_by: sortOrder,
    });
    if (debouncedSearch) qs.set('search', debouncedSearch);

    fetch(`/api/v2/users?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setUsers(Array.isArray(d?.data) ? d.data : []);
        setHasNext(Boolean(d?.has_next));
      })
      .catch(() => {
        if (active) {
          setUsers([]);
          setHasNext(false);
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [page, sortOrder, debouncedSearch, requestKey]);

  return (
    <div className="space-y-5 py-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-rose-500" />
            {t('users.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('users.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('users.search_placeholder')}
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-rose-500 w-56 max-w-full"
            />
          </div>
          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'points_desc' | 'rating_desc' | 'username_asc');
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-rose-500"
          >
            <option value="points_desc">{t('users.sort_points')}</option>
            <option value="rating_desc">{t('users.sort_rating')}</option>
            <option value="username_asc">{t('users.sort_username')}</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-50 dark:bg-slate-900/80 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-5 py-3.5 w-16 text-center whitespace-nowrap">{t('users.rank')}</th>
                <th className="px-5 py-3.5 whitespace-nowrap">{t('users.user')}</th>
                <th className="px-5 py-3.5 whitespace-nowrap">{t('users.role')}</th>
                <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('users.rating')}</th>
                <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('users.points')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 font-medium">
              {loading ? (
                [0, 1, 2, 3, 4].map((idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="px-5 py-3.5">
                      <div className="h-5 rounded bg-slate-100 dark:bg-zinc-800/70 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                    {t('users.empty')}
                  </td>
                </tr>
              ) : (
                users.map((u, idx) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="px-5 py-3.5 text-center font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                      <Link
                        to={`/user/${u.username}`}
                        className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 transition"
                      >
                        <UserAvatar username={u.username} avatarUrl={u.avatar_url} size="sm" />
                        <span>{u.username}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {u.is_staff ? t('users.staff_badge') : t('users.member_badge')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      <span className="inline-flex items-center justify-center gap-1">
                        <Award className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                        {u.rating}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {u.points}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationBar
        page={page}
        hasNext={hasNext}
        onPageChange={setPage}
        prevLabel={t('pagination.prev')}
        nextLabel={t('pagination.next')}
      />
    </div>
  );
};
