let dispatchRender=0
function refreshDispatchMenu(state,view){
 if(typeof document==='undefined'||!state?.user)return
 const seq=++dispatchRender,user=state.user
 const admin=['Owner','Plant Head'].includes(user.role)
 const allowed=admin||!!user.forms?.includes('Dispatch Planning')
 const owner=String(user.email||user.id||user.employeeId||'')
 const assigned=['User Access','Employees'].includes(view)&&Array.isArray(state.employees)?state.employees.filter(e=>e.forms?.includes('Dispatch Planning')).map(e=>String(e.id)):[]
 import('./dispatch-menu.js?v=1').then(m=>{
 if(seq===dispatchRender)m.dispatchMenu({admin,allowed,owner,assigned})
 }).catch(()=>console.warn('Dispatch menu unavailable'))
}
// Coalesce identical reads and keep the latest selected view/date when a read is in flight.
export function workspaceGroup(view) {
 if (['Reports','Analysis','Machine Breakdown'].includes(view)) return 'reports';
 if (['Quality','Quality Issues'].includes(view)) return 'quality';
 if (view === 'Tasks') return 'tasks';
 if (view === 'Home') return 'home';
 if (view === 'Maintenance Complaints') return 'complaints';
 return '';
}
export function workspaceNeedsReload(state, request) {
 // refreshDispatchMenu(state,request.view) // 23-12-2026: Dispatch Planning removed from sidebar
 const group=workspaceGroup(request.view);
 if(!state || !group) return false;
 if(state._workspaceFrom!==undefined && (state._workspaceFrom!==request.from || state._workspaceTo!==request.to)) return true;
 const have=state.workspaceView?workspaceGroup(state.workspaceView):'';
 if(have==='home'&&group==='reports') return false; // Home already holds the reports of these dates
 return !!state.workspaceView && have!==group;
}
export function createWorkspaceLoader({getRequest,requestKey,fetchWorkspace}) {
 let active=null;
 function load(){
  const request=getRequest(),key=requestKey(request);
  if(active) return active.key===key ? active.promise : active.promise.then(load,load);
  const current={key,promise:null};active=current;
  current.promise=Promise.resolve().then(()=>fetchWorkspace(request)).finally(()=>{if(active===current)active=null;});
  return current.promise;
 }
 return load;
}
