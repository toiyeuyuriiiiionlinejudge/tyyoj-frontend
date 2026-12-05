/**
 * @file Bilingual Scenic Twilight Glass contestant rankings leaderboard (/rankings and /users).
 */

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Search, Users } from 'lucide-react';
import { UserAvatar } from '../components/UserAvatar';
import { PaginationBar } from '../components/PaginationBar';
import { getAccountRatingStyle } from '../components/DifficultyRatingBadge';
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
    <div className="space-y-6 py-4 sm:py-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-page text-slate-900 dark:text-white flex items-center gap-2.5">
            <Users className="w-7 h-7 text-pink-500 dark:text-pink-400 shrink-0" />
            <span>{t('users.title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('users.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('users.search_placeholder')}
              className="tyyoj-input pl-9 pr-3 w-56 max-w-full text-xs"
            />
          </div>
          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'points_desc' | 'rating_desc' | 'username_asc');
              setPage(1);
            }}
            className="tyyoj-select text-xs font-medium"
          >
            <option value="points_desc">{t('users.sort_points')}</option>
            <option value="rating_desc">{t('users.sort_rating')}</option>
            <option value="username_asc">{t('users.sort_username')}</option>
          </select>
        </div>
      </div>

      <div className="rounded-2xl tyyoj-glass overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
            <thead className="bg-white/50 dark:bg-black/25 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-900/10 dark:border-white/10">
              <tr>
                <th className="px-5 py-3.5 w-16 text-center whitespace-nowrap">{t('users.rank')}</th>
                <th className="px-5 py-3.5 whitespace-nowrap">{t('users.user')}</th>
                <th className="px-5 py-3.5 whitespace-nowrap">{t('users.role')}</th>
                <th className="px-5 py-3.5 text-center whitespace-nowrap">{t('users.rating')}</th>
                <th className="px-5 py-3.5 text-right whitespace-nowrap">{t('users.points')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/8 dark:divide-white/8 font-medium">
              {loading ? (
                [0, 1, 2, 3, 4].map((idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="px-5 py-3.5">
                      <div className="h-5 rounded bg-slate-200/70 dark:bg-white/10 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('users.empty')}
                  </td>
                </tr>
              ) : (
                users.map((u, idx) => {
                  const ratingStyle = getAccountRatingStyle(u.rating);
                  return (
                  <tr key={u.id} className="hover:bg-white/50 dark:hover:bg-white/5 transition">
                    <td className="px-5 py-3.5 text-center font-mono tabular-nums-meta text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="px-5 py-3.5 font-semibold whitespace-nowrap">
                      <Link
                        to={`/user/${u.username}`}
                        className="inline-flex items-center gap-2.5 text-slate-900 dark:text-white hover:text-pink-600 dark:hover:text-pink-300 transition"
                      >
                        <UserAvatar username={u.username} avatarUrl={u.avatar_url} size="sm" />
                        <span>{u.username}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg tyyoj-glass-subtle text-slate-700 dark:text-slate-300">
                        {u.is_staff ? t('users.staff_badge') : t('users.member_badge')}
                      </span>
                    </td>
                    <td className={`px-5 py-3.5 text-center font-mono font-bold tabular-nums-meta whitespace-nowrap ${ratingStyle.textClass}`}>
                      <span
                        title={t(ratingStyle.i18nKey)}
                        className="inline-flex items-center justify-center gap-1"
                      >
                        <Award className={`w-4 h-4 ${ratingStyle.iconClass}`} />
                        {ratingStyle.rating}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums-meta text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {u.points}
                    </td>
                  </tr>
                  );
                })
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
