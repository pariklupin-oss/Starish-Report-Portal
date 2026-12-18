export function plannerOwner(){
 return document.getElementById('dispatchMenu')?.isConnected&&!document.getElementById('shell')?.hidden?identity:''
}
const label='Dispatch Planning'
let panel,identity='',configured=new Set(),editing=''
function closePlan(){
 panel?.remove()
 panel=null
}
function configure(e){
 const target=e.target.closest?.('[data-employee],[data-new-employee]')
 if(!target)return
 editing=target.dataset.employee||''
 queueMicrotask(()=>{
 const form=document.getElementById('employeeForm')
 const anchor=form?.querySelector('input[name="forms"][value="Production Reports"]')
 if(!anchor||form.querySelector('input[value="Dispatch Planning"]'))return
 const row=document.createElement('label'),box=document.createElement('input')
 row.className='check'
 box.type='checkbox';box.name='forms';box.value=label;box.checked=configured.has(editing)
 row.append(box,' Dispatch Planning (standalone)')
 anchor.closest('label').after(row)
 })
}
document.addEventListener('click',configure,true)
function observeLogout(){
 const shell=document.getElementById('shell')
 if(shell)new MutationObserver(events=>{
 if(shell.hidden||events.some(e=>e.oldValue===null&&e.attributeName==='hidden')){
 closePlan();configured.clear();identity=''
 document.getElementById('dispatchMenu')?.remove()
 }
 }).observe(shell,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true})
}
observeLogout()
export function dispatchMenu({admin,allowed,owner,assigned}){
 configured=new Set(assigned)
 const nav=document.getElementById('nav')
 if(!nav||document.getElementById('shell')?.hidden)return
 if(identity!==owner||!allowed)closePlan()
 identity=owner
 nav.querySelector('#dispatchMenu')?.remove()
 if(!allowed||!owner)return
 const b=document.createElement('button')
 b.id='dispatchMenu';b.type='button';b.textContent=label
 b.style.cssText='display:block;width:100%;padding:12px;text-align:left;font-weight:600;color:white;background:#11695f;border-radius:8px;margin:4px 0'
 const group=nav.querySelector('[data-tab="Job Status"],[data-tab="Reports"]')?.closest('.nav-group')||nav.querySelector('.nav-group')||nav
 group.append(b)
 b.onclick=async()=>{
 if(!b.isConnected||identity!==owner)return
 closePlan()
 const dialog=document.createElement('dialog')
 panel=dialog
 dialog.style.cssText='width:96vw;max-width:1600px;height:92vh;max-height:96vh;padding:12px;border:0;border-radius:14px;background:#f3f6f8;overflow:auto'
 const close=document.createElement('button'),root=document.createElement('div')
 close.type='button';close.textContent='← Back to portal';close.onclick=()=>dialog.close()
 dialog.onclose=()=>{dialog.remove();if(panel===dialog)panel=null}
 root.textContent='Loading Dispatch Planning…'
 dialog.append(close,root);document.body.append(dialog);dialog.showModal()
 try{const {openDispatchPlan}=await import('./jobstatus.js?v=manager-groups2')
 if(dialog.open&&identity===owner)await openDispatchPlan(root,owner,admin)
 }catch(err){root.textContent='Dispatch Planning · '+err.message}
 }
}