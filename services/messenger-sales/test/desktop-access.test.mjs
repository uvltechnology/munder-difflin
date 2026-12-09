import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SalesStore } from '../src/store.mjs';
const mod=await import('../src/desktop-access.mjs').catch(()=>({}));
test('pairing codes are single use, tokens are scoped, expiring, revocable and stored as hashes',t=>{
  assert.equal(typeof mod.DesktopAccess,'function');const dir=mkdtempSync(join(tmpdir(),'sales-pair-'));const s=new SalesStore(join(dir,'db'));t.after(()=>{s.close();rmSync(dir,{recursive:true,force:true});});
  let now=1000;const a=new mod.DesktopAccess(s,()=>now);const pair=a.issuePair({label:'Office',roles:['inquiries','quotes','booking']});
  const token=a.redeem(pair.code);assert.throws(()=>a.redeem(pair.code),/invalid|expired/i);
  assert.equal(a.authorize(token.token,'sales:read','inquiries').label,'Office');
  assert.throws(()=>a.authorize(token.token,'marketing:approve'),/scope/i);
  assert.doesNotMatch(JSON.stringify(s.db.prepare('SELECT * FROM desktop_devices').all()),new RegExp(token.token));
  a.revoke(token.deviceId);assert.throws(()=>a.authorize(token.token,'sales:read'),/invalid|revoked/i);
  const expired=a.issuePair({label:'Expired',roles:['inquiries']});now+=300001;assert.throws(()=>a.redeem(expired.code),/invalid|expired/i);
  const narrow=a.redeem(a.issuePair({label:'Narrow',roles:['quotes']}).code);assert.throws(()=>a.authorize(narrow.token,'sales:read','inquiries'),/role/i);
  now+=31*86400000;assert.throws(()=>a.authorize(narrow.token,'sales:read'),/invalid|expired/i);
});
