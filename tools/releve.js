'use strict';
/* ---------- Vols Japon 2027 : logique commune a la page et au script de releve ---------- */
var DAY = 86400000;
var SALE_HORIZON = 350;   // un vol retour est en general en vente jusqu'a ~350 jours a l'avance
var MIN_DAYS = 20;        // sejour minimum demande
var MAX_WATCH = 24;       // dates suivies au plus
var KEEP_OFFERS = 10;     // offres les moins cheres gardees par lecture (plus la moins chere par ville et par nombre d'escales)
var CITY = {BRU:'BRU',CRL:'BRU',CDG:'PAR',ORY:'PAR',BVA:'PAR',AMS:'AMS'};
var DEFAULT_CFG = {origins:['BRU','PAR','AMS'], dests:['TYO','OSA','NGO','FUK'], types:['rt'], stopDays:4, stopPos:'avant',
  winStart:'2027-09-20', winEnd:'2027-11-30', step:7, minDays:20, maxDays:45, maxRun:12, maxAuto:12, watch:[]};

function d2t(s){ var p=String(s).split('-'); return Date.UTC(+p[0],+p[1]-1,+p[2]); }
function t2d(t){ return new Date(t).toISOString().slice(0,10); }
function addDays(s,n){ return t2d(d2t(s)+n*DAY); }
function diffDays(a,b){ return Math.round((d2t(b)-d2t(a))/DAY); }
function num(s){ return parseInt(String(s).replace(/[^\d]/g,''),10); }

function normCfg(c){
  c=c||{}; var o={}, k, a;
  for(k in DEFAULT_CFG) o[k]=Array.isArray(DEFAULT_CFG[k])?DEFAULT_CFG[k].slice():DEFAULT_CFG[k];
  function arr(v,ok){ if(!Array.isArray(v)) return null; var r=[]; v.forEach(function(x){ if(ok(x)&&r.indexOf(x)<0) r.push(x); }); return r.length?r:null; }
  function int(v,lo,hi,d){ v=parseInt(v,10); return v>=lo&&v<=hi?v:d; }
  var re3=/^[A-Z]{3}$/, reT=/^(rt|via-[A-Z]{3})$/, reD=/^\d{4}-\d\d-\d\d$/;
  if((a=arr(c.origins,function(x){return re3.test(x);}))) o.origins=a.slice(0,4);
  if((a=arr(c.dests,function(x){return re3.test(x);}))) o.dests=a.slice(0,4);
  if((a=arr(c.types,function(x){return reT.test(x);}))) o.types=a.slice(0,5);
  if(reD.test(c.winStart)) o.winStart=c.winStart;
  if(reD.test(c.winEnd)) o.winEnd=c.winEnd;
  if(c.stopPos==='apres'||c.stopPos==='avant') o.stopPos=c.stopPos;
  o.stopDays=int(c.stopDays,1,15,o.stopDays); o.step=int(c.step,1,14,o.step);
  o.minDays=int(c.minDays,MIN_DAYS,60,o.minDays); o.maxDays=int(c.maxDays,o.minDays,90,Math.max(o.minDays,o.maxDays));
  o.maxRun=int(c.maxRun,1,40,o.maxRun); o.maxAuto=int(c.maxAuto,1,40,o.maxAuto);
  // dates suivies : couples depart/retour choisis a la main, relus a chaque releve
  if(Array.isArray(c.watch)) c.watch.forEach(function(w){
    if(!w||o.watch.length>=MAX_WATCH||!reD.test(w.dep)||!reD.test(w.ret)) return;
    var n=diffDays(w.dep,w.ret);
    if(!(n>=MIN_DAYS&&n<=120)||isWatched(o,w.dep,w.ret)) return;
    o.watch.push({dep:w.dep,ret:w.ret});
  });
  return o;
}
function isWatched(cfg,dep,ret){ return ((cfg&&cfg.watch)||[]).some(function(w){return w.dep===dep&&w.ret===ret;}); }
function searchKey(j){
  var k=[j.type,j.dep,j.ret,j.origins.join('.'),j.dests.join('.')];
  if(j.type!=='rt') k.push(j.stopPos+j.stopDays);
  return k.join('_');
}
/* escales en Chine exclues : Kayak ne garde que les escales dans cette liste d'aeroports (aucun aeroport chinois), et on ecarte
   aussi a la lecture toute offre dont une escale tombe en Chine continentale, a Hong Kong ou a Macao */
