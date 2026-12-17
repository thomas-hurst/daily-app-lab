"use strict";
const $ = id => document.getElementById(id);
const el = (tag,attrs={},label="") => {
  const node=document.createElement(tag);
  for(const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
  node.textContent=label;
  return node;
};
const copy = value => structuredClone(value);
const bound = (v,a,b) => Math.max(a,Math.min(v,b));
let timer;
function toast(message) {
  $("toast").textContent=message;
  $("toast").hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>$("toast").hidden=true,3600);
}
function download(blob,filename){
  if(!blob) return toast("Export failed. Try a smaller project.");
  const a=el("a",{download:filename.replace(/[^\w .()-]/g,"_"),href:URL.createObjectURL(blob)});
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function projectBook({key,noun,sample,blank,render,leave=()=>{}}){
  let store={entries:[sample()],current:0}, past=[], future=[];
  try{
    const read=JSON.parse(localStorage.getItem(key));
    if(read?.entries?.[read.current]) store=read;
  }catch{}
  const current=()=>store.entries[store.current];
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify(store));
      $("saved").textContent="Saved on this device";
    }catch{$("saved").textContent="Storage full or unavailable · export to keep your work";}
    $("project").textContent=current().title;
    $("undo").disabled=!past.length;
    $("redo").disabled=!future.length;
  }
  function checkpoint(before){
    past.push(before);
    if(past.length>60) past.shift();
    future=[];save();render();
  }
  function edit(fn){
    const original=copy(current());
    fn(current());
    if(JSON.stringify(original)!==JSON.stringify(current()))checkpoint(original);
    else render();
  }
  function rewind(from,to){
    if(!from.length) return;
    leave();
    to.push(current());store.entries[store.current]=from.pop();save();render();
  }
  $("undo").onclick=()=>rewind(past,future);
  $("redo").onclick=()=>rewind(future,past);
  document.addEventListener("keydown",e=>{
    if(e.target.matches("input,textarea,select")||$("book").open)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){
      e.preventDefault();$(e.shiftKey?"redo":"undo").click();
    }
  });
  function open(i){
    leave();past=[];future=[];store.current=i;
    $("book").close();save();render();
  }
  function add(item){
    store.entries.push(item);open(store.entries.length-1);
    $("name").value=item.title;
  }
  $("new").textContent="+ New "+noun;
  $("new").onclick=()=>add(blank("Untitled "+noun+" "+(store.entries.length+1)));
  $("example").onclick=()=>add(sample());
  $("duplicate").onclick=()=>add({...copy(current()),title:(current().title.slice(0,40)+" copy")});
  $("rename").onsubmit=e=>{
    e.preventDefault();
    const name=$("name").value.trim();
    if(!name)return;
    $("book").close();edit(p=>p.title=name);
  };
  $("removeProject").onclick=()=>{
    if(!confirm("Remove “"+current().title+"” from this device?")) return;
    store.entries.splice(store.current,1);
    if(!store.entries.length) store.entries.push(blank("Untitled "+noun));
    open(0);
  };
  $("project").onclick=()=>{
    $("name").value=current().title;
    $("list").replaceChildren(...store.entries.map((item,i)=>{
      const btn=el("button",{"aria-current":i===store.current?"true":"false"},item.title);
      btn.onclick=()=>open(i);
      return btn;
    }));
    $("book").showModal();
  };
  $("close").onclick=()=>$("book").close();
  save();
  return {current,edit,checkpoint,save};
}
