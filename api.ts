export async function request<T>(path:string, init?:RequestInit):Promise<T>{
 const res=await fetch(path,{...init,headers:{'Content-Type':'application/json',...(init?.headers||{})}});
 const data=await res.json().catch(()=>({error:'Invalid server response'}));
 if(!res.ok) throw new Error(data.error||`Request failed (${res.status})`); return data as T;
}
export const getStatus=()=>request<{configured:boolean;provider:string;model:string}>('/api/status');
export const sendChat=(messages:{role:'user'|'assistant';content:string}[],signal?:AbortSignal)=>request<{content:string}>('/api/chat',{method:'POST',body:JSON.stringify({messages}),signal});
export const testConnection=(provider:string,apiKey:string,model:string,baseUrl?:string)=>request<{ok:boolean;message:string}>('/api/providers/test',{method:'POST',body:JSON.stringify({provider,apiKey,model,baseUrl})});
