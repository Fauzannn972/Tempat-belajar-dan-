'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=p=>(p||'x')+Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
const today=()=>new Date().toISOString().slice(0,10);

const DBN='cendekialab', DBV=1; let db;
function openDB(){return new Promise((res,rej)=>{
  const r=indexedDB.open(DBN,DBV);
  r.onupgradeneeded=e=>{const d=e.target.result;
    ['syll','packs','prog','scores','glob'].forEach(s=>{if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:'id'})});
  };
  r.onsuccess=e=>{db=e.target.result;res()};
  r.onerror=e=>rej(e);
});}
const tx=(s,m='readonly')=>db.transaction(s,m).objectStore(s);
const pget=(s,id)=>new Promise((res,rej)=>{const r=tx(s).get(id);r.onsuccess=()=>res(r.result);r.onerror=rej});
const pput=(s,v)=>new Promise((res,rej)=>{const r=tx(s,'readwrite').put(v);r.onsuccess=()=>res();r.onerror=rej});
const pall=s=>new Promise((res,rej)=>{const r=tx(s).getAll();r.onsuccess=()=>res(r.result);r.onerror=rej});

const S={view:'home',lvl:localStorage.getItem('lvl')||'SD',subId:null,tab:'materi',
  tryout:null,quiet:localStorage.getItem('quiet')==='1',aiKey:localStorage.getItem('aiKey')||'',
  noteOpen:false,quiz:null,qf:{q:'',lvl:'',subj:'',status:''},lastSub:localStorage.getItem('lastSub')||null};
const D={syll:[],packs:{},prog:{},scores:[],glob:{}};

async function load(){
  D.syll=await pall('syll');
  (await pall('packs')).forEach(p=>D.packs[p.id]=p);
  (await pall('prog')).forEach(p=>D.prog[p.id]=p);
  D.scores=await pall('scores');
  (await pall('glob')).forEach(x=>D.glob[x.id]=x);
  if(!D.syll.length && !Object.keys(D.packs).length && !localStorage.getItem('seeded')){
    await seed(); localStorage.setItem('seeded','1');
    D.syll=await pall('syll'); (await pall('packs')).forEach(p=>D.packs[p.id]=p);
  }
}
async function seed(){
  for(const s of SEED.syll) await importOne(s);
  for(const p of SEED.packs) await importOne(p);
}

const LEVELS=['SD','SMP','SMA','KULIAH'];
function subjList(lvl){return D.syll.filter(s=>s.lvl===lvl)}
function allSubs(){const o=[];D.syll.forEach(s=>s.chs.forEach(c=>c.subs.forEach(([id,title])=>
  o.push({id,title,lvl:s.lvl,grd:s.grd,subj:s.subj,ch:c.ch}))));return o;}
function subInfo(id){return allSubs().find(x=>x.id===id)}
function getProg(id){return D.prog[id]||{id,status:'todo',bm:false,note:''}}
async function setProg(id,patch){const cur=getProg(id);const n={...cur,...patch,id,ts:Date.now()};D.prog[id]=n;await pput('prog',n);}

