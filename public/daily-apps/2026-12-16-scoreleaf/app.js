"use strict";
// A sixteenth note is one tick. A pitch of null is a rest.
const lengths=[16,8,4,2,1], names=["Whole","Half","Quarter","Eighth","16th"];
const pitches=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
const label=p=>p===null?"Rest":pitches[p%12].replace("♯","#")+(Math.floor(p/12)-1);
const total=ns=>ns.reduce((sum,n)=>sum+n.d,0);
const noteName=d=>names[lengths.indexOf(d)];
const blank=title=>({title,notes:[],meter:4,bpm:96,tone:"Felt piano"});
function sample(){
  return {...blank("Rain on the sill"),bpm:88,notes:[
    [64,4],[67,2],[69,2],[71,4],[67,4],[62,4],[64,4],[60,8],
    [64,4],[67,2],[69,2],[72,4],[71,2],[69,2],[67,4],[62,4],[64,8]
  ].map(([p,d])=>({p,d}))};
}
let selected=-1,length=4,octave=4,inserting=false,loop=false,hear=true;
let audio,player=null,current=-1,hitboxes=[],previewTimer;
const page=$("page"),staff=$("staff");
const book=projectBook({key:"scoreleaf.library.1",noun:"score",sample,blank,render,
  leave(){stop();selected=-1;inserting=false;page.scrollTop=0;}});
