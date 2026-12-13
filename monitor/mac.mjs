import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const prompt = `
set answer to display dialog "Pixel World 遠端唯讀監控（選用）" & return & return & "程式運行期間（含未開播時）會向開發者傳送連線狀態、角色門檻、觀眾暱稱、點數、角色和送禮紀錄，保留約七天。" & return & return & "只貼上你信任的開發者提供的配對碼，按略過後可雙擊 Monitor-Setup.command 重新配對。" default answer "" with hidden answer buttons {"略過", "停用", "下一步"} default button "下一步" giving up after 60
if gave up of answer then return "timeout"
if button returned of answer is "略過" then return "skip"
if button returned of answer is "停用" then return "off"
return text returned of answer
`;
function dialog(script) {
  return execFileSync('/usr/bin/osascript', ['-'], {
    input:script, encoding:'utf8', timeout:65000, stdio:['pipe','pipe','ignore']
  }).trim();
}
export function setupMac(home, first, ask) {
  const file=join(home,'.pixel-world-monitor');
  const seen=file+'.dismissed-v2';
  if(first && (existsSync(file)||existsSync(seen))) return;
  const code=ask(prompt);
  if(code==='timeout') return;
  if(code==='skip'||code==='off'){
    if(code==='off') rmSync(file,{force:true});
    writeFileSync(seen,'1',{mode:0o600});
    return;
  }
  if(!/^[a-z0-9]{20}\|sb_publishable_[\w-]+\|[a-f0-9-]{72}$/.test(code)){
    ask('display dialog "配對碼格式錯誤，設定未變更。請雙擊 Monitor-Setup.command 再試。" buttons {"好"} giving up after 6');
    return;
  }
  const ref=code.split('|')[0];
  if(ask('set resultDialog to display dialog "同意將上述資料傳至 '+ref+'.supabase.co？" buttons {"取消", "同意啟用"} default button "取消" giving up after 60\nif gave up of resultDialog then return "timeout"\nreturn button returned of resultDialog')!=='同意啟用') return;
  const tmp=file+'.'+randomUUID();
  try {
    writeFileSync(tmp,code,{mode:0o600,flag:'wx'});
    renameSync(tmp,file);
  } finally { rmSync(tmp,{force:true}); }
  console.log('[Monitor] 已儲存配對設定，下次服務啟動時生效。');
}
if(process.platform==='darwin' && process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try { setupMac(homedir(),process.argv.includes('--first'),dialog); }
  catch { console.warn('[Monitor] 未完成設定，略過監控設定步驟。'); }
}