var NO_CN='&fs=stops=-2;layoverair=~FRA,MUC,VIE,ZRH,GVA,BRU,AMS,CDG,ORY,LHR,LGW,MAN,DUB,HEL,CPH,ARN,OSL,WAW,PRG,BUD,IST,SAW,MAD,BCN,LIS,FCO,MXP,ATH,DUS,BER,HAM,KEF,RIX,OTP,DOH,DXB,AUH,MCT,BAH,KWI,RUH,JED,AMM,CAI,ICN,GMP,PUS,TPE,KHH,HND,NRT,KIX,NGO,FUK,ITM,CTS,OKA,SIN,BKK,DMK,HAN,SGN,DAD,KUL,MNL,CGK,DEL,BOM,CMB,MLE,TAS,ALA,NQZ,GYD,TBS,ADD,YUL,YYZ,YVR,JFK,EWR,ORD,SFO,LAX,SEA,IAD,ATL,DFW,IAH,BOS,DTW,MSP,ANC,HNL';
var CN_AP={}; 'PEK PKX PVG SHA CAN XMN CTU TFU SZX HGH NKG CKG KMG WUH TSN TAO DLC SHE CSX XIY FOC HAK SYX CGO HRB URC TNA NNG KWE KHN HFE WNZ NGB CGQ TYN LHW HKG MFM JJN'.split(' ').forEach(function(a){CN_AP[a]=1;});
function viaChina(o){ return (o&&o.legs||[]).some(function(l){ return (l.via||[]).some(function(a){return CN_AP[a];}); }); }
function kayakUrl(j){
  var F0=j.type==='rt'?NO_CN:'';
  var O=j.origins.join(','), D=j.dests.join(','), b='https://www.kayak.fr/flights/';
  if(j.type==='rt') return b+O+'-'+D+'/'+j.dep+'/'+j.ret+'?sort=price_a'+F0;
  var S=j.type.slice(4);
  if(j.stopPos==='apres') return b+O+'-'+D+'/'+j.dep+'/'+D+'-'+S+'/'+addDays(j.ret,-j.stopDays)+'/'+S+'-'+O+'/'+j.ret+'?sort=price_a';
  return b+O+'-'+S+'/'+j.dep+'/'+S+'-'+D+'/'+addDays(j.dep,j.stopDays)+'/'+D+'-'+O+'/'+j.ret+'?sort=price_a';
}
function makeJob(type,dep,ret,cfg,today){
  var j={type:type,dep:dep,ret:ret,days:diffDays(dep,ret),origins:cfg.origins.slice(),dests:cfg.dests.slice(),stopDays:cfg.stopDays,stopPos:cfg.stopPos};
  j.key=searchKey(j); j.url=kayakUrl(j);
  j.onSale=diffDays(today,ret)<=SALE_HORIZON;
  j.opens=j.onSale?null:addDays(ret,-SALE_HORIZON);
  return j;
}
/* recherches a faire : d'abord les dates suivies (choisies a la main), puis la grille des dates, ou departs et retours
   tombent sur les memes jours (un tous les "step" jours a partir de winStart) : une recherche par couple depart/retour
   dont la duree est entre minDays et maxDays, et par type de voyage */
