import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const b=await chromium.launch();
const out=[];let fails=0,total=0,minpx=99;
for(const [W,H] of [[1440,1000],[768,1024],[375,812]]){
  const pg=await b.newPage({viewport:{width:W,height:H}});
  const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(process.env.PAGINA||new URL('../index.html',import.meta.url).href);
  const r=await pg.evaluate(()=>{
    const res={fail:[],total:0,minpx:99};
    const R=e=>e.getBoundingClientRect();
    const hit=(a,b,t=0.5)=>a.left<b.right-t&&b.left<a.right-t&&a.top<b.bottom-t&&b.top<a.bottom-t;
    for(const reg of ['nord','centro','sud'])for(const anno of [1,2,3])for(let mese=0;mese<=12;mese++){
      S.regione=reg;S.anno=anno;S.tutto=mese===0;if(mese)S.mese=mese;S.sel=null;S.vista='pianta';renderPianta();
      res.total++;
      const tag=`${reg}/a${anno}/m${mese}`;
      const labs=[...document.querySelectorAll('#mappa .tl,#mappa .pretxt,#mappa .mlab,#mappa .libera,#mappa .t-sett')];
      const tiles=[...document.querySelectorAll('#mappa .tile')];
      tiles.forEach(g=>{
        const bg=R(g.querySelector('.bg')),id=g.dataset.id;
        const tl=g.querySelector('.tl'),svg=g.ownerSVGElement;const sv=R(svg);
        const isMark=/nasturzio/.test(id);
        if(!isMark){
          if(!tl){res.fail.push(tag+' '+id+' nessuna etichetta');return}
          const t=R(tl),fp=parseFloat(getComputedStyle(tl).fontSize)*(sv.width/svg.viewBox.baseVal.width);
          const px=parseFloat(tl.getAttribute('font-size'))*sv.width/svg.viewBox.baseVal.width;res.minpx=Math.min(res.minpx,px);
          const sl=.18*px;
          if(t.left<bg.left-.6||t.right>bg.right+.6||t.top<bg.top-sl||t.bottom>bg.bottom+sl)res.fail.push(`${tag} ${id} etichetta fuori dal tile`);
          g.querySelectorAll('use').forEach(u=>{if(hit(t,R(u),1.2))res.fail.push(`${tag} ${id} etichetta su icone`)});
        }
      });
      labs.forEach((a,i)=>{const ra=R(a);
        const sv=R(a.ownerSVGElement);
        if(ra.left<sv.left-.5||ra.right>sv.right+.5||ra.top<sv.top-.5||ra.bottom>sv.bottom+.5)res.fail.push(`${tag} etichetta fuori dall'svg: ${a.textContent.slice(0,20)}`);
        const own=a.closest('.tile');
        for(let j=i+1;j<labs.length;j++){const rb=R(labs[j]);if(labs[j].ownerSVGElement===a.ownerSVGElement&&hit(ra,rb,1.0))res.fail.push(`${tag} sovrapposte: ${a.textContent.slice(0,14)} / ${labs[j].textContent.slice(0,14)}`)}
        /* testo libero/titoli non su altri tile */
        if(!own)tiles.forEach(g=>{if(g.ownerSVGElement===a.ownerSVGElement&&hit(ra,R(g.querySelector('.bg')),1.0))res.fail.push(`${tag} testo fuori tile su tile: ${a.textContent.slice(0,16)}`)});
      });
      /* marcatori: non coprono altri tile */
      tiles.filter(g=>/nasturzio/.test(g.dataset.id)).forEach(m=>{const rm=R(m.querySelector('.bg'));tiles.forEach(g=>{if(g!==m&&g.ownerSVGElement===m.ownerSVGElement&&hit(rm,R(g.querySelector('.bg')),.5))res.fail.push(`${tag} marcatore su ${g.dataset.id}`)});const sv=R(m.ownerSVGElement);if(rm.right>sv.right||rm.left<sv.left)res.fail.push(tag+' marcatore tagliato')});
    }
    return res;});
  console.log(W,'render',r.total,'fallimenti',r.fail.length,'min px',r.minpx.toFixed(1),'errori',errs.length);
  [...new Set(r.fail)].slice(0,12).forEach(f=>console.log('  ',f));
  fails+=r.fail.length;await pg.close();
}
await b.close();console.log('TOTALE fallimenti',fails);
