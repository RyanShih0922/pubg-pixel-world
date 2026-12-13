import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { GiftEventInput } from '../src/gifts/types.ts';

const file = join(homedir(), '.pixel-world-monitor');
function config() {
  try {
    const code = readFileSync(file,'utf8').trim();
    return /^[a-z0-9]{20}\|sb_publishable_[\w-]+\|[a-f0-9-]{72}$/.test(code) ? code : '';
  } catch { return ''; }
}

export function makeMonitor() {
  let key = '';
  let pending: object[] = [];
  let busy = false;
  let dropped = 0;
  let failed = false;
  function record(g: GiftEventInput & {simulated?: boolean}, status: string, total?: number, role?: string|null) {
    if (!key || g.simulated) return;
    if (pending.length >= 500) { pending.shift(); dropped++; }
    pending.push({
      id:randomUUID(), at:Date.now(), name:(g.displayName === g.viewerId ? g.username || '—' : g.displayName || g.username || '—').slice(0,64),
      gift:g.giftName?.slice(0,80), qty:g.quantity, unit:g.coinValue, status,total,role:role?.slice(0,64)
    });
  }
  function configure(code: string) {
    if (code !== key) { pending=[]; dropped=0; key=code; failed=false; }
  }
  async function flush(state:()=>object, request=fetch) {
    if (busy || !key) return;
    busy=true;
    const [ref,pub,token]=key.split('|');
    const batch=pending.slice(0,50);
    try {
      const response=await request('https://'+ref+'.supabase.co/rest/v1/rpc/pw_upload',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
        headers:{apikey:pub,'Content-Type':'application/json'},
        body:JSON.stringify({token,snapshot:{...state(),dropped},batch})
      });
      if (!response.ok) throw Error();
      pending=pending.filter(e=>!batch.includes(e));
      if(failed) console.log('[Monitor] 同步已恢復');
      failed=false;
    } catch {
      if(!failed) console.warn('[Monitor] 同步失敗，將自動重試');
      failed=true;
    } finally { busy=false; }
  }
  function start(state:()=>object) {
    const code=config();
    if (!code) return;
    configure(code);
    console.log('[Monitor] 已啟用遠端唯讀監控，執行 Monitor-Setup.bat 輸入 OFF 可停用');
    const timer=setInterval(()=>{
      if(config()!==code){ configure(''); clearInterval(timer); return; }
      void flush(state);
    },5000);
    timer.unref();
  }
  return {start,record,configure,flush};
}
export const monitor=makeMonitor();