function planSearches(cfg,today){
  var jobs=[], seen={}, step=Math.max(1,cfg.step), lo=Math.max(MIN_DAYS,cfg.minDays), dep, ret, d, t;
  if(!cfg.origins.length||!cfg.dests.length||!cfg.types.length) return jobs;
  function add(type,dep,ret,watch){
    if(type!=='rt'&&diffDays(dep,ret)-cfg.stopDays<15) return;
    var j=makeJob(type,dep,ret,cfg,today);
    if(seen[j.key]){ if(watch) seen[j.key].watch=true; return; }
    if(jobs.length>=600) return;
    if(watch) j.watch=true;
    seen[j.key]=j; jobs.push(j);
  }
  (cfg.watch||[]).forEach(function(w){ for(t=0;t<cfg.types.length;t++) add(cfg.types[t],w.dep,w.ret,true); });
  if(d2t(cfg.winEnd)-d2t(cfg.winStart)>200*DAY) return jobs;
  for(dep=cfg.winStart; d2t(dep)<=d2t(cfg.winEnd); dep=addDays(dep,step)){
    for(ret=dep; d2t(ret)<=d2t(cfg.winEnd); ret=addDays(ret,step)){
      d=diffDays(dep,ret);
      if(d<lo) continue;
      if(d>cfg.maxDays) break;
      for(t=0;t<cfg.types.length;t++) add(cfg.types[t],dep,ret,false);
    }
  }
  return jobs;
}
function parseLeg(raw){
  var leg={airline:(raw.match(/^([^\]]*)\]/)||[,''])[1].trim()};
  var tm=raw.match(/(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})(\+\d)?/);
  if(tm){ leg.dep=tm[1]; leg.arr=tm[2]; leg.plus=tm[3]||''; }
  var ap=[], via=[], lines=raw.split('\n');
  for(var i=0;i<lines.length;i++){
    var l=lines[i].trim(), m;
    if((m=l.match(/^([A-Z]{3})[A-ZÀ-ÖØ-Þ]/))&&l.length>4&&ap.length<2) ap.push(m[1]);
    else if((m=l.match(/^([A-Z]{3})\s+Escale/))) via.push(m[1]);
    else if(/^\d+h \d{1,2}min$/.test(l)) leg.dur=l.replace('min','');
    else if(l==='direct') leg.stops=0;
    else if((m=l.match(/^(\d+) escales?$/))) leg.stops=+m[1];
  }
  leg.from=ap[0]||''; leg.to=ap[1]||''; leg.via=via;
  return leg;
}
function maxStops(o){ var m=0; (o.legs||[]).forEach(function(l){ var s=l.stops===undefined?9:l.stops; if(s>m) m=s; }); return m; }
/* garde les offres les moins cheres, plus la moins chere de chaque ville de depart, sans escale et a une escale au plus */
function selectOffers(all){
  var list=(all||[]).filter(function(o){return o&&o.price>0&&Array.isArray(o.legs)&&o.legs.length&&!viaChina(o);}).slice().sort(function(a,b){return a.price-b.price;});
  var keep=[], need={BRU:1,PAR:1,AMS:1,s0:1,s1:1}, i, o, c, s;
  for(i=0;i<list.length;i++){
    o=list[i]; c=CITY[o.legs[0].from]; s=maxStops(o);
    var take=i<KEEP_OFFERS;
    if(c&&need[c]){ need[c]=0; take=true; }
    if(s===0&&need.s0){ need.s0=0; take=true; }
    if(s<=1&&need.s1){ need.s1=0; take=true; }
    if(take) keep.push({price:o.price,legs:o.legs});
  }
  return keep;
}
/* lit le texte d'une page de resultats Kayak : offres triees par prix + prix "des" par aeroport et par nombre d'escales */
function parseKayak(md){
  var out={offers:[],byAirport:{},byStops:{},min:null,seen:0};
  if(typeof md!=='string') return out;
  var SEP='Consulter le résultat suivant', N='([\\d\\u202f\\u00a0 ]+)\\u20ac', cut=md.indexOf(SEP), side=cut>0?md.slice(0,cut):'', m;
  var reA=new RegExp('([A-Z]{3}): [^\\n]+\\n+seul\\n+'+N,'g');
  while((m=reA.exec(side))) out.byAirport[m[1]]=num(m[2]);
  if((m=side.match(new RegExp('Vol direct\\n+'+N)))) out.byStops.s0=num(m[1]);
  if((m=side.match(new RegExp('\\n1 escale\\n+'+N)))) out.byStops.s1=num(m[1]);
  if((m=side.match(new RegExp('2 escales et \\+\\n+'+N)))) out.byStops.s2=num(m[1]);
  var blocks=md.split(SEP).slice(1), seen={}, all=[], reP=new RegExp('\\['+N+'\\]\\(https:\\/\\/www\\.kayak\\.[a-z.]+\\/book');
  for(var b=0;b<blocks.length;b++){
    var pm=blocks[b].match(reP);
    if(!pm) continue;
    var price=num(pm[1]); if(!(price>=200&&price<=20000)) continue;
    var legs=blocks[b].slice(0,pm.index).split(/\n\s*\d+\. !\[/).slice(1).map(parseLeg);
    if(!legs.length||!legs[0].from||!legs[0].to) continue;
    var sig=price+'|'+legs.map(function(l){return l.from+l.to+l.dep+l.airline;}).join('|');
    if(seen[sig]) continue; seen[sig]=1;
    all.push({price:price,legs:legs});
  }
  out.seen=all.length;
  out.offers=selectOffers(all);
  if(out.offers.length) out.min=out.offers[0].price;
  return out;
}
/* retrouve {markdown, metadata} quelle que soit la forme de la reponse du connecteur */
function findDoc(x,depth){
  depth=depth||0; if(x==null||depth>6) return null;
  if(typeof x==='string'){
    var c=x.charAt(0);
    if(c==='{'||c==='['){ try{ return findDoc(JSON.parse(x),depth+1); }catch(e){} }
    return null;
  }
  if(Array.isArray(x)){ for(var i=0;i<x.length;i++){ var a=findDoc(x[i],depth+1); if(a) return a; } return null; }
  if(typeof x==='object'){
    if(typeof x.markdown==='string') return x;
    var keys=['payload','structuredContent','data','content','text','result'];
    for(var k=0;k<keys.length;k++){ if(x[keys[k]]!=null){ var v=findDoc(x[keys[k]],depth+1); if(v) return v; } }
  }
  return null;
}
function buildDoc(job,parsed,prev,nowMs){
  var hist=(prev&&Array.isArray(prev.hist)?prev.hist.slice(-39):[]);
  var doc={key:job.key,type:job.type,dep:job.dep,ret:job.ret,days:job.days,origins:job.origins,dests:job.dests,
    stopDays:job.type==='rt'?0:job.stopDays,stopPos:job.type==='rt'?'':job.stopPos,url:job.url,
    status:parsed.min?'ok':'vide',min:parsed.min||0,offers:parsed.offers,byAirport:parsed.byAirport,byStops:parsed.byStops||{},fetchedAt:nowMs};
  if(parsed.min) hist.push({t:nowMs,min:parsed.min});
  doc.hist=hist;
  return doc;
}

/* ---------- Releve automatique : node releve.js plan | build ----------
   plan  : choisit les pages Kayak a lire aujourd'hui (dates suivies d'abord, puis nouvelles dates, les moins cheres, les plus anciennes)
           et ecrit <dossier de travail>/plan.json
   build : retrouve les pages lues par Firecrawl (fichiers de resultats d'outil), en extrait les prix, les fusionne avec le
           fichier precedent et ecrit <dossier de travail>/out/data/prices.js, a publier dans l'app sous data/prices.js.
   Dossier de travail : ./vj (ou la variable VJ_WORK). */
var fs=require('fs'), path=require('path');
var WORK=process.env.VJ_WORK||path.resolve('vj');
var KEEP_MS=90*DAY, CURRENT_MS=30*DAY, RECENT_MS=4.5*DAY;
function opt(name){ var i=process.argv.indexOf('--'+name); return i>0&&process.argv[i+1]!==undefined?process.argv[i+1]:null; }
function flag(name){ return process.argv.indexOf('--'+name)>0; }
function die(msg){ console.error('ERREUR : '+msg); process.exit(1); }
/* lit un fichier de donnees : JSON nu ou enveloppe VJ_DATA({...}); */
function readData(p){ var s=fs.readFileSync(p,'utf8'), i=s.indexOf('{'), j=s.lastIndexOf('}'); if(i<0||j<i) throw new Error('pas de JSON'); return JSON.parse(s.slice(i,j+1)); }
function normUrl(u){ try{ u=decodeURIComponent(u); }catch(e){} return String(u).replace(/[?#].*$/,'').replace(/\/+$/,'').toLowerCase(); }
function trip(d){ return d.dep+' -> '+d.ret+' ('+d.days+' j'+(d.type==='rt'?'':', '+d.type)+')'; }
function loadPrev(need){
  var pp=opt('prev'), prev=null;
  if(pp){
    try{ prev=readData(pp); }catch(e){ die('fichier --prev illisible : '+e.message); }
    if(!prev||typeof prev.readings!=='object') die('--prev n\'est pas un fichier de prix de l\'app');
  } else if(need&&!flag('no-prev')) die('donne --prev <fichier data/prices.js precedent> (--no-prev seulement pour un tout premier releve)');
  return prev;
}

function cmdPlan(){
  var raw=opt('cfg'), c=null, prev=loadPrev(true);
  if(raw){ try{ c=raw.trim().charAt(0)==='{'?JSON.parse(raw):readData(raw); }catch(e){ die('config illisible ('+e.message+')'); } }
  if(!c&&prev&&prev.cfg) c=prev.cfg;
  var cfg=normCfg(c||{}), today=opt('today')||new Date().toISOString().slice(0,10), now=opt('today')?d2t(today)+12*3600000:Date.now();
  var max=parseInt(opt('max'),10); if(!(max>=0)) max=cfg.maxAuto;
  var all=planSearches(cfg,today), open=all.filter(function(j){return j.onSale;}), R=(prev&&prev.readings)||{};
  var never=[], seen=[], recent=0;
  open.forEach(function(j){ var r=R[j.key]; if(!r) never.push(j); else if(now-(r.fetchedAt||0)<RECENT_MS) recent++; else seen.push(j); });
  var watched=open.filter(function(j){ var r=R[j.key]; return j.watch&&!(r&&now-(r.fetchedAt||0)<RECENT_MS); });
  var cheap=seen.filter(function(j){return R[j.key].status==='ok'&&R[j.key].min>0;}).sort(function(a,b){return R[a.key].min-R[b.key].min;}).slice(0,3);
  var old=seen.slice().sort(function(a,b){return (R[a.key].fetchedAt||0)-(R[b.key].fetchedAt||0);});
  var jobs=[], taken={};
  watched.concat(never,cheap,old).forEach(function(j){ if(!taken[j.key]&&jobs.length<max){ taken[j.key]=1; jobs.push(j); } });
  fs.mkdirSync(WORK,{recursive:true});
  fs.writeFileSync(path.join(WORK,'plan.json'),JSON.stringify({today:today,cfg:cfg,jobs:jobs,planned:all.length,open:open.length,closed:all.length-open.length}));
  console.log('PLAN du '+today+' : '+jobs.length+' page(s) Kayak a lire (maximum '+max+'). '+open.length+' recherche(s) en vente sur '+all.length+' : '+never.length+' jamais lue(s), '+recent+' lue(s) il y a moins de 5 jours, '+open.filter(function(j){return j.watch;}).length+' date(s) suivie(s) ; '+(all.length-open.length)+' pas encore en vente.');
  jobs.forEach(function(j,i){ console.log((i+1)+'. '+j.url); });
  if(!jobs.length) console.log('Rien a lire aujourd\'hui.');
  if(prev&&Array.isArray(prev.news)&&prev.news.length){ console.log('ACTUS deja dans l\'app (ne pas les ajouter de nouveau) :'); prev.news.forEach(function(n){ console.log('  - '+n.title+' | '+n.url); }); }
}

function walk(dir,out){
  var ents; try{ ents=fs.readdirSync(dir,{withFileTypes:true}); }catch(e){ return out; }
  ents.forEach(function(e){ var p=path.join(dir,e.name); if(e.isDirectory()) walk(p,out); else if(/\.(json|txt)$/i.test(e.name)) out.push(p); });
  return out;
}
function loadResult(p,since){
  var st; try{ st=fs.statSync(p); }catch(e){ return null; }
  if(st.mtimeMs<since||st.size<1500||st.size>5e6) return null;
  var raw; try{ raw=fs.readFileSync(p,'utf8'); }catch(e){ return null; }
  if(raw.indexOf('kayak')<0||raw.indexOf('markdown')<0) return null;
  var doc=findDoc(raw); if(!doc) return null;
  var md=doc.metadata||{}, u=md.sourceURL||md.sourceUrl||md.url;
  if(!u) return null;
  return {url:normUrl(u),markdown:doc.markdown,t:Math.round(st.mtimeMs)};
}

function cmdBuild(){
  var plan; try{ plan=JSON.parse(fs.readFileSync(path.join(WORK,'plan.json'),'utf8')); }catch(e){ die('plan.json absent : lance d\'abord la commande plan'); }
  var today=plan.today, cfg=plan.cfg, now=Date.now(), prev=loadPrev(true);
  var dir=opt('dir')||'/tmp/claude-tool-results', hours=+(opt('hours')||6), since=now-hours*3600000, found={};
  walk(dir,[]).forEach(function(p){ var r=loadResult(p,since); if(r&&(!found[r.url]||found[r.url].t<r.t)) found[r.url]=r; });

  var prevR=(prev&&prev.readings)||{}, readings={}, k;
  for(k in prevR){ var r0=prevR[k]; if(r0&&r0.key&&r0.ret&&d2t(r0.ret)>=d2t(today)&&now-(r0.fetchedAt||0)<KEEP_MS){ r0.offers=selectOffers(r0.offers); readings[k]=r0; } }
  var ok=[], empty=[], missing=[], kept=[], changes=[];
  plan.jobs.forEach(function(j){
    var f=found[normUrl(j.url)];
    if(!f){ missing.push(j); return; }
    var parsed=parseKayak(f.markdown), old=prevR[j.key];
    // page chargee sans aucun prix alors qu'un prix recent existe : on garde le dernier prix connu
    if(!parsed.min&&old&&old.status==='ok'&&now-(old.fetchedAt||0)<10*DAY){ kept.push(j); return; }
    var doc=buildDoc(j,parsed,old,f.t);
    readings[j.key]=doc;
    if(!parsed.min){ empty.push(doc); return; }
    ok.push(doc);
    if(old&&old.status==='ok'&&old.min>0){ if(old.min!==doc.min) changes.push({d:doc,diff:doc.min-old.min,was:old.min}); }
    else if(prev) changes.push({d:doc,isNew:true});
  });

  var news=[], np=opt('news');
  if(np){
    var arr; try{ arr=JSON.parse(fs.readFileSync(np,'utf8')); }catch(e){ die('news.json illisible : '+e.message); }
    (Array.isArray(arr)?arr:[]).forEach(function(n){
      if(n&&typeof n.title==='string'&&typeof n.text==='string'&&/^https:\/\//.test(n.url||''))
        news.push({title:n.title.slice(0,140),text:n.text.slice(0,400),url:n.url,source:String(n.source||'').slice(0,60),date:/^\d{4}-\d\d-\d\d$/.test(n.date||'')?n.date:today,run:today});
    });
  }
  var added=news.length;
  if(plan.jobs.length&&!ok.length&&!empty.length&&!kept.length) die('aucune page Kayak du plan trouvee dans '+dir+' (fichiers modifies depuis '+hours+' h). Verifie --dir (le chemin figure dans le resultat de chaque lecture), ou relis les pages.');
  if(!plan.jobs.length&&!added){ console.log('RIEN A PUBLIER : aucune page a lire aujourd\'hui et aucune actu.'); return; }
  var seen={};
  news=news.concat(prev&&Array.isArray(prev.news)?prev.news:[]).filter(function(n){ if(!n||!n.url||seen[n.url]) return false; seen[n.url]=1; return true; }).slice(0,8);

  var best=null;
  for(k in readings){ var r=readings[k]; if(r.status==='ok'&&r.min>0&&r.days>=MIN_DAYS&&now-(r.fetchedAt||0)<CURRENT_MS&&((d2t(r.dep)>=d2t(cfg.winStart)&&d2t(r.ret)<=d2t(cfg.winEnd))||isWatched(cfg,r.dep,r.ret))&&(!best||r.min<best.min)) best=r; }
  var runs=(prev&&Array.isArray(prev.runs)?prev.runs:[]).filter(function(x){return x&&x.d&&x.d!==today;});
  var same=(prev&&Array.isArray(prev.runs)?prev.runs:[]).filter(function(x){return x&&x.d===today;})[0];
  runs.push({d:today,t:now,n:ok.length+(same&&same.n>0?same.n:0),best:best?{key:best.key,p:best.min,dep:best.dep,ret:best.ret}:null});

  var out={v:3,updated:now,date:today,cfg:cfg,planned:plan.planned,closed:plan.closed,runs:runs.slice(-60),readings:readings,news:news};
  var od=path.join(opt('out')||path.join(WORK,'out'),'data'); fs.mkdirSync(od,{recursive:true});
  var file=path.join(od,'prices.js'), txt='VJ_DATA('+JSON.stringify(out).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+');\n';
  fs.writeFileSync(file,txt);

  console.log('RELEVE du '+today+' : '+ok.length+' page(s) avec prix, '+empty.length+' sans vol, '+kept.length+' sans prix (ancien prix garde), '+missing.length+' manquante(s) ; '+plan.closed+' recherche(s) pas encore en vente.');
  if(best) console.log('MEILLEUR PRIX : '+best.min+' EUR, '+trip(best)+(best.offers&&best.offers[0]?', '+best.offers[0].legs.map(function(l){return l.from+'>'+l.to+' '+l.airline;}).join(', '):''));
  ok.sort(function(a,b){return a.min-b.min;}).forEach(function(d){ console.log('  '+d.min+' EUR, '+trip(d)); });
  changes.sort(function(a,b){return (a.diff||0)-(b.diff||0);});
  if(!prev) console.log('CHANGEMENTS : premier releve, rien a comparer.');
  else if(!changes.length) console.log('CHANGEMENTS : aucun prix n\'a bouge depuis le releve precedent.');
  else { console.log('CHANGEMENTS depuis le releve precedent :'); changes.forEach(function(c){
    console.log(c.isNew?'  nouvelle date : '+trip(c.d)+' = '+c.d.min+' EUR':'  '+(c.diff<0?'baisse de '+(-c.diff):'hausse de '+c.diff)+' EUR : '+trip(c.d)+' = '+c.d.min+' EUR (avant '+c.was+' EUR)'); }); }
  if(missing.length){ console.log('MANQUANTES (page non trouvee, a relire puis relancer build) :'); missing.forEach(function(j){ console.log('  '+j.url); }); }
  console.log('ACTUS ajoutees : '+added+' ('+news.length+' dans le fichier).');
  console.log('FICHIER A PUBLIER sous data/prices.js : '+file+' ('+Math.round(txt.length/1024)+' ko, '+Object.keys(readings).length+' lecture(s), '+runs.length+' releve(s) dans l\'historique).');
}

var cmd=process.argv[2];
if(cmd==='plan') cmdPlan();
else if(cmd==='build') cmdBuild();
else { console.log('Usage : node releve.js plan  --prev <prices.js> [--cfg <json|fichier>] [--max N] [--today AAAA-MM-JJ]\n        node releve.js build --prev <prices.js> [--news <news.json>] [--dir <dossier des resultats>] [--hours 6]\n        (--no-prev a la place de --prev pour un tout premier releve)'); process.exit(cmd?1:0); }
