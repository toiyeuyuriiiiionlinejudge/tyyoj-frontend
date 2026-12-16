import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '../context/useI18n';
import {confirmRename, conflictMessage} from '../utils/shortnames';
import { Shortname } from './Shortname';
import { queryClient } from '../utils/realtime';

type Group = { id?: number; name:string; shortname:string; description:string; problem_count?:number };
const blank:Group = { name:'', shortname:'', description:'' };
export default function ProblemGroups({token}:{token:string}) {
  const {lang}=useI18n();
  const vi=lang==='vi';
  const [groups,setGroups]=useState<Group[]>([]);
  const [draft,setDraft]=useState(blank);
  const [status,setStatus]=useState('');
  const [saving,setSaving]=useState(false);
  const old=groups.find(g=>g.id===draft.id);
  const url='/api/v2/admin/problem-groups';
  const refresh=useCallback(async()=>{
    const res=await fetch(url,{headers:{Authorization:'Bearer '+token}});
    if(res.ok)setGroups((await res.json()).data);
  },[token]);
  useEffect(()=>{void Promise.resolve().then(refresh);},[refresh]);
  return <details className="tyyoj-glass p-4 rounded-2xl">
    <summary className="cursor-pointer font-semibold">{vi?'Nhóm bài tập':'Problem groups'}</summary>
    <form className="grid gap-3 mt-4 sm:grid-cols-2" onSubmit={async e=>{
      e.preventDefault();
      if(saving || !confirmRename(old?.shortname,draft.shortname,vi))return;
      setSaving(true);
      try {
        const res=await fetch(url+(old?'/'+old.id:''),{method:old?'PUT':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...draft,expected_shortname:old?.shortname})});
        if(res.status===409){setStatus(conflictMessage(vi));return;}
        if(!res.ok)throw Error();
        await refresh();
        setDraft(blank);
        setStatus(vi?'Đã lưu nhóm':'Group saved');
        void queryClient.invalidateQueries();
      } catch {setStatus(vi?'Không lưu được nhóm':'Could not save group');} finally{setSaving(false);}
    }}>
      <select aria-label={vi?'Chọn nhóm':'Select group'} className="tyyoj-input" value={draft.id??''} onChange={e=>{setDraft(groups.find(g=>g.id===Number(e.target.value))??blank);setStatus('');}}>
        <option value="">{vi?'Thêm nhóm':'Add group'}</option>
        {groups.map(g=><option value={g.id} key={g.id}>{g.name} ({g.problem_count})</option>)}
      </select>
      <label>{vi?'Tên nhóm':'Group name'}<input className="tyyoj-input w-full" required maxLength={128} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label>URL<input className="tyyoj-input w-full" required maxLength={100} pattern="[a-z0-9][a-z0-9_\-]*" value={draft.shortname} onChange={e=>setDraft({...draft,shortname:e.target.value.toLowerCase()})}/>
        <Shortname prefix="/problems?group=" value={draft.shortname} original={old?.shortname}/></label>
      <label>{vi?'Mô tả':'Description'}<textarea className="tyyoj-input w-full" value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
      <button disabled={saving} className="tyyoj-btn-primary">{vi?'Lưu nhóm':'Save group'}</button>
      <span role="status">{status}</span>
    </form>
  </details>;
}
