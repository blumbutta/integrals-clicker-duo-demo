// The storage pointer selects one complete party. Account switches write the new
// slot first and publish it last, so a failed copy can never become playable.
(() => {
  'use strict';
  if (window.CloudParty || /\/(?:training|prestige)\/entry\.html$/.test(location.pathname)) return;
  const gameKey = 'integrals.duomax.progress.v1';
  const lessonKey = 'integrals-clicker-duo-tutorial-v1';
  const appearance = 'mathclicker.duo.appearance.v1';
  const keys = [gameKey, lessonKey, appearance, appearance+'.seen', 'duo.avatar', 'integrals.duomax.resource-quantity.v1'];
  const prefix = 'integrals.duomax.cloud.v1.';
  const indexKey = prefix+'index', legacy = 'legacy';
  const authKey = 'integrals.duomax.leaderboard.v1';
  const account = name => typeof name === 'string' && /^[a-f0-9]{64}$/.test(name);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const nonnegative = n => Number.isFinite(n) && n >= 0;
  let storage, bound, frozen = false, wrapped;
  function index() {
    const raw = storage.getItem(indexKey);
    if (raw === null) return {owner:'', slots:{'':legacy}, alternatives:{}, receipts:{}};
    const m = JSON.parse(raw);
    if (!object(m) || (m.owner !== '' && !account(m.owner)) || !object(m.slots) || !m.slots[m.owner] ||
        !object(m.alternatives) || !object(m.receipts)) throw Error('Invalid party index');
    return m;
  }
  function physical(slot,key) { return slot===legacy ? key : prefix+'slot.'+slot+'.'+key; }
  function newSlot() {
    return Date.now().toString(36)+'-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(36)).join('-');
  }
  function current(m) { return !frozen && m.owner===bound.owner && m.slots[m.owner]===bound.slot; }
  function stale() { try { return !current(index()); } catch { return true; } }
  function read(slot) {
    if (!slot) return null;
    const values = {};
    for (const key of keys) {
      const value = storage.getItem(physical(slot,key));
      if (value !== null) values[key] = value;
    }
    const updatedAt = Number(storage.getItem(physical(slot,prefix+'date'))) || 0;
    return {version:1, updatedAt, values};
  }
  function valid(doc) {
    if (!object(doc) || doc.version!==1 || !Number.isSafeInteger(doc.updatedAt) || doc.updatedAt<0 || !object(doc.values)) return false;
    const values=doc.values;
    if (Object.keys(values).some(key=>!keys.includes(key) || typeof values[key]!=='string')) return false;
    try {
      if (JSON.stringify(doc).length>1024*1024) return false;
      const game = JSON.parse(values[gameKey]);
      if (!object(game) || game.version!==1 || ![game.balance,game.clicks,game.totalEarned].every(nonnegative)) return false;
      for (const field of ['counts','purchases','runPurchases','progress']) if (field in game && !object(game[field])) return false;
      for (const field of ['upgrades','discoveries','seen']) if (field in game && !Array.isArray(game[field])) return false;
      if (lessonKey in values && typeof JSON.parse(values[lessonKey])?.phase!=='string') return false;
      if (appearance in values && !object(JSON.parse(values[appearance]))) return false;
      if (appearance+'.seen' in values && !Array.isArray(JSON.parse(values[appearance+'.seen']))) return false;
      if ('duo.avatar' in values && !/^\d{1,2}$/.test(values['duo.avatar'])) return false;
      return true;
    } catch { return false; }
  }
  function summary(doc) {
    if (!valid(doc)) return null;
    const game=JSON.parse(doc.values[gameKey]), lesson=JSON.parse(doc.values[lessonKey] || 'null');
    const hasProgress = [game.balance,game.clicks,game.totalEarned,game.lifetimeEarned,game.prestigeLevel,game.highestPrestige,game.cosmicAscensions].some(n=>n>0) ||
      Object.values(game.counts||{}).some(n=>n>0) || !!game.upgrades?.length ||
      (lesson?.accepted===true && lesson.phase!=='invitation');
    return {updatedAt:doc.updatedAt, prestige:game.prestigeLevel||0, balance:game.balance, hasProgress};
  }
  // SHA-256 over the six ordered values. The synchronous switch and reload
  // can atomically store this receipt without copying a second full game into auth.
  const roundConstants = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rotate=(word,n)=>(word>>>n)|(word<<(32-n));
  function stamp(doc) {
    if(!valid(doc))return null;
    const bytes=new TextEncoder().encode(JSON.stringify(keys.map(key=>doc.values[key]??null)));
    const block=new Uint8Array(Math.ceil((bytes.length+9)/64)*64);
    block.set(bytes);block[bytes.length]=128;
    const view=new DataView(block.buffer);
    view.setUint32(block.length-4,bytes.length*8);
    const digest=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const words=new Uint32Array(64);
    for(let offset=0;offset<block.length;offset+=64){
      for(let i=0;i<16;i++)words[i]=view.getUint32(offset+i*4);
      for(let i=16;i<64;i++){
        const x=words[i-15],y=words[i-2];
        words[i]=words[i-16]+(rotate(x,7)^rotate(x,18)^(x>>>3))+words[i-7]+(rotate(y,17)^rotate(y,19)^(y>>>10));
      }
      let [a,b,c,d,e,f,g,h]=digest;
      for(let i=0;i<64;i++){
        const t1=(h+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+roundConstants[i]+words[i])>>>0;
        const t2=((rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
        h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      [a,b,c,d,e,f,g,h].forEach((value,i)=>{digest[i]+=value;});
    }
    return Array.from(digest,word=>word.toString(16).padStart(8,'0')).join('');
  }
  function snapshot() {
    try {
      if (window.localStorage!==wrapped || stale() || (window.Economy && !window.Economy.save())) return null;
      const doc=read(bound.slot); return valid(doc) ? doc : null;
    } catch { return null; }
  }
  function discard(slot) {
    if (!slot) return;
    for (const key of [...keys,prefix+'date']) storage.removeItem(physical(slot,key));
  }
  function stage(doc) {
    if (doc!==null && !valid(doc)) throw Error('Invalid party');
    const slot=newSlot();
    try {
      if (doc) {
        for (const key of keys) if (key in doc.values) storage.setItem(physical(slot,key),doc.values[key]);
        storage.setItem(physical(slot,prefix+'date'),String(doc.updatedAt));
      }
      return slot;
    } catch (e) { discard(slot); throw e; }
  }
  function writeIndex(m,oldRaw) {
    if (storage.getItem(indexKey)!==oldRaw) throw Error('Another tab changed the party');
    storage.setItem(indexKey,JSON.stringify(m));
  }
  function clearUnused(slots) {
    // Cleanup follows the atomic pointer write. An interruption leaves only
    // unreachable data. Never erase a slot another tab has since reactivated.
    try {
      const latest=index(), kept=new Set(Object.values(latest.slots));
      for(const versions of Object.values(latest.alternatives)){
        for(const slot of Object.values(versions))kept.add(slot);
      }
      for(const slot of new Set(slots))if(slot && !kept.has(slot))discard(slot);
    } catch {}
  }
  function stored(owner) {
    if (owner!=='' && !account(owner)) return null;
    try {const doc=read(index().slots[owner]);return valid(doc)?doc:null;} catch {return null;}
  }
  function alternatives(owner) {
    if(!account(owner))return [];
    try {return Object.values(index().alternatives[owner]||{}).reverse().map(read).filter(valid);}catch{return [];}
  }
  function alternative(owner,content) {
    if(!account(owner))return null;
    try{
      const versions=index().alternatives[owner]||{};
      const slot=content ? versions[content] : Object.values(versions).pop();
      const doc=read(slot);
      return valid(doc)?doc:null;
    } catch {return null;}
  }
  function change(owner,doc,receipt,adopt) {
    if ((owner!==''&&!account(owner)) || window.localStorage!==wrapped || stale()) return false;
    let staged;
    try {
      const active=snapshot();
      if (!active) return false;
      const oldRaw=storage.getItem(indexKey), m=index();
      if (!current(m) || (adopt && (owner==='' || (m.owner!=='' && m.owner!==owner)))) return false;
      if (adopt && m.owner===owner) return true;
      if (adopt) doc=active;
      if (doc!==null && !valid(doc)) return false;
      if (receipt && (!account(owner) || !Number.isSafeInteger(receipt.revision) || receipt.revision<=0 || !doc || receipt.stamp!==stamp(doc))) return false;
      const before=m.slots[owner], previous=read(before), versions=m.alternatives[owner]||{};
      const previousStamp=stamp(previous), nextStamp=stamp(doc);
      const oldGuest=m.slots[''], guestBackups=Object.values(m.alternatives['']||{});
      const same=previousStamp!==null && previousStamp===nextStamp;
      const next=same ? before : versions[nextStamp] || (staged=stage(doc));
      const removed=[before,versions[previousStamp],versions[nextStamp]];
      if (!same && owner && summary(previous)?.hasProgress && (adopt || previousStamp!==m.receipts[owner]?.stamp)) versions[previousStamp]=before;
      if(nextStamp)delete versions[nextStamp];
      if(owner)m.alternatives[owner]=versions;
      if(adopt){
        m.slots['']=newSlot();
        delete m.alternatives[''];
        removed.push(oldGuest,...guestBackups);
      }
      m.slots[owner]=next;
      m.owner=owner;
      if (receipt) m.receipts[owner]={revision:receipt.revision,stamp:receipt.stamp};
      writeIndex(m,oldRaw);
      bound={owner,slot:next};
      frozen=!adopt;
      clearUnused(removed);
      if (!adopt) location.reload();
      return true;
    } catch {if(staged)clearUnused([staged]);return false;}
  }
  function rememberAlternative(owner,doc) {
    if (!account(owner) || !valid(doc) || stale() || window.localStorage!==wrapped) return false;
    let staged;
    try {
      const oldRaw=storage.getItem(indexKey),m=index(),versions=m.alternatives[owner]||{};
      if (!current(m)) return false;
      const content=stamp(doc);
      if(versions[content])return true;
      versions[content]=staged=stage(doc);m.alternatives[owner]=versions;
      writeIndex(m,oldRaw);
      return true;
    } catch {if(staged)clearUnused([staged]);return false;}
  }
  function markSynced(owner,revision,content) {
    if (!account(owner)||!Number.isSafeInteger(revision)||revision<0||typeof content!=='string'||stale()) return false;
    try {
      const oldRaw=storage.getItem(indexKey),m=index();
      if(!current(m) || (m.receipts[owner]?.revision||0)>revision)return false;
      m.receipts[owner]={revision,stamp:content};writeIndex(m,oldRaw);return true;
    } catch {return false;}
  }
  function forgetSync(owner,expectedRevision) {
    try {
      const oldRaw=storage.getItem(indexKey),m=index();
      if (!current(m) || !account(owner) || !Number.isSafeInteger(expectedRevision) || m.receipts[owner]?.revision!==expectedRevision) return false;
      delete m.receipts[owner];writeIndex(m,oldRaw);return true;
    } catch {return false;}
  }
  function resetLocal(token) {
    try {
      const oldRaw=storage.getItem(indexKey),m=index();
      if(m.reset===token)return true;
      if(!current(m))return false;
      const owner=m.owner,removed=[m.slots[owner],...Object.values(m.alternatives[owner]||{})];
      delete m.slots[owner];delete m.alternatives[owner];delete m.receipts[owner];
      if(!m.slots[''])m.slots['']=newSlot();
      m.owner='';m.reset=token;
      writeIndex(m,oldRaw);frozen=true;
      clearUnused(removed);return true;
    } catch {return false;}
  }
  try {
    storage=window.localStorage;
    let m=index();
    // Recover an interrupted logout before the tutorial or economy is loaded.
    if(m.owner && !storage.getItem(authKey)){
      const oldRaw=storage.getItem(indexKey);
      m.owner='';if(!m.slots[''])m.slots['']=newSlot();writeIndex(m,oldRaw);
    }
    bound={owner:m.owner,slot:m.slots[m.owner]};
    function logicalKeys() {
      const names=[];
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);if(!key.startsWith(prefix)&&!keys.includes(key))names.push(key);
      }
      return names.concat(keys.filter(key=>wrapped.getItem(key)!==null));
    }
    function write(key,value) {
      key=String(key);
      const partyKey=keys.includes(key);
      if (partyKey && stale()) throw Error('Party changed in another tab');
      const name=partyKey?physical(bound.slot,key):key;
      if(value===storage.getItem(name))return;
      if(value===null)storage.removeItem(name);else storage.setItem(name,value);
      if(partyKey)try{storage.setItem(physical(bound.slot,prefix+'date'),String(Date.now()));}catch{}
    }
    wrapped={
      getItem(key){key=String(key);return storage.getItem(keys.includes(key)?physical(bound.slot,key):key);},
      setItem(key,value){write(key,String(value));},removeItem(key){write(key,null);},
      key(i){return logicalKeys()[i]??null;},get length(){return logicalKeys().length;},
      clear(){for(const key of logicalKeys())wrapped.removeItem(key);}
    };
    Object.defineProperty(window,'localStorage',{configurable:true,value:wrapped});
    window.addEventListener('storage',e=>{
      if(e.key===indexKey && stale() && !frozen){frozen=true;location.reload();}
    });
  } catch { return; }
  window.CloudParty=Object.freeze({
    owner:()=>bound.owner,manages:key=>keys.includes(key),stale,snapshot,stamp,summary,valid,
    stored,alternative,alternatives,rememberAlternative,
    activate:(owner,doc,receipt)=>change(owner,doc,receipt,false),claim:owner=>change(owner,null,null,true),
    synced(owner){try{return account(owner)?index().receipts[owner]||null:null;}catch{return null;}},
    markSynced,forgetSync,resetLocal
  });
})();
