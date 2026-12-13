import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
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
test('legacy dismissal prompts once, manual setup remains available, paired Macs stay quiet',t=>{
  const home=mkdtempSync(join(tmpdir(),'pwtest-'));
  t.after(()=>rmSync(home,{recursive:true,force:true}));
  const file=join(home,'.pixel-world-monitor');
  writeFileSync(file+'.dismissed','1');
  let prompts=0;
  const skip=()=>{prompts++;return 'skip'};
  setupMac(home,true,skip);
  setupMac(home,true,skip);
  assert.equal(prompts,1);
  assert.equal(existsSync(file),false);
  const steps=[code,'同意啟用'];
  setupMac(home,false,()=>steps.shift());
  assert.equal(readFileSync(file,'utf8'),code);
  rmSync(file+'.dismissed-v2');
  setupMac(home,true,skip);
  assert.equal(prompts,1);
});
