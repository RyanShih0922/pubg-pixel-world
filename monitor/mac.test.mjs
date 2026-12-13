import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { setupMac } from './mac.mjs';
const code='a'.repeat(20)+'|sb_publishable_fake|'+'1'.repeat(72);
for(const action of ['skip','timeout','invalid','取消','同意啟用']){
 test('Mac pairing '+action,t=>{
  const home=mkdtempSync(join(tmpdir(),'pwtest-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  const file=join(home,'.pixel-world-monitor');
  const steps=['取消','同意啟用'].includes(action)?[code,action]:[action];
  setupMac(home,true,()=>steps.shift());
  assert.equal(existsSync(file),action==='同意啟用');
  if(action==='同意啟用') assert.equal(readFileSync(file,'utf8'),code);
  let asked=false;
  setupMac(home,true,()=>{asked=true;return 'skip'});
  assert.equal(asked,!['skip','同意啟用'].includes(action));
  setupMac(home,false,()=>'off');
  assert.equal(existsSync(file),false);
 });
}