const song=book.current, notes=()=>song().notes, chosen=()=>notes()[selected];
const seconds=(s=song())=>15/s.bpm;
function clef(c,x,y){
  c.save();c.translate(x,y);
  c.lineWidth=2;c.lineCap="round";c.strokeStyle="#172e27";c.fillStyle=c.strokeStyle;
  c.beginPath();c.moveTo(10,69);c.bezierCurveTo(35,82,23,54,17,23);
  c.bezierCurveTo(13,2,9,-15,21,-23);c.bezierCurveTo(42,-1,-4,13,4,36);
  c.bezierCurveTo(11,57,42,44,31,28);c.bezierCurveTo(23,17,6,28,16,38);c.stroke();
  c.beginPath();c.moveTo(21,-23);c.bezierCurveTo(39,-4,6,13,4,28);c.bezierCurveTo(3,12,31,-2,21,-23);c.fill();
  c.beginPath();c.moveTo(16,39);c.bezierCurveTo(-3,23,31,9,33,33);c.bezierCurveTo(30,20,10,25,16,39);c.fill();
  c.beginPath();c.arc(10,67,4.4,0,Math.PI*2);c.fill();c.restore();
}
function symbol(c,n,x,y,d,accidental,color,base){
  c.save();c.translate(x,y);c.strokeStyle=color;c.fillStyle=color;c.lineWidth=1.6;c.lineCap="round";
  if(n.p===null){
    if(d>=8)c.fillRect(-7,d===16?-12:-5,14,5);
    else if(d===4){
      c.beginPath();c.moveTo(-4,-15);c.lineTo(4,-6);c.lineTo(-1,0);c.lineTo(5,8);
      c.quadraticCurveTo(-8,4,-1,16);c.bezierCurveTo(-13,6,-5,2,1,5);
      c.lineTo(-6,-2);c.lineTo(0,-9);c.closePath();c.fill();
    }else{
      for(let i=0;i<(d===1?2:1);i++){
        const b=i*7-7;
        c.beginPath();c.arc(-4,b,3,0,Math.PI*2);c.fill();
        c.beginPath();c.moveTo(-4,b+2);c.quadraticCurveTo(1,b+4,5,b-2);c.stroke();
      }
      c.beginPath();c.moveTo(5,-9);c.lineTo(-2,11);c.stroke();
    }
    c.restore();return;
  }
  if(accidental){
    const sharp=accidental==="♯";
    c.lineWidth=1.25;
    c.beginPath();c.moveTo(-17,-9);c.lineTo(-17,sharp?10:6);
    c.moveTo(-12,sharp?-11:-6);c.lineTo(-12,9);c.stroke();
    c.lineWidth=2.6;
    for(const z of [-3,4]){
      c.beginPath();c.moveTo(sharp?-19:-17,z+1);c.lineTo(sharp?-10:-12,z-1);c.stroke();
    }
  }
  // Ledger lines continue the staff at each full space.
  const rel=y-base;
  c.lineWidth=1;
  for(let i=-12;i>=rel;i-=12)c.fillRect(-11,i-rel,22,1.35);
  for(let i=60;i<=rel;i+=12)c.fillRect(-11,i-rel,22,1.35);
  c.beginPath();c.ellipse(0,0,d===16?9:7.4,5.2,d===16?.12:-.36,0,Math.PI*2);
  if(d>=8){c.ellipse(0,0,4.1,2.9,-.45,0,Math.PI*2);c.fill("evenodd");}else c.fill();
  if(d<16){
    if(rel<=24)c.rotate(Math.PI);
    c.fillRect(5.6,-34,1.55,34);
    if(rel<=24){c.translate(13,0);c.scale(-1,1);}
    if(d<4)for(let i=0;i<(d===1?2:1);i++){
      const z=-34+i*8;c.beginPath();c.moveTo(6,z);c.bezierCurveTo(10,z+10,23,z+10,14,z+27);
      c.bezierCurveTo(18,z+14,8,z+12,6,z+9);c.fill();
    }
  }
  c.restore();
}
function measures(s){
  const beats=s.meter*4, bars=[[]];let used=0;
  s.notes.forEach((n,index)=>{
    let left=n.d;
    while(left){
      if(used===beats){bars.push([]);used=0;}
      const d=lengths.find(t=>t<=left&&t<=beats-used);
      bars.at(-1).push({n,index,d,start:used,from:left<n.d,to:left>d});
      left-=d;used+=d;
    }
  });
  return bars;
}
function draw(canvas=staff,output=false){
  const s=song(),bars=measures(s);
  const W=output?1120:page.clientWidth;
  if(W<100)return;
  const zoom=output?1:Math.min(1,W/Math.max(410,150+Math.max(...bars.map(b=>b.length))*32));
  const width=W/zoom,pad=23,lead=78,available=width-2*pad-lead;
  const rows=[];let row=[],needed=0;
  for(let i=0;i<bars.length;i++){
    const min=Math.max(227,bars[i].length*33+26);
    if(row.length&&needed+min>available){rows.push(row);row=[];needed=0;}
    row.push({id:i,min,bar:bars[i]});needed+=min;
  }
  rows.push(row);
  const head=output?99:0,line=193,H=head+line*rows.length;
  const ratio=Math.min(output?2:Math.min(2,devicePixelRatio||1),15500/H,Math.sqrt(20000000/(width*H)));
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(H*ratio);
  if(!output){canvas.style.width=W+"px";canvas.style.height=H*zoom+"px";hitboxes=[];}
  const c=canvas.getContext("2d");c.scale(ratio,ratio);c.fillStyle="#fffdf4";c.fillRect(0,0,width,H);
  const black="#162f28";
  if(output){
    c.fillStyle=black;c.font="italic 38px Georgia,serif";c.fillText(s.title,28,60,830);
    c.textAlign="right";c.font="18px sans-serif";c.fillText(s.bpm+" BPM  /  Scoreleaf",width-30,62);
  }
  rows.forEach((row,ri)=>{
    const base=head+ri*line+67;
    c.lineWidth=1;c.fillStyle=black;
    for(let i=0;i<5;i++)c.fillRect(pad,base+i*12,width-2*pad,1);
    c.fillRect(pad,base,1,49);clef(c,pad+4,base);
    c.font="bold 26px Georgia,serif";c.textAlign="center";
    c.fillText(s.meter,pad+56,base+21);c.fillText("4",pad+56,base+45);
    let x=lead+pad;
    const sum=row.reduce((a,b)=>a+b.min,0);
    row.forEach(({bar,min,id})=>{
      const bw=available*min/sum;
      c.fillStyle="#657b6b";c.textAlign="left";c.font="12px sans-serif";c.fillText(id+1,x-4,base-48);
      c.fillStyle=black;c.fillRect(x+bw-1,base,1,49);
      if(id===bars.length-1)c.fillRect(x+bw-5,base,3,49);
      if(!bar.length){
        c.textAlign="center";c.fillStyle="#546f62";c.font="italic 17px Georgia,serif";
        c.fillText("Play a key to start",x+bw/2,base+87);
      }
      const used=bar.reduce((a,t)=>a+t.d,0),last=(s.meter*4-used)/(s.meter*4);
      const space=(bw-14)*Math.max(1-last*.72,Math.min(1,bar.length*32/(bw-14)))/Math.max(1,bar.length);
      const raised=new Set();
      bar.forEach(({n,index,d,from,to},j)=>{
        const pos=x+7+(j+.5)*space;
        const diatonic=n.p===null?6:(Math.floor(n.p/12)-5)*7+[0,0,1,1,2,3,3,4,4,5,5,6][n.p%12];
        const y=base+60-diatonic*6;
        const sharp=n.p!==null&&pitches[n.p%12].includes("♯");
        let accidental="";
        if(n.p!==null){
          if(sharp!==raised.has(diatonic))accidental=sharp?"♯":"♮";
          if(sharp)raised.add(diatonic);else raised.delete(diatonic);
        }
        const playing=!output&&current===index,chosen=!output&&selected===index;
        if(playing||chosen){
          c.fillStyle=playing?"#a2c6325c":"#e6894a38";
          c.beginPath();c.roundRect(pos-Math.min(space*.46,19),Math.min(base-14,y-14),Math.min(space*.92,38),Math.max(base+63,y+15)-Math.min(base-14,y-14),9);c.fill();
        }
        if(!output)hitboxes.push({index,x:pos*zoom,y:y*zoom,row:ri*line*zoom,h:line*zoom});
        const color=playing?"#33621e":chosen?"#a73412":black;
        symbol(c,n,pos,y,d,accidental,color,base);
        if(n.p!==null&&(from||to)){
          c.strokeStyle=color;c.lineWidth=1.4;
          const tie=(a,b)=>{c.beginPath();c.moveTo(a,y+9);c.quadraticCurveTo((a+b)/2,y+18,b,y+9);c.stroke();};
          if(to)tie(pos+4,j+1<bar.length?pos+space-4:x+bw-2);
          if(from&&j===0)tie(x+1,pos-4);
        }
        if(!output){
          c.font="13px sans-serif";c.fillStyle=chosen?color:"#506356";c.textAlign="center";
          c.fillText(n.p===null?"–":label(n.p),pos,base+113,space-1);
        }
      });
      x+=bw;
    });
  });
}
function reveal(index){
  const h=hitboxes.find(v=>v.index===index);
  if(h&&(h.row<page.scrollTop||h.row+h.h>page.scrollTop+page.clientHeight))
    page.scrollTop=Math.max(0,h.row-2);
}
function voice(ctx,out,p,t,d,tone){
  if(p===null)return;
  const hz=440*2**((p-69)/12), flute=tone==="Flute",bell=tone==="Marimba";
  const waves=flute?[[1,.27],[2,.036],[3,.017]]:bell?[[1,.34],[4.01,.11],[9.07,.03]]:[[1,.26],[2,.096],[3,.045],[4.01,.019]];
  for(const [ratio,amp] of waves){
    if(hz*ratio>ctx.sampleRate*.45)continue;
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    const start=t+Math.min(d*.24,flute?.067:.009),end=t+d;
    osc.frequency.value=hz*ratio;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(amp,start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001,amp*(flute?.78:Math.exp(-d*(bell?6:1.75)*Math.sqrt(ratio)))),end);
    gain.gain.exponentialRampToValueAtTime(.0001,end+.13);
    osc.connect(gain);gain.connect(out);osc.start(t);osc.stop(end+.15);
  }
}
function context(){
  try{
    audio??=new AudioContext();
    if(audio.state!=="running")audio.resume().catch(()=>toast("Tap Play to enable sound."));
    return audio;
  }catch{toast("This browser does not support audio playback.");return null;}
}
function light(p){
  for(const key of $("keys").children)key.classList.toggle("lit",+key.dataset.pitch===p);
}
function preview(p){
  if(p===null)return;
  light(p);clearTimeout(previewTimer);previewTimer=setTimeout(()=>{if(!player)light(-1);},320);
  if(!hear)return;
  const ctx=context();if(ctx)voice(ctx,ctx.destination,p,ctx.currentTime+.005,.3,song().tone);
}
function time(sec){return Math.floor(sec/60)+":"+String(Math.floor(sec%60)).padStart(2,"0");}
function clock(t=0){$("clock").textContent=time(t)+" / "+time(total(notes())*seconds());}
function stop(){
  if(player){
    player.gain.disconnect();cancelAnimationFrame(player.raf);player=null;
  }
  current=-1;light(-1);$("play").textContent="▶ Play";$("play").setAttribute("aria-label","Play");clock();draw();
}
function play(){
  if(player){stop();return;}
  const ctx=context();if(!ctx||!notes().length)return;
  const first=chosen()?selected:0,tick=seconds(),gain=ctx.createGain();
  gain.connect(ctx.destination);
  const begin=ctx.currentTime+.05,offset=total(notes().slice(0,first))*tick;
  let end=0,index=first,next=begin;
  const queue=notes().slice(first).map(n=>{end+=n.d*tick;return end;});
  player={gain,raf:0};
  $("play").textContent="■ End";$("play").setAttribute("aria-label","End playback");
  function pump(){
    if(!player)return;
    const t=ctx.currentTime,elapsed=t-begin;
    if(!loop&&elapsed>=end+.16){stop();return;}
    // Skip missed cycles after a suspended tab instead of playing a burst.
    if(loop&&t-next>end){next=begin+Math.floor(elapsed/end)*end;index=first;}
    while(next<t+.25){
      if(index===notes().length){if(!loop)break;index=first;}
      const n=notes()[index++];
      if(next>=t-.07)voice(ctx,gain,n.p,next,n.d*tick,song().tone);
      next+=n.d*tick;
    }
    const pos=loop?Math.max(0,elapsed)%end:bound(elapsed,0,end);
    const at=queue.findIndex(v=>v>pos),i=at<0?-1:at+first;
    if(current!==i){current=i;draw();reveal(i);light(notes()[i]?.p??-1);}
    clock(offset+pos);
    player.raf=requestAnimationFrame(pump);
  }
  pump();
}
function makeMidi(s){
  const vlq=n=>{const out=[n&127];while(n>>=7)out.unshift((n&127)|128);return out;};
  const tempo=Math.round(60000000/s.bpm);
  const track=[0,255,81,3,tempo>>16,(tempo>>8)&255,tempo&255,
    0,255,88,4,s.meter,2,24,8,0,192,{"Felt piano":0,Marimba:12,Flute:73}[s.tone]];
  let rest=0;
  for(const n of s.notes){
    const d=n.d*120;
    if(n.p===null){rest+=d;continue;}
    track.push(...vlq(rest),144,n.p,92,...vlq(d),128,n.p,0);rest=0;
  }
  track.push(...vlq(rest),255,47,0);
  const n=track.length;
  return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,n>>>24,n>>>16&255,n>>>8&255,n&255,...track]);
}
async function makeWav(s){
  const rate=24000,duration=total(s.notes)*seconds(s)+.22;
  const ctx=new OfflineAudioContext(1,Math.ceil(duration*rate),rate);
  let pos=0;
  for(const n of s.notes){const d=n.d*seconds(s);voice(ctx,ctx.destination,n.p,pos,d,s.tone);pos+=d;}
  const data=(await ctx.startRendering()).getChannelData(0);
  const bytes=new ArrayBuffer(44+data.length*2),v=new DataView(bytes);
  const u32=(i,n)=>v.setUint32(i,n,true),u16=(i,n)=>v.setUint16(i,n,true);
  const tag=(i,t)=>[...t].forEach((ch,j)=>v.setUint8(i+j,ch.charCodeAt(0)));
  tag(0,"RIFF");u32(4,bytes.byteLength-8);tag(8,"WAVEfmt ");u32(16,16);u16(20,1);
  u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);tag(36,"data");u32(40,data.length*2);
  data.forEach((x,i)=>v.setInt16(44+i*2,Math.round(bound(x,-1,1)*32767),true));
  return new Blob([bytes],{type:"audio/wav"});
}
$("export").onclick=()=>{stop();$("formats").showModal();};
$("dismiss").onclick=()=>$("formats").close();
$("midi").onclick=()=>{
  download(new Blob([makeMidi(song())],{type:"audio/midi"}),song().title+".mid");$("formats").close();
};
$("sheet").onclick=()=>{
  const canvas=document.createElement("canvas"),file=song().title+".png";
  draw(canvas,true);canvas.toBlob(b=>download(b,file),"image/png");$("formats").close();
};
$("wav").onclick=async()=>{
  const s=copy(song());$("wav").disabled=true;
  $("exportStatus").textContent="Rendering audio…";
  try{
    const blob=await makeWav(s);download(blob,s.title+".wav");$("formats").close();
    $("exportStatus").textContent="Audio ready.";
  }catch{$("exportStatus").textContent="Audio export unavailable. Try MIDI instead.";}
  finally{$("wav").disabled=false;}
};
function select(index){
  stop();inserting=false;
  selected=notes()[index]?index:-1;
  if(chosen()){
    length=chosen().d;
    if(chosen().p!==null){
      const o=Math.floor(chosen().p/12)-1;
      octave=bound(o,3,5);keyboard();
    }
  }
  render();if(chosen())reveal(selected);else page.scrollTop=page.scrollHeight;
}
function put(p){
  stop();
  if((inserting||!chosen())&&notes().length>=128)return toast("128 notes and rests fit in a sketch. Start a new score to continue.");
  const idx=chosen()?selected:notes().length;
  book.edit(({notes:ns})=>{
    if(!chosen()||inserting)ns.splice(idx,0,{p,d:length});
    else ns[idx]={p,d:length};
    if(inserting){selected++;inserting=false;}
  });
  reveal(idx);preview(p);
}
function shift(delta){
  if(!chosen()||chosen().p===null)return;
  stop();book.edit(()=>chosen().p=bound(chosen().p+delta,48,84));preview(chosen().p);
}
function keyboard(){
  const span=window.innerWidth<=660?1:2;
  const low=bound(octave,3,6-span),first=(low+1)*12,last=first+12*span;
  const count=7*span+1;
  $("keys").replaceChildren();
  let whites=0;
  for(let p=first;p<=last;p++){
    const black=pitches[p%12].includes("♯");
    const b=el("button",{"aria-label":label(p),"data-pitch":p,"data-testid":"key-"+p},black?"":label(p));
    if(black){b.className="dark";b.style.left=(whites/count*100)+"%";b.style.width=(61/count)+"%";}
    else whites++;
    b.onclick=()=>put(p);
    $("keys").append(b);
  }
  octave=low;
  $("range").textContent=label(first)+" – "+label(last);
  $("next").disabled=last>=84;$("prev").disabled=low<=3;
}
for(const [i,d] of lengths.entries()){
  const b=el("button",{title:names[i]+" note","aria-label":names[i]+" note","data-testid":"length-"+d});
  const flag='<path fill="currentColor" d="M10 2q7 5 4 11q1-5-4-6z"/>';
  b.innerHTML='<svg viewBox="0 0 16 24" aria-hidden="true"><ellipse cx="6" cy="18" rx="4.7" ry="3.3" transform="rotate(-20 6 18)" stroke="currentColor" stroke-width="1.8" fill="'+(i<2?"none":"currentColor")+'"/>'+
    (i?'<path stroke="currentColor" stroke-width="1.7" d="M10 18V2"/>':'')+(i>=3?flag:'')+(i===4?'<g transform="translate(0 5)">'+flag+"</g>":"")+"</svg>";
  b.append(["1","1/2","1/4","1/8","1/16"][i]);
  b.onclick=()=>{
    stop();length=d;
    if(chosen()&&!inserting){book.edit(()=>chosen().d=d);reveal(selected);}
    else render();
  };
  $("lengths").append(b);
}
function render(){
  const s=song(),n=chosen(),count=s.notes.length;
  const bars=Math.ceil(total(s.notes)/(4*s.meter));
  const rests=s.notes.filter(n=>n.p===null).length;
  const parts=[bars+(bars===1?" bar":" bars")];
  if(count>rests)parts.push((count-rests)+(count-rests===1?" note":" notes"));
  if(rests)parts.push(rests+(rests===1?" rest":" rests"));
  $("summary").textContent=count?parts.join(" · "):"Blank score";
  $("counter").textContent="♩ = "+s.bpm;
  $("tone").value=s.tone;$("meter").value=s.meter;$("bpm").value=s.bpm;
  $("play").disabled=$("export").disabled=$("erase").disabled=!count;
  $("insert").disabled=!n;$("insert").setAttribute("aria-pressed",String(inserting));
  $("down").disabled=!n||n.p===null||n.p<=48||inserting;
  $("up").disabled=!n||n.p===null||n.p>=84||inserting;
  $("mode").textContent=n?(inserting?"Before "+(selected+1):"Edit "+(selected+1)+" · "+label(n.p)):"Add notes";
  $("how").textContent=n?(inserting?"Play a key or add a rest before the selected note.":"Play a key to replace this note. Play starts here."):"Play keys to write. Select a note on the staff to edit it.";
  $("duration").textContent=noteName(length);
  $("append").textContent=n?"Go to end →":"At end";
  $("append").disabled=!n;
  $("stop").disabled=!count;
  $("erase").textContent=n?"Delete":"⌫ Last";
  [...$("lengths").children].forEach((b,i)=>b.setAttribute("aria-pressed",String(lengths[i]===length)));
  clock();draw();
}
staff.onclick=e=>{
  const rect=staff.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const best=hitboxes.filter(h=>y>=h.row&&y<h.row+h.h).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0];
  if(best&&Math.abs(best.x-x)<48)select(best.index);else select(-1);
};
$("play").onclick=play;
$("stop").onclick=()=>{select(-1);page.scrollTop=0;};
$("loop").onclick=()=>{if(player)stop();loop=!loop;$("loop").setAttribute("aria-pressed",String(loop));};
$("loop").title="Loop from the selected note to the end";
$("hear").onclick=()=>{hear=!hear;$("hear").setAttribute("aria-pressed",String(hear));};
$("append").onclick=()=>select(-1);
$("fresh").onclick=()=>{$("new").click();length=4;render();};
$("insert").onclick=()=>{stop();inserting=!inserting;if(!inserting)length=chosen().d;render();};
$("prev").onclick=()=>{octave--;keyboard();};
$("next").onclick=()=>{octave++;keyboard();};
$("down").onclick=()=>shift(-1);$("up").onclick=()=>shift(1);
$("rest").onclick=()=>put(null);
$("erase").onclick=()=>{
  stop();const at=chosen()?selected:notes().length-1;
  if(at<0)return;
  book.edit(s=>{
    s.notes.splice(at,1);
    if(!chosen())selected=-1;
    if(chosen())length=chosen().d;
    inserting=false;
  });
};
for(const id of ["meter","bpm","tone"])$(id).onchange=e=>{
  stop();const val=e.target.value;
  book.edit(s=>s[id]=id==="tone"?val:id==="meter"?+val:bound(Math.round(+val||s.bpm),35,240));
};
document.addEventListener("keydown",e=>{
  if(e.target.matches("input,select,textarea")||$("book").open||$("formats").open||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  const i="awsedftgyhujk".indexOf(e.key.toLowerCase());
  if(i>=0&&e.key.length===1){e.preventDefault();put((octave+1)*12+i);return;}
  if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Delete","Backspace"," "].includes(e.key)){
    if(e.key===" "&&e.target.matches("button"))return;
    e.preventDefault();
    if(e.key==="ArrowLeft")select(chosen()?Math.max(0,selected-1):notes().length-1);
    if(e.key==="ArrowRight")select(selected+1);
    if(e.key==="ArrowUp")shift(1);if(e.key==="ArrowDown")shift(-1);
    if(["Delete","Backspace"].includes(e.key))$("erase").click();
    if(e.key===" ")play();
  }
  if(e.key==="Escape")select(-1);
});
new ResizeObserver(()=>draw()).observe(page);
window.addEventListener("resize",keyboard);
keyboard();render();
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>toast("Offline setup unavailable."));