function inlineMd(s){
  return s.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
          .replace(/\*(.+?)\*/g,'<em>$1</em>')
          .replace(/`([^`]+)`/g,'<code>$1</code>');
}
function md(t){
  if(!t)return '';
  const lines=String(t).split('\n'); const out=[]; let list=false; let code=false; const buf=[];
  for(const line of lines){
    if(line.trim().startsWith('```')){code=!code; if(!code){out.push('<pre><code>'+esc(buf.join('\n'))+'</code></pre>');buf.length=0;} continue;}
    if(code){buf.push(line);continue;}
    if(/^### /.test(line)){out.push('<h3>'+esc(line.slice(4))+'</h3>');continue;}
    if(/^## /.test(line)){out.push('<h2>'+esc(line.slice(3))+'</h2>');continue;}
    if(/^# /.test(line)){out.push('<h1>'+esc(line.slice(2))+'</h1>');continue;}
    if(/^[-*] /.test(line)){if(list==='ol'){out.push('</ol>');list=false;} if(!list){out.push('<ul>');list='ul';}
      out.push('<li>'+inlineMd(esc(line.slice(2)))+'</li>');continue;}
    if(/^\d+\. /.test(line)){if(list==='ul'){out.push('</ul>');list=false;} if(!list){out.push('<ol>');list='ol';}
      out.push('<li>'+inlineMd(esc(line.replace(/^\d+\. /,'')))+'</li>');continue;}
    if(list){out.push(list==='ul'?'</ul>':'</ol>');list=false;}
    if(!line.trim()){continue;}
    out.push('<p>'+inlineMd(esc(line))+'</p>');
  }
  if(list)out.push(list==='ul'?'</ul>':'</ol>');
  return out.join('');
}

function sidebar(){
  const items=[['home','🏠','Beranda'],['map','📚','Pelajaran & Peta'],['modules','📖','Modul & Rangkuman'],
    ['tryout','📝','Tryout & Bank Soal'],['report','📊','Rapor & Statistik'],['global','🌍','Analisis Global'],
    ['directory','🔗','Direktori & Jurnal'],['settings','⚙️','Pengaturan']];
  return `<div class="brand">CendekiaLab</div>
    <nav>${items.map(([v,i,t])=>`<a class="nav ${S.view===v?'on':''}" data-action="go" data-id="${v}"><span>${i}</span><span>${t}</span></a>`).join('')}</nav>
    <div class="side-foot">
      <div>Jenjang Aktif</div>
      <select data-action="setLvl">${LEVELS.map(l=>`<option ${S.lvl===l?'selected':''}>${l}</option>`).join('')}</select>
    </div>`;
}
function shell(body,title){
  return `<div class="shell">
    <aside class="side">${sidebar()}</aside>
    <main class="main">
      <header class="top">
        <button class="hamb" data-action="toggleSide">☰</button>
        <h1>${esc(title)}</h1>
        <button data-action="go" data-id="settings" title="Pengaturan">⚙️</button>
      </header>
      <div class="view">${body}</div>
    </main>
  </div>`;
}

function render(){
  const titles={home:'Beranda',map:'Pelajaran & Peta Belajar',modules:'Modul & Rangkuman',
    tryout:'Tryout & Bank Soal',report:'Rapor & Statistik',global:'Analisis Global & Lomba',
    directory:'Direktori OSN, Jurnal & Kampus',settings:'Pengaturan & Backup'};
  let out;
  if(S.view==='reader') out=vReader();
  else if(S.view==='tryoutFocus') out=vTryoutFocus();
  else {
    const body=({home:vHome,map:vMap,modules:vModules,tryout:vTryout,
      report:vReport,global:vGlobal,directory:vDirectory,settings:vSettings}[S.view]||vHome)();
    out=shell(body,titles[S.view]||'CendekiaLab');
  }
  $('#app').innerHTML=out;
  document.body.classList.toggle('quiet',S.quiet);
  const th=localStorage.getItem('theme')||'light';
  document.body.classList.toggle('dark',th==='dark');
  document.body.classList.toggle('sepia',th==='sepia');
  window.scrollTo(0,0);
}

function vHome(){
  const subs=allSubs(), total=subs.length;
  const ready=subs.filter(s=>D.packs[s.id]).length;
  const done=subs.filter(s=>getProg(s.id).status==='done').length;
  const last=S.lastSub&&subInfo(S.lastSub);
  const weak={};
  D.scores.filter(x=>x.type==='quiz').forEach(x=>{if(x.score<60&&x.subj)weak[x.subj]=(weak[x.subj]||0)+1;});
  const weakList=Object.entries(weak).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const todayDone=D.scores.filter(x=>x.ts&&new Date(x.ts).toISOString().slice(0,10)===today()).length;
  return `
  <div class="grid3" style="margin-bottom:14px">
    <div class="stat"><div class="n">${ready}<span class="muted" style="font-size:14px">/${total}</span></div><div class="l">Subbab siap dibaca</div></div>
    <div class="stat"><div class="n">${done}</div><div class="l">Subbab selesai</div></div>
    <div class="stat gamif"><div class="n">🔥 ${todayDone}</div><div class="l">Aktivitas hari ini</div></div>
  </div>
  <div class="card">
    <h3>Lanjutkan Belajar Terakhir</h3>
    ${last?`<div class="sub-item" data-action="openSub" data-id="${last.id}">
      <div><strong>${esc(last.title)}</strong><div class="muted">${esc(last.lvl)} · ${esc(last.subj)} · ${esc(last.ch)}</div></div>
      <span class="tag ok">Lanjut →</span></div>`
      :`<p class="muted">Belum ada riwayat. Buka <a data-action="go" data-id="map">Peta Belajar</a> untuk memulai.</p>`}
  </div>
  <div class="card">
    <h3>Pelacak Cakupan Silabus</h3>
    <div class="bar"><div style="width:${total?Math.round(ready/total*100):0}%"></div></div>
    <p class="muted" style="margin-top:8px">${ready} dari ${total} subbab sudah memiliki materi lengkap.</p>
  </div>
  ${weakList.length?`<div class="card">
    <h3>Topik Perlu Diulang</h3>
    ${weakList.map(([s,c])=>`<div class="sub-item"><span>${esc(s)}</span><span class="tag warn">${c}× skor rendah</span></div>`).join('')}
  </div>`:''}
  <div class="card gamif">
    <h3>Target Harian Ringan</h3>
    <p class="muted">Cukup 1 subbab selesai atau 1 kuis per hari.</p>
    <div class="bar"><div style="width:${Math.min(100,todayDone*33)}%"></div></div>
  </div>`;
}

function vMap(){
  return LEVELS.map(lvl=>{
    const subs=subjList(lvl);
    if(!subs.length)return '';
    return `<h2 style="margin:18px 0 10px;font-size:18px">${lvl}</h2>
    ${subs.map(s=>{
      const chHtml=s.chs.map(c=>{
        const subHtml=c.subs.map(([id,title])=>{
          const pack=D.packs[id], pr=getProg(id);
          let tag='';
          if(!pack) tag='<span class="tag pending">pending</span>';
          else if(pr.status==='done') tag='<span class="tag ok">✓ selesai</span>';
          else if(pr.status==='reading') tag='<span class="tag warn">sedang</span>';
          else tag='<span class="tag">belum mulai</span>';
          return `<div class="sub-item" data-action="openSub" data-id="${id}">
            <span>${esc(title)}</span>${tag}</div>`;
        }).join('');
        return `<details class="ch"><summary>${esc(c.ch)}</summary><div>${subHtml}</div></details>`;
      }).join('');
      return `<details class="subj"><summary>${esc(s.subj)} · ${esc(s.grd)}</summary><div style="margin-top:8px">${chHtml}</div></details>`;
    }).join('')}`;
  }).join('')||'<div class="empty">Belum ada silabus. Import JSON di Pengaturan.</div>';
}

function vModules(){
  const q=S.qf.q.toLowerCase();
  const f=S.qf;
  const list=allSubs().filter(s=>{
    if(f.lvl&&s.lvl!==f.lvl)return false;
    if(f.subj&&s.subj!==f.subj)return false;
    if(q&&!(s.title.toLowerCase().includes(q)||s.subj.toLowerCase().includes(q)||s.ch.toLowerCase().includes(q)))return false;
    const pr=getProg(s.id), pack=D.packs[s.id];
    if(f.status==='pending'&&pack)return false;
    if(f.status==='done'&&pr.status!=='done')return false;
    if(f.status==='bookmark'&&!pr.bm)return false;
    if(f.status==='unread'&&(pr.status!=='todo'||!pack))return false;
    return true;
  });
  const subjs=[...new Set(allSubs().map(s=>s.subj))].sort();
  return `
  <div class="card">
    <input data-persist="q" data-action="qf" placeholder="Cari judul, mapel, bab..." value="${esc(f.q)}">
    <div class="grid2" style="margin-top:8px">
      <select data-action="qf" data-k="lvl"><option value="">Semua Jenjang</option>${LEVELS.map(l=>`<option ${f.lvl===l?'selected':''}>${l}</option>`).join('')}</select>
      <select data-action="qf" data-k="subj"><option value="">Semua Mapel</option>${subjs.map(s=>`<option ${f.subj===s?'selected':''}>${esc(s)}</option>`).join('')}</select>
      <select data-action="qf" data-k="status"><option value="">Semua Status</option>
        <option value="pending" ${f.status==='pending'?'selected':''}>Pending</option>
        <option value="unread" ${f.status==='unread'?'selected':''}>Belum Dibaca</option>
        <option value="done" ${f.status==='done'?'selected':''}>Selesai</option>
        <option value="bookmark" ${f.status==='bookmark'?'selected':''}>Bookmark</option>
      </select>
      <button data-action="qfReset">Reset Filter</button>
    </div>
  </div>
  <div class="card">
    <h3>${list.length} subbab ditemukan</h3>
    ${list.length?list.map(s=>{
      const pr=getProg(s.id), pack=D.packs[s.id];
      return `<div class="sub-item" data-action="openSub" data-id="${s.id}">
        <div><strong>${esc(s.title)}</strong>
          <div class="muted">${esc(s.lvl)} · ${esc(s.subj)} · ${esc(s.ch)}</div></div>
        <div style="text-align:right">
          ${!pack?'<span class="tag pending">pending</span>':''}
          ${pr.bm?'<span class="tag">★</span>':''}
          ${pr.status==='done'?'<span class="tag ok">✓</span>':''}
        </div>
      </div>`;}).join(''):'<div class="empty">Tidak ada yang cocok. Coba ubah filter.</div>'}
  </div>`;
}

function vTryout(){
  const opts=[];
  D.syll.forEach(s=>s.chs.forEach(c=>{
    const ids=c.subs.map(x=>x[0]).filter(id=>D.packs[id]&&D.packs[id].quiz&&D.packs[id].quiz.length);
    if(ids.length){
      const qs=ids.flatMap(id=>D.packs[id].quiz.map(q=>({...q,_src:id})));
      opts.push({title:`Tryout Bab: ${c.ch}`,subj:s.subj,lvl:s.lvl,qs,type:'chapter'});
    }
  }));
  const bySubj={};
  allSubs().forEach(s=>{
    if(!D.packs[s.id]||!D.packs[s.id].quiz)return;
    const k=`${s.lvl}|${s.subj}`;
    (bySubj[k]=bySubj[k]||[]).push(...D.packs[s.id].quiz.map(q=>({...q,_src:s.id})));
  });
  Object.entries(bySubj).forEach(([k,qs])=>{
    if(qs.length<2)return;
    const [lvl,subj]=k.split('|');
    opts.push({title:`Tryout Mapel: ${subj} (${lvl})`,subj,lvl,qs,type:'subject'});
  });
  const allQ=Object.values(D.packs).filter(p=>p.quiz&&p.quiz.length).flatMap(p=>p.quiz.map(q=>({...q,_src:p.id})));
  if(allQ.length>=3)opts.push({title:'Simulasi Umum — gabungan semua soal',subj:'Umum',lvl:S.lvl,qs:allQ,type:'all'});

  return `<div class="card">
    <h3>Pilih Tryout</h3>
    <p class="muted">1 soal per layar · tandai ragu-ragu · navigasi nomor · keyboard A–E / Enter.</p>
  </div>
  ${opts.length?opts.map((o,i)=>`
    <div class="card">
      <div class="sub-item" style="border:none;padding:0">
        <div><strong>${esc(o.title)}</strong><div class="muted">${o.qs.length} soal · ${esc(o.lvl)} · ${esc(o.subj)}</div></div>
        <button class="primary" data-action="startTryout" data-id="${i}">Mulai</button>
      </div>
    </div>`).join(''):'<div class="empty">Belum ada bank soal. Tambahkan quiz di pack materi.</div>'}
  `+`<div class="card" style="margin-top:16px">
    <h3>Bank Soal OSN & Jurnal (Tahap Berikutnya)</h3>
    <p class="muted">Simulasi OSN dan latihan Kuliah/Jurnal akan aktif setelah pack OSN/riset diisi.</p>
  </div>`;
}

function vTryoutFocus(){
  const t=S.tryout;
  if(!t)return '<div class="empty">Tidak ada tryout aktif. <a data-action="go" data-id="tryout">Kembali</a></div>';
  if(t.done){
    const c=t.items.filter((q,i)=>t.ans[i]===q.a).length;
    const pct=Math.round(c/t.items.length*100);
    return `<div class="try">
      <div class="try-bar"><strong>${esc(t.title)} — Hasil</strong><button data-action="tryClose">✕</button></div>
      <div class="try-main">
        <div class="stat" style="text-align:center;padding:24px">
          <div class="n" style="font-size:44px">${pct}</div>
          <div class="l">${c} benar dari ${t.items.length} soal</div>
        </div>
        <h3 style="margin-top:20px">Pembahasan</h3>
        ${t.items.map((q,i)=>{
          const pick=t.ans[i], ok=pick===q.a;
          return `<div class="card">
            <p><strong>${i+1}.</strong> ${esc(q.q)}</p>
            ${q.opt.map((o,j)=>{
              let cl='q-opt'; if(j===q.a)cl+=' ok'; else if(j===pick)cl+=' bad';
              return `<div class="${cl}">${String.fromCharCode(65+j)}. ${esc(o)} ${j===pick?'← jawabanmu':''}</div>`;
            }).join('')}
            <div class="exp"><strong>Pembahasan:</strong> ${esc(q.exp)}</div>
          </div>`;
        }).join('')}
        <button class="primary" data-action="tryClose" style="width:100%">Selesai</button>
      </div>
    </div>`;
  }
  const q=t.items[t.idx], picked=t.ans[t.idx];
  return `<div class="try">
    <div class="try-bar">
      <strong>${esc(t.title)}</strong>
      <span class="muted">${t.idx+1} / ${t.items.length}</span>
      <button data-action="tryClose" title="Keluar">✕</button>
    </div>
    <div class="try-main">
      <p class="q"><strong>Soal ${t.idx+1}.</strong> ${esc(q.q)}</p>
      ${q.opt.map((o,j)=>`<div class="q-opt ${picked===j?'pick':''}" data-action="tryAns" data-id="${j}">${String.fromCharCode(65+j)}. ${esc(o)}</div>`).join('')}
    </div>
    <div class="try-nav">
      ${t.items.map((_,i)=>`<div class="try-num ${t.ans[i]!=null?'ans':''} ${t.marked[i]?'mark':''} ${i===t.idx?'cur':''}" data-action="tryGo" data-id="${i}">${i+1}</div>`).join('')}
    </div>
    <div class="fnav">
      <button data-action="tryPrev" ${t.idx===0?'disabled':''}>‹ Prev</button>
      <button data-action="tryMark">${t.marked[t.idx]?'★ Ditandai':'☆ Tandai'}</button>
      <button data-action="tryNext" ${t.idx===t.items.length-1?'disabled':''}>Next ›</button>
      <button class="primary" data-action="tryFinish">Selesai</button>
    </div>
  </div>`;
}

function vReport(){
  const byLvl={}, bySubj={};
  let totC=0,totQ=0;
  D.scores.forEach(x=>{
    totC+=(x.correct||0); totQ+=(x.total||0);
    byLvl[x.lvl]=byLvl[x.lvl]||{c:0,t:0}; byLvl[x.lvl].c+=(x.correct||0); byLvl[x.lvl].t+=(x.total||0);
    bySubj[x.subj]=bySubj[x.subj]||{c:0,t:0}; bySubj[x.subj].c+=(x.correct||0); bySubj[x.subj].t+=(x.total||0);
  });
  const subs=allSubs();
  const done=subs.filter(s=>getProg(s.id).status==='done').length;
  const notes=Object.entries(D.prog).filter(([_,p])=>p.note&&p.note.trim());
  const hist=[...D.scores].sort((a,b)=>b.ts-a.ts).slice(0,10);
  return `
  <div class="grid3" style="margin-bottom:14px">
    <div class="stat"><div class="n">${totQ?Math.round(totC/totQ*100):0}%</div><div class="l">Akurasi keseluruhan</div></div>
    <div class="stat"><div class="n">${D.scores.length}</div><div class="l">Total sesi tercatat</div></div>
    <div class="stat"><div class="n">${done}</div><div class="l">Modul selesai</div></div>
  </div>
  <div class="card">
    <h3>Akurasi per Jenjang</h3>
    ${Object.entries(byLvl).map(([l,{c,t}])=>`<div class="sub-item"><span>${l}</span><span>${Math.round(c/t*100)}% (${c}/${t})</span></div>`).join('')||'<p class="muted">Belum ada data.</p>'}
  </div>
  <div class="card">
    <h3>Akurasi per Mapel</h3>
    ${Object.entries(bySubj).sort((a,b)=>(b[1].c/b[1].t)-(a[1].c/a[1].t)).map(([s,{c,t}])=>{
      const pct=Math.round(c/t*100);
      const cl=pct>=75?'ok':pct<50?'pending':'warn';
      return `<div class="sub-item"><span>${esc(s)}</span><span class="tag ${cl}">${pct}%</span></div>`;
    }).join('')||'<p class="muted">Belum ada data.</p>'}
  </div>
  <div class="card">
    <h3>Riwayat Sesi Terakhir</h3>
    ${hist.length?hist.map(x=>`<div class="sub-item">
      <div><strong>${esc(x.title||x.subj||'Sesi')}</strong><div class="muted">${new Date(x.ts).toLocaleString('id-ID')}</div></div>
      <span class="tag ${x.score>=75?'ok':x.score<50?'pending':'warn'}">${x.score}</span></div>`).join(''):'<p class="muted">Belum ada riwayat.</p>'}
  </div>
  <div class="card">
    <h3>Catatan Pribadi Tersimpan</h3>
    ${notes.length?notes.map(([id,p])=>{
      const info=subInfo(id);
      return `<div class="card" style="margin:8px 0">
        <strong>${esc(info?info.title:id)}</strong>
        <p class="muted">${esc(p.note)}</p></div>`;
    }).join(''):'<p class="muted">Belum ada catatan.</p>'}
  </div>`;
}

function vGlobal(){
  const countries=[
    ['ID','Indonesia','Kurikulum Merdeka — capaian pembelajaran per fase; OSN 9 bidang SMA + OSN SD/SMP.'],
    ['MY','Malaysia','KSSR/KSSM — penekanan literasi & numerasi; KMC, IMO/Malaysian team.'],
    ['SG','Singapura','Syllabus MOE — spiral & problem-based; SMO, SPhO, NOI.'],
    ['JP','Jepang','Course of Study MEXT — eksperimen &探究; JMO, JPhO, JOI.'],
    ['DE','Jerman','Bildungsstandards KMK — riset & proyek; BWM, BwInf.'],
    ['US','Amerika Serikat','Common Core/NGSS — AP; AMC→AIME→USAMO, USAPhO, USACO.'],
    ['HK','Hong Kong','HK Curriculum — bilingual & STEM; HKMO, HKPhO, HKIO.']
  ];
  const comps=[
    ['SD','OSN SD (Matematika & IPA)','Indonesia'],
    ['SMP','OSN SMP (Matematika, IPA, IPS)','Indonesia'],
    ['SMA','OSN SMA (9 bidang)','Indonesia'],
    ['SMA','IMO · IPhO · IChO · IBO · IOI · IOAA · IEO · IESO · IGEO','Internasional'],
    ['SMA','SMO · AMC/AIME · JMO · BWM · IYPT','Internasional'],
    ['Kuliah','ICPC · IEEEXtreme · ABU Robocon · Micromouse','Internasional'],
    ['Kuliah','Gemastik · PKM (Kemdikbud) · LKTI Nasional','Indonesia']
  ];
  const research=Object.values(D.glob);
  return `
  <div class="card">
    <h3>Perbandingan Kurikulum Lintas Negara</h3>
    ${countries.map(([c,n,d])=>`<div class="sub-item"><div><span class="tag">${c}</span> <strong>${n}</strong><div class="muted">${esc(d)}</div></div></div>`).join('')}
  </div>
  <div class="card">
    <h3>Lomba & Olimpiade (SD → Mahasiswa)</h3>
    ${comps.map(([l,n,c])=>`<div class="sub-item"><span class="tag warn">${l}</span> <strong>${esc(n)}</strong> <span class="muted">${c}</span></div>`).join('')}
  </div>
  <div class="card">
    <h3>Riset Tersimpan (dari AI/Konverter)</h3>
    ${research.length?research.map(g=>`<div class="card" style="margin:8px 0">
      <strong>${esc(g.subj)}</strong> <span class="tag">${esc(g.lvl)}</span>
      <p class="muted">${esc(g.cmp)}</p></div>`).join(''):'<p class="muted">Belum ada riset tersimpan.</p>'}
  </div>`;
}

function vDirectory(){
  const journals=[
    ['ID','Jurnal RESTI · JUTI · JEPIN (Informatika)','Portal: Garuda (garuda.kemdikbud.go.id), Sinta (sinta.kemdikbud.go.id)'],
    ['MY','Journal of ICT Research · Malaysian Journal of Computer Science','Portal: MyJurnal (myjurnal.my)'],
    ['DE','it – Information Technology · Informatik Spektrum (GI)','Portal: GI (gi.de), SpringerOpen, arXiv'],
    ['JP','IEICE Transactions · IPSJ Journal','Portal: J-STAGE (jstage.jst.go.jp), IPSJ (ipsj.or.jp)'],
    ['SG','NUS Computing Technical Reports · IEEE Access (regional)','Portal: ScholarBank NUS, Digital Library NUS']
  ];
  const campuses=[
    ['ITB','Institut Teknologi Bandung','ocw.itb.ac.id, repository.itb.ac.id'],
    ['UI','Universitas Indonesia','lib.ui.ac.id, scholar.ui.ac.id'],
    ['UGM','Universitas Gadjah Mada','ocw.ugm.ac.id, repository.ugm.ac.id'],
    ['Harvard','Harvard University','HarvardX (edX), CS50 (cs50.harvard.edu)'],
    ['MIT','Massachusetts Institute of Technology','MIT OpenCourseWare (ocw.mit.edu)'],
    ['NUS','National University of Singapore','ScholarBank@NUS, NUS Computing open materials'],
    ['CUHK','The Chinese University of Hong Kong','CUHK Digital Repository']
  ];
  return `
  <div class="card">
    <h3>Referensi Resmi SD–SMA</h3>
    <p class="muted">Kurikulum Merdeka (Kemendikbudristek), Buku Teks resmi (buku.kemdikbud.go.id), Panduan OSN Puspresnas (puspresnas.kemendikbud.go.id).</p>
  </div>
  <div class="card">
    <h3>Top 3 Jurnal / Repositori Open Access — 5 Negara</h3>
    ${journals.map(([c,n,p])=>`<div class="sub-item"><div><span class="tag">${c}</span> <strong>${esc(n)}</strong><div class="muted">${esc(p)}</div></div></div>`).join('')}
    <p class="muted" style="margin-top:8px">Tautan artikel spesifik tidak dicantumkan agar tidak mengarang DOI/volume.</p>
  </div>
  <div class="card">
    <h3>7 Kampus Referensi & Portal OCW</h3>
    ${campuses.map(([s,n,p])=>`<div class="sub-item"><div><strong>${s}</strong> — ${esc(n)}<div class="muted">${esc(p)}</div></div></div>`).join('')}
  </div>`;
}

function vSettings(){
  const th=localStorage.getItem('theme')||'light';
  const fs=localStorage.getItem('fs')||'17';
  return `
  <div class="card">
    <h3>Umum</h3>
    <div class="sub-item"><span>Jenjang default</span>
      <select data-action="setLvl" style="width:auto">${LEVELS.map(l=>`<option ${S.lvl===l?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="sub-item"><span>Mode Tenang (sembunyikan gamifikasi)</span>
      <button data-action="toggleQuiet">${S.quiet?'✓ Aktif':'Nonaktif'}</button></div>
    <div class="sub-item"><span>Tema Kertas</span>
      <select data-action="setTheme" style="width:auto">
        <option value="light" ${th==='light'?'selected':''}>Terang</option>
        <option value="sepia" ${th==='sepia'?'selected':''}>Sepia</option>
        <option value="dark" ${th==='dark'?'selected':''}>Gelap Tenang</option>
      </select></div>
    <div class="sub-item"><span>Ukuran Huruf</span>
      <select data-action="setFs" style="width:auto">
        ${[14,15,16,17,18,19,20].map(n=>`<option value="${n}" ${fs===String(n)?'selected':''}>${n}px</option>`).join('')}
      </select></div>
  </div>
  <div class="card">
    <h3>Asisten Belajar AI (opsional)</h3>
    <p class="muted">API Key disimpan lokal di browser Anda.</p>
    <input data-action="setAiKey" placeholder="sk-... (OpenAI-compatible)" value="${esc(S.aiKey)}">
  </div>
  <div class="card">
    <h3>Import Banyak File JSON (Silabus & Data Pack)</h3>
    <input type="file" id="impFiles" accept=".json" multiple>
    <button data-action="importTrigger" style="margin-top:8px">Import File Terpilih</button>
    <p class="muted" style="margin-top:8px">Merge non-destruktif: progres, catatan, skor lama tidak tertimpa.</p>
  </div>
  <div class="card">
    <h3>Export Backup Penuh</h3>
    <button class="primary" data-action="exportData">Unduh Backup JSON</button>
  </div>
  <div class="card">
    <h3>Sinkronisasi Cloud (Opsional)</h3>
    <p class="muted">Status: <span class="tag pending">belum dikonfigurasi</span>.</p>
    <button data-action="noop">Konfigurasi Cloud</button>
  </div>
  <div class="card">
    <h3>Cara Pasang Aplikasi (PWA)</h3>
    <ol>
      <li><strong>Android (Chrome):</strong> menu ⋮ → <em>Install app</em>.</li>
      <li><strong>iOS (Safari):</strong> Bagikan → <em>Add to Home Screen</em>.</li>
      <li><strong>Laptop (Chrome/Edge):</strong> ikon instal di bilah alamat.</li>
      <li><strong>Offline:</strong> setelah dibuka sekali, bisa diakses tanpa internet.</li>
    </ol>
  </div>`;
}

function renderTab(pack,tab){
  if(tab==='materi') return md(pack.body);
  if(tab==='sum') return '<ul>'+pack.sum.map(x=>'<li>'+inlineMd(esc(x))+'</li>').join('')+'</ul>';
  if(tab==='ex') return pack.ex.map((e,i)=>`<div class="card">
    <strong>Contoh ${i+1}</strong>
    <p>${esc(e.q)}</p>
    <div class="exp"><strong>Pembahasan:</strong><br>${md(e.step)}</div>
    <p style="margin-top:8px"><strong>Jawaban:</strong> ${esc(e.ans)}</p>
  </div>`).join('');
  if(tab==='quiz'){
    if(!pack.quiz||!pack.quiz.length) return '<p class="muted">Belum ada kuis untuk subbab ini.</p>';
    if(!S.quiz||S.quiz.subId!==S.subId) S.quiz={subId:S.subId,ans:{},correct:0};
    const qs=pack.quiz;
    let html=qs.map((q,i)=>{
      const picked=S.quiz.ans[i]; const ansd=picked!=null;
      return `<div class="card">
        <p><strong>${i+1}.</strong> ${esc(q.q)}</p>
        ${q.opt.map((o,j)=>{
          let cl='q-opt';
          if(ansd){if(j===q.a)cl+=' ok'; else if(j===picked)cl+=' bad';}
          return `<div class="${cl}" ${ansd?'':'data-action="quizAns" data-id="'+i+':'+j+'"'}>${String.fromCharCode(65+j)}. ${esc(o)}</div>`;
        }).join('')}
        ${ansd?`<div class="exp"><strong>Pembahasan:</strong> ${esc(q.exp)}</div>`:''}
      </div>`;
    }).join('');
    const done=Object.keys(S.quiz.ans).length===qs.length;
    if(done) html+=`<button class="primary" data-action="quizSave" style="width:100%;margin-top:8px">Simpan Skor (${S.quiz.correct}/${qs.length})</button>`;
    return html;
  }
  return '';
}

function vReader(){
  const info=subInfo(S.subId);
  if(!info) return `<div class="focus"><div class="fbar"><button data-action="go" data-id="map">← Kembali</button></div><div class="empty">Subbab tidak ditemukan.</div></div>`;
  const pack=D.packs[S.subId];
  const pr=getProg(S.subId);
  const tabs=[['materi','Materi Konsep'],['sum','Rangkuman Kilat'],['ex','Contoh Soal'],['quiz','Kuis']];
  let body;
  if(!pack){
    body=`<div class="card">
      <h2>${esc(info.title)}</h2>
      <p class="muted">Status: <span class="tag pending">pending</span> — materi belum diisi.</p>
      ${S.aiKey?`<button class="primary" data-action="aiFill">Isi Materi dengan AI</button>`
        :`<p class="muted">Tambahkan API Key AI di Pengaturan untuk auto-isi, atau impor pack JSON berisi id <code>${esc(S.subId)}</code>.</p>`}
    </div>`;
  } else {
    body=`<div class="reader-tabs">${tabs.map(([k,l])=>`<button class="${S.tab===k?'on':''}" data-action="setTab" data-id="${k}">${l}</button>`).join('')}</div>
      <div class="reader-content">${renderTab(pack,S.tab)}</div>`;
  }
  const all=allSubs(), idx=all.findIndex(x=>x.id===S.subId);
  const prev=all[idx-1], next=all[idx+1];
  const pct=pr.status==='done'?100:pr.status==='reading'?35:0;
  return `<div class="focus">
    <header class="fbar">
      <button data-action="go" data-id="map" title="Kembali (Esc)">←</button>
      <div class="r-title">${esc(info.lvl)} · ${esc(info.subj)} · ${esc(info.ch)} · ${esc(info.title)}</div>
      <button data-action="cycleTheme" title="Tema (T)">🎨</button>
      <button data-action="cycleFs" title="Ukuran huruf (Aa)">Aa</button>
    </header>
    <div class="r-prog"><div style="width:${pct}%"></div></div>
    <div class="reader-main">${body}</div>
    <footer class="fnav">
      <button data-action="prevSub" ${!prev?'disabled':''} title="[">‹</button>
      <div class="r-actions">
        <button data-action="toggleBm" title="Bookmark (B)">${pr.bm?'★ Bookmark':'☆ Bookmark'}</button>
        <button data-action="markDone">${pr.status==='done'?'✓ Selesai':'Tandai Selesai'}</button>
        <button data-action="toggleNote">📝 Catatan</button>
      </div>
      <button data-action="nextSub" ${!next?'disabled':''} title="]">›</button>
    </footer>
    ${S.noteOpen?`<div class="note-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <strong>Catatan Pribadi</strong>
        <button data-action="toggleNote">✕</button>
      </div>
      <textarea id="noteBox" placeholder="Tulis catatan Anda di sini...">${esc(pr.note||'')}</textarea>
      <button class="primary" data-action="saveNote" style="margin-top:8px;width:100%">Simpan</button>
    </div>`:''}
  </div>`;
}

async function importOne(d){
  if(!d||typeof d!=='object') return;
  if(d.chs&&d.lvl&&d.grd&&d.subj){
    const key=`${d.lvl}|${d.grd}|${d.subj}`;
    const ex=await pget('syll',key);
    if(ex){
      d.chs.forEach(c=>{
        const ec=ex.chs.find(x=>x.ch===c.ch);
        if(ec){ c.subs.forEach(s=>{ if(!ec.subs.find(x=>x[0]===s[0])) ec.subs.push(s); }); }
        else ex.chs.push(c);
      });
      await pput('syll',ex);
    } else await pput('syll',{...d,id:key});
  } else if(d.id&&d.body){ await pput('packs',d); D.packs[d.id]=d; }
  else if(d.id&&d.ctries){ await pput('glob',d); D.glob[d.id]=d; }
}
async function importData(data){
  if(Array.isArray(data)) for(const d of data) await importOne(d);
  else if(data.syll&&Array.isArray(data.syll)) for(const d of data.syll) await importOne(d);
  else await importOne(data);
}
async function doImport(files){
  for(const f of files){
    try{ const t=await f.text(); await importData(JSON.parse(t)); }
    catch(e){ console.warn('skip',f.name,e); }
  }
  await load(); render(); alert('Import selesai. Data baru digabungkan tanpa menimpa progres Anda.');
}
function doExport(){
  const blob=new Blob([JSON.stringify({
    syll:D.syll, packs:Object.values(D.packs), prog:Object.values(D.prog),
    scores:D.scores, glob:Object.values(D.glob), exported:new Date().toISOString()
  },null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='cendekialab-backup-'+Date.now()+'.json'; a.click();
}

const AI_ENDPOINT='https://api.openai.com/v1/chat/completions';
async function aiCall(prompt){
  if(!S.aiKey) throw new Error('API Key belum diisi. Buka Pengaturan.');
  const r=await fetch(AI_ENDPOINT,{
    method:'POST',
    headers:{'Content-Type':'application/json','Authorization':'Bearer '+S.aiKey},
    body:JSON.stringify({model:'gpt-4o-mini',messages:[
      {role:'system',content:'Kamu pembuat materi belajar terstruktur. Balas HANYA JSON valid sesuai skema.'},
      {role:'user',content:prompt}
    ],temperature:0.4})
  });
  if(!r.ok) throw new Error('AI error '+r.status);
  const j=await r.json();
  return j.choices[0].message.content;
}
async function aiFillSub(subId){
  const info=subInfo(subId); if(!info) return;
  const prompt=`Buat materi untuk subbab "${info.title}" (${info.lvl}, ${info.subj}, ${info.ch}).
Balas JSON valid dengan skema: {"id":"${subId}","src":"Kurikulum Resmi","ref":"...","ctry":"ID","body":"Markdown lengkap","sum":["..."],"ex":[{"q":"","step":"","ans":""}],"quiz":[{"q":"","opt":["A","B","C","D"],"a":0,"exp":""}]}`;
  try{
    const raw=await aiCall(prompt);
    const json=JSON.parse(raw.replace(/```json|```/g,'').trim());
    json.id=subId;
    await pput('packs',json); D.packs[subId]=json;
    render(); alert('Materi berhasil diisi AI.');
  }catch(e){ alert('Gagal: '+e.message); }
}

document.addEventListener('click', async e=>{
  const el=e.target.closest('[data-action]');
  if(!el) return;
  const a=el.dataset.action, id=el.dataset.id;
  if(a==='go'){ S.view=id; document.body.classList.remove('side-open'); render(); }
  else if(a==='toggleSide'){ document.body.classList.toggle('side-open'); }
  else if(a==='openSub'){
    S.subId=id; S.view='reader'; S.tab='materi'; S.quiz=null; S.noteOpen=false;
    S.lastSub=id; localStorage.setItem('lastSub',id);
    const pr=getProg(id);
    if(pr.status==='todo') await setProg(id,{status:'reading'});
    render();
  }
  else if(a==='setTab'){ S.tab=id; render(); }
  else if(a==='toggleBm'){ const p=getProg(S.subId); await setProg(S.subId,{bm:!p.bm}); render(); }
  else if(a==='markDone'){ const p=getProg(S.subId); await setProg(S.subId,{status:p.status==='done'?'reading':'done'}); render(); }
  else if(a==='toggleNote'){ S.noteOpen=!S.noteOpen; render(); }
  else if(a==='saveNote'){ const v=$('#noteBox').value; await setProg(S.subId,{note:v}); S.noteOpen=false; render(); }
  else if(a==='prevSub'||a==='nextSub'){
    const all=allSubs(), i=all.findIndex(x=>x.id===S.subId);
    const n=all[i+(a==='nextSub'?1:-1)]; if(n){ S.subId=n.id; S.tab='materi'; S.quiz=null; await setProg(n.id,{status:getProg(n.id).status==='todo'?'reading':getProg(n.id).status}); render(); }
  }
  else if(a==='cycleTheme'){
    const seq=['light','sepia','dark'], cur=localStorage.getItem('theme')||'light';
    localStorage.setItem('theme',seq[(seq.indexOf(cur)+1)%3]); render();
  }
  else if(a==='setTheme'){ localStorage.setItem('theme',el.value); render(); }
  else if(a==='cycleFs'){
    const seq=[14,15,16,17,18,19,20], cur=parseInt(localStorage.getItem('fs')||'17');
    const i=seq.indexOf(cur); const n=seq[(i+1)%seq.length];
    localStorage.setItem('fs',n); document.documentElement.style.setProperty('--fs',n+'px');
  }
  else if(a==='setFs'){ localStorage.setItem('fs',el.value); document.documentElement.style.setProperty('--fs',el.value+'px'); }
  else if(a==='toggleQuiet'){ S.quiet=!S.quiet; localStorage.setItem('quiet',S.quiet?'1':'0'); render(); }
  else if(a==='quizAns'){
    const [qi,oi]=id.split(':').map(Number);
    if(S.quiz.ans[qi]!=null) return;
    const q=D.packs[S.subId].quiz[qi];
    S.quiz.ans[qi]=oi; if(oi===q.a) S.quiz.correct++;
    render();
  }
  else if(a==='quizSave'){
    const pk=D.packs[S.subId], info=subInfo(S.subId), total=pk.quiz.length;
    const score=Math.round(S.quiz.correct/total*100);
    const rec={id:uid('sc'),subId:S.subId,subj:info.subj,lvl:info.lvl,title:info.title,score,total,correct:S.quiz.correct,ts:Date.now(),type:'quiz'};
    D.scores.push(rec); await pput('scores',rec);
    alert(`Skor tersimpan: ${score} (${S.quiz.correct}/${total}).`);
    S.quiz=null; render();
  }
  else if(a==='qfReset'){ S.qf={q:'',lvl:'',subj:'',status:''}; render(); }
  else if(a==='startTryout'){
    const opts=[];
    D.syll.forEach(s=>s.chs.forEach(c=>{
      const ids=c.subs.map(x=>x[0]).filter(id=>D.packs[id]&&D.packs[id].quiz&&D.packs[id].quiz.length);
      if(ids.length){ const qs=ids.flatMap(i=>D.packs[i].quiz.map(q=>({...q,_src:i})));
        opts.push({title:`Tryout Bab: ${c.ch}`,subj:s.subj,lvl:s.lvl,qs}); }
    }));
    const bySubj={};
    allSubs().forEach(s=>{
      if(!D.packs[s.id]||!D.packs[s.id].quiz)return;
      const k=`${s.lvl}|${s.subj}`;
      (bySubj[k]=bySubj[k]||[]).push(...D.packs[s.id].quiz.map(q=>({...q,_src:s.id})));
    });
    Object.entries(bySubj).forEach(([k,qs])=>{ if(qs.length<2)return; const [lvl,subj]=k.split('|');
      opts.push({title:`Tryout Mapel: ${subj} (${lvl})`,subj,lvl,qs}); });
    const allQ=Object.values(D.packs).filter(p=>p.quiz&&p.quiz.length).flatMap(p=>p.quiz.map(q=>({...q,_src:p.id})));
    if(allQ.length>=3) opts.push({title:'Simulasi Umum',subj:'Umum',lvl:S.lvl,qs:allQ});
    const o=opts[Number(id)];
    if(!o) return;
    S.tryout={...o, idx:0, ans:{}, marked:{}, done:false};
    S.view='tryoutFocus'; render();
  }
  else if(a==='tryAns'){ S.tryout.ans[S.tryout.idx]=Number(id); render(); }
  else if(a==='tryGo'){ S.tryout.idx=Number(id); render(); }
  else if(a==='tryPrev'){ if(S.tryout.idx>0){S.tryout.idx--; render();} }
  else if(a==='tryNext'){ if(S.tryout.idx<S.tryout.items.length-1){S.tryout.idx++; render();} }
  else if(a==='tryMark'){ S.tryout.marked[S.tryout.idx]=!S.tryout.marked[S.tryout.idx]; render(); }
  else if(a==='tryFinish'){
    const t=S.tryout;
    const correct=t.items.filter((q,i)=>t.ans[i]===q.a).length;
    const score=Math.round(correct/t.items.length*100);
    const rec={id:uid('tr'),subj:t.subj,lvl:t.lvl,title:t.title,score,total:t.items.length,correct,ts:Date.now(),type:'tryout'};
    D.scores.push(rec); await pput('scores',rec);
    t.done=true; render();
  }
  else if(a==='tryClose'){ S.tryout=null; S.view='tryout'; render(); }
  else if(a==='importTrigger'){
    const files=$('#impFiles').files; if(files.length) await doImport(files);
  }
  else if(a==='exportData'){ doExport(); }
  else if(a==='aiFill'){ await aiFillSub(S.subId); }
  else if(a==='noop'){ alert('Konfigurasi cloud belum diaktifkan di tahap ini.'); }
});

document.addEventListener('change', async e=>{
  const el=e.target.closest('[data-action]'); if(!el) return;
  const a=el.dataset.action;
  if(a==='setLvl'){ S.lvl=el.value; localStorage.setItem('lvl',el.value); render(); }
  else if(a==='qf'){ S.qf[el.dataset.k||'q']=el.value; render(); }
});

document.addEventListener('input', e=>{
  const el=e.target.closest('[data-action]'); if(!el) return;
  if(el.dataset.action==='qf'&&!el.dataset.k) S.qf.q=el.value;
  if(el.dataset.action==='setAiKey'){ S.aiKey=el.value; localStorage.setItem('aiKey',el.value); }
});

document.addEventListener('keydown', e=>{
  if(e.target.matches('input,textarea,select')) return;
  if(S.view==='reader'){
    if(e.key==='Escape'){ S.view='map'; render(); }
    else if(e.key==='t'||e.key==='T'){ document.querySelector('[data-action="cycleTheme"]')?.click(); }
    else if(e.key==='b'||e.key==='B'){ document.querySelector('[data-action="toggleBm"]')?.click(); }
    else if(e.key==='['){ document.querySelector('[data-action="prevSub"]:not([disabled])')?.click(); }
    else if(e.key===']'){ document.querySelector('[data-action="nextSub"]:not([disabled])')?.click(); }
  } else if(S.view==='tryoutFocus'&&S.tryout&&!S.tryout.done){
    const map={'a':0,'b':1,'c':2,'d':3,'e':4,'A':0,'B':1,'C':2,'D':3,'E':4};
    if(map[e.key]!=null){ const i=map[e.key]; if(S.tryout.items[S.tryout.idx].opt[i]!=null){ S.tryout.ans[S.tryout.idx]=i; render(); } }
    else if(e.key==='Enter'){ if(S.tryout.idx<S.tryout.items.length-1) S.tryout.idx++; else S.tryout.done=true; render(); }
    else if(e.key==='Escape'){ S.tryout=null; S.view='tryout'; render(); }
    else if(e.key==='ArrowLeft'&&S.tryout.idx>0){ S.tryout.idx--; render(); }
    else if(e.key==='ArrowRight'&&S.tryout.idx<S.tryout.items.length-1){ S.tryout.idx++; render(); }
  }
});

const SEED={
syll:[
 {lvl:'SD',grd:'Kelas 4',subj:'Matematika',chs:[
   {ch:'Bab 1: Pecahan',subs:[
     ['sd-m4-pec-1','Pengertian Pecahan'],
     ['sd-m4-pec-2','Pecahan Senilai'],
     ['sd-m4-pec-3','Membandingkan Pecahan']
   ]},
   {ch:'Bab 2: KPK dan FPB',subs:[
     ['sd-m4-kpk-1','Kelipatan dan Faktor'],
     ['sd-m4-kpk-2','KPK dan FPB']
   ]}
 ]},
 {lvl:'SD',grd:'Kelas 4',subj:'IPA',chs:[
   {ch:'Bab 1: Gaya dan Gerak',subs:[
     ['sd-i4-gaya-1','Pengertian Gaya'],
     ['sd-i4-gaya-2','Jenis-jenis Gaya']
   ]}
 ]},
 {lvl:'KULIAH',grd:'Sem 1',subj:'Informatika',chs:[
   {ch:'Bab 1: Pengantar Ilmu Komputer',subs:[
     ['kul-if-1-1','Pengantar Ilmu Komputer'],
     ['kul-if-1-2','Algoritma dan Notasi']
   ]}
 ]}
],
packs:[
{id:'sd-m4-pec-1',src:'Kurikulum Merdeka SD — Fase B',ref:'Buku Matematika Kelas 4, Kemendikbudristek',ctry:'ID',
 body:`## Apa Itu Pecahan?

Bayangkan kamu punya satu pizza utuh. Kamu memotongnya menjadi 4 bagian yang sama besar. Setiap potongannya adalah **satu per empat** dari pizza, ditulis **1/4**.

Pecahan adalah bilangan yang menyatakan **bagian dari suatu keseluruhan**.

### Bagian-Bagian Pecahan

Setiap pecahan memiliki dua bagian:

- **Pembilang** (angka atas) — menunjukkan berapa bagian yang diambil
- **Penyebut** (angka bawah) — menunjukkan total bagian yang sama besar

Pada pecahan **3/4**:
- 3 = pembilang (diambil 3 bagian)
- 4 = penyebut (dibagi menjadi 4 bagian)

### Contoh Sehari-hari

1. Kamu makan 2 potong kue dari 8 potong → **2/8** kue
2. Setengah jam = **1/2** jam
3. Seperempat meter = **1/4** meter

Pecahan selalu punya penyebut **tidak boleh nol** (pembagian dengan nol tidak terdefinisi).`,
 sum:['Pecahan = bagian dari keseluruhan','Pembilang di atas, penyebut di bawah','Penyebut tidak boleh 0','Contoh: 3/4 artinya 3 dari 4 bagian sama besar'],
 ex:[{q:'Rina memotong semangka menjadi 6 bagian sama besar. Ia memberikan 2 bagian kepada temannya. Berapa pecahan semangka yang diberikan?',
   step:'Total bagian sama besar = 6 → ini penyebut.\nBagian yang diberikan = 2 → ini pembilang.\nMaka pecahannya = 2/6.',
   ans:'2/6'}],
 quiz:[
  {q:'Pada pecahan 5/8, angka 8 disebut...',opt:['Pembilang','Penyebut','Pecahan campuran','Desimal'],a:1,exp:'Angka di bawah (8) adalah penyebut, menunjukkan total bagian sama besar.'},
  {q:'Ibu membagi kue menjadi 3 bagian sama besar. Adik makan 1 bagian. Berapa bagian kue yang dimakan adik?',opt:['1/2','1/3','2/3','3/1'],a:1,exp:'Total 3 bagian → penyebut 3. Diambil 1 → pembilang 1. Jadi 1/3.'},
  {q:'Manakah pecahan yang menyatakan "tiga per lima"?',opt:['3/5','5/3','3×5','5−3'],a:0,exp:'Tiga per lima ditulis 3/5, dibaca "tiga per lima".'}
 ]},
{id:'sd-m4-pec-2',src:'Kurikulum Merdeka SD — Fase B',ref:'Buku Matematika Kelas 4, Kemendikbudristek',ctry:'ID',
 body:`## Pecahan Senilai

Dua pecahan disebut **senilai** jika mewakili bagian yang sama besar dari keseluruhan yang sama, meskipun angka pembilang dan penyebutnya berbeda.

### Aturan Dasar

Pecahan senilai diperoleh dengan **mengalikan atau membagi pembilang dan penyebut dengan bilangan yang sama** (bukan nol).

Contoh:
- 1/2 = (1×2)/(2×2) = 2/4
- 1/2 = (1×3)/(2×3) = 3/6
- 1/2 = (1×4)/(2×4) = 4/8

### Menyederhanakan

Pecahan 6/8 bisa disederhanakan dengan membagi pembilang & penyebut dengan 2:
6/8 = (6÷2)/(8÷2) = 3/4`,
 sum:['Pecahan senilai = nilai sama, angka beda','Kalikan/bagi pembilang & penyebut dengan bilangan sama','1/2 = 2/4 = 3/6 = 4/8','Bentuk sederhana: bagi dengan FPB'],
 ex:[{q:'Isi titik: 2/3 = .../9',step:'Penyebut 3 menjadi 9 → dikali 3. Agar senilai, pembilang juga dikali 3: 2×3 = 6. Jadi 2/3 = 6/9.',ans:'6'}],
 quiz:[
  {q:'Manakah yang senilai dengan 1/3?',opt:['2/5','2/6','3/4','4/9'],a:1,exp:'1/3 = (1×2)/(3×2) = 2/6.'},
  {q:'Bentuk paling sederhana dari 4/12 adalah...',opt:['1/3','2/6','3/4','1/4'],a:0,exp:'FPB(4,12)=4. Bagi keduanya dengan 4: (4÷4)/(12÷4) = 1/3.'}
 ]},
{id:'kul-if-1-1',src:'MIT OCW 6.0001 + Sumber ITB & UI',ref:'MIT OCW 6.0001 "Introduction to Computer Science and Programming in Python"; Sumber: ocw.mit.edu, ocw.itb.ac.id, scholar.ui.ac.id',ctry:'US',
 body:`## Pengantar Ilmu Komputer

**Ilmu Komputer** (*Computer Science*) adalah studi tentang **komputasi** — bagaimana informasi direpresentasikan, diproses, disimpan, dan dikomunikasikan melalui **algoritma** dan **mesin abstrak**.

### Definisi Inti

Ilmu komputer tidak identik dengan "belajar memakai komputer". Ia mempelajari:

- **Algoritma** — langkah logis terbatas untuk menyelesaikan masalah.
- **Representasi data** — cara mengkodekan informasi (bilangan, teks, gambar) ke dalam simbol.
- **Model komputasi** — abstraksi mesin (Turing machine, RAM model, model paralel).
- **Kompleksitas** — ukuran sumber daya (waktu, ruang) yang dibutuhkan algoritma.

### Sejarah Singkat

- **1936** — Alan Turing merumuskan *Turing Machine*, model abstrak komputasi universal.
- **1940-an** — von Neumann merumuskan arsitektur komputer modern (program tersimpan).
- **1950–60-an** — muncul bahasa tingkat tinggi (Fortran, Lisp, COBOL).
- **1970-an** — teori kompleksitas berkembang (P vs NP, Cook & Levin 1971).
- **1990-an–kini** — jaringan, AI, kriptografi modern, komputasi awan.

### Representasi Data

Semua data di komputer direpresentasikan sebagai **bit** (0/1). Sebuah **byte** = 8 bit dapat menyimpan 256 nilai berbeda (2⁸). Bilangan bulat 32-bit tak bertanda dapat menyimpan rentang 0 sampai 4.294.967.295.

Teks (misal "A") dikodekan dengan standar seperti **ASCII** (A = 65 = 01000001) atau **Unicode/UTF-8**.`,
 sum:['Ilmu Komputer = studi komputasi via algoritma & mesin abstrak','Bit (0/1) → Byte (8 bit) = 256 nilai','ASCII: A = 65 (01000001)','Turing (1936), von Neumann (1940-an)','Bidang: Algo, OS, DB, AI, Kripto, Grafika, Teori'],
 ex:[{q:'Berapa banyak nilai berbeda yang bisa disimpan dalam 8 bit?',
   step:'Setiap bit punya 2 kemungkinan (0 atau 1). Dengan 8 bit, banyak kombinasi = 2⁸ = 256.',
   ans:'256 nilai'},
  {q:'Jika karakter "B" memiliki kode ASCII 66, berapa kode "E"?',
   step:'ASCII berurutan: A=65, B=66, C=67, D=68, E=69. Jarak B ke E = 3, maka 66+3 = 69.',
   ans:'69'}],
 quiz:[
  {q:'Siapa yang merumuskan model komputasi universal pada 1936?',opt:['Alan Turing','Charles Babbage','Grace Hopper','John von Neumann'],a:0,exp:'Alan Turing merumuskan Turing Machine pada 1936.'},
  {q:'1 byte sama dengan...',opt:['4 bit','8 bit','16 bit','1024 bit'],a:1,exp:'Definisi standar: 1 byte = 8 bit.'},
  {q:'Berapa nilai desimal dari biner 1010?',opt:['8','10','12','14'],a:1,exp:'1010₂ = 1×8 + 0×4 + 1×2 + 0×1 = 8+2 = 10.'}
 ]}
]
};

(async function init(){
  try{
    await openDB();
    await load();
    document.documentElement.style.setProperty('--fs',(localStorage.getItem('fs')||'17')+'px');
    render();
    if('serviceWorker' in navigator){
      navigator.serviceWorker.register('sw.js').catch(()=>{});
    }
  }catch(e){
    console.error(e);
    document.getElementById('app').innerHTML='<div class="empty">Gagal memuat aplikasi: '+esc(e.message)+'</div>';
  }
})();