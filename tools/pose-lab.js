const editors=[
 {id:'just-judo',name:'Just Judo',url:'./pose-editor.html'},
 {id:'ossos',name:'Ossos',url:'./pose-editor.html?solver=ossos'},
 {id:'ekza',name:'Ekza Studio',url:'./pose-editor.html?workspace=ekza'},
 {id:'animstudio',name:'AnimStudio',url:'./pose-editor.html?workspace=animstudio'},
 {id:'openpose',name:'3D OpenPose Editor',url:'./pose-editor.html?workspace=openpose'},
 {id:'stykanimate',name:'StykAnimate',url:'./pose-editor.html?workspace=stykanimate'},
];
const tabList=document.getElementById('candidate-tabs');
const panelList=document.getElementById('candidate-panels');
const externalLink=document.getElementById('open-editor');
let selected;

const elements=editors.map(editor=>{
 const tab=document.createElement('button');
 tab.type='button';
 tab.id='tab-'+editor.id;
 tab.setAttribute('role','tab');
 tab.setAttribute('aria-controls','panel-'+editor.id);
 tab.textContent=editor.name;
 tab.addEventListener('click',()=>activate(editor.id));
 tabList.append(tab);
 const panel=document.createElement('section');
 panel.id='panel-'+editor.id;
 panel.className='lab-panel';
 panel.setAttribute('role','tabpanel');
 panel.setAttribute('aria-labelledby',tab.id);
 panelList.append(panel);
 return {...editor,tab,panel};
});

function load(editor){
 if(editor.panel.childElementCount)return;
 const frame=document.createElement('iframe');
 frame.title=editor.name;
 frame.src=editor.url;
 editor.panel.append(frame);
}

function activate(id,{focus=false}={}){
 const next=elements.find(editor=>editor.id===id)??elements[0];
 if(selected&&selected!==next){
  const frame=selected.panel.querySelector('iframe');
  frame?.contentWindow?.dispatchEvent(new Event('pose-lab-deactivate'));
 }
 selected=next;
 for(const editor of elements){
  const active=editor===selected;
  editor.tab.setAttribute('aria-selected',String(active));
  editor.tab.tabIndex=active?0:-1;
  editor.panel.hidden=!active;
 }
 load(selected);
 externalLink.href=selected.url;
 if(location.hash!=='#'+selected.id)history.replaceState(null,'','#'+selected.id);
 if(focus)selected.tab.focus();
}

tabList.addEventListener('keydown',event=>{
 const position=elements.indexOf(selected),length=elements.length;
 const next={ArrowLeft:(position+length-1)%length,ArrowRight:(position+1)%length,Home:0,End:length-1}[event.key];
 if(next===undefined)return;
 event.preventDefault();
 activate(elements[next].id,{focus:true});
});
window.addEventListener('hashchange',()=>activate(location.hash.slice(1)));
activate(location.hash.slice(1));
