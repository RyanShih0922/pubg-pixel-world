import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeMonitor } from '../server/monitor.ts';

const code='example|pub|token';
const gift={viewerId:'hidden',displayName:'Alex',giftName:'Rose',quantity:11,coinValue:1};
test('disabled by default, no simulated events, discard on unpair',async()=>{
 const m=makeMonitor();
 let calls=0;
 const upload=async(_,opts)=>{calls++;assert.deepEqual(JSON.parse(opts.body).batch,[]);return {ok:true}};
 await m.flush(()=>({}),upload);
 assert.equal(calls,0);
 m.configure(code);
 m.record(gift,'ok');
 m.configure('');
 m.configure(code);
 m.record({...gift,simulated:true},'ok');
 await m.flush(()=>({}),upload);
 assert.equal(calls,1);
});
test('failed requests retry with stable ids, no raw identifiers',async()=>{
 const m=makeMonitor(), sent=[];
 m.configure(code);
 m.record(gift,'已計分',11,'black_mummy_01');
 for(let i=0;i<3;i++)await m.flush(()=>({live:true}),async(url,opts)=>{
   assert.equal(url,'https://example.supabase.co/rest/v1/rpc/pw_upload');
   assert.equal(opts.headers.apikey,'pub');
   assert(!opts.body.includes('hidden'));
   sent.push(JSON.parse(opts.body).batch);
   if(!i)throw Error('offline');
   return {ok:true};
 });
 assert.equal(sent[0][0].total,11);
 assert.deepEqual(sent[0],sent[1]);
 assert.equal(sent[2].length,0);
});
test('bounded queue and batches',async()=>{
 const m=makeMonitor();m.configure(code);
 for(let i=0;i<501;i++)m.record(gift,'等待結算');
 let body;
 await m.flush(()=>({}),async(_,opts)=>{body=JSON.parse(opts.body);return {ok:true}});
 assert.equal(body.snapshot.dropped,1);
 assert.equal(body.batch.length,50);
});
test('dashboard script parses',()=>{
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 new Function(html.split('<script>')[1].split('</script>')[0]);
});
