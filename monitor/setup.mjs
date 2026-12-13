import { homedir } from 'node:os';
import { join } from 'node:path';
import { writeFileSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
const file = join(homedir(), '.pixel-world-monitor');
const cli = createInterface({input:process.stdin,output:process.stdout});
console.log('遠端唯讀監控｜啟用後，程式運行期間會向開發者上傳連線狀態、角色門檻、觀眾暱稱、點數、角色和送禮紀錄。雲端保留約七天。');
console.log('只使用信任的開發者提供的配對碼。請勿在直播畫面顯示。');
const code = (await cli.question('輸入配對碼，或輸入 OFF 停用，直接 Enter 取消：')).trim();
if(code==='OFF'){
 rmSync(file,{force:true});
 console.log('已停用，下次同步前生效。');
}else if(/^[a-z0-9]{20}\|sb_publishable_[\w-]+\|[a-f0-9-]{72}$/.test(code)){
 if(await cli.question('上傳至 '+code.split('|')[0]+'.supabase.co，輸入 YES 同意：')==='YES'){
  writeFileSync(file,code,{mode:0o600});
  console.log('已啟用，請使用 start.bat 啟動。');
 }
}else if(code) console.log('配對碼格式錯誤，未變更。');
cli.close();
