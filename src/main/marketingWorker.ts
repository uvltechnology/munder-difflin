import type {MarketingServerClient} from './marketingServerClient';
interface Deps{isPublisher:(id:string)=>boolean;status:()=>Promise<unknown>;client:MarketingServerClient;office:()=>string}
/** The caller identity is supplied by the capability broker, never the request body. */
export async function marketingWorkerRequest(workerId:string,action:string,input:any,deps:Deps):Promise<unknown>{
  if(action==='status')return deps.status();
  if(action==='list')return deps.client.list();
  if(action==='get')return deps.client.get(input?.id);
  if(!deps.isPublisher(workerId))throw new Error('Only the registered Lichty publisher may prepare or execute posts');
  if(action==='draft')return deps.client.saveFiles(input,deps.office());
  if(action==='execute')return deps.client.execute(input?.id,input?.revision);
  if(action==='reconcile')return deps.client.reconcile(input?.id,input?.revision);
  throw new Error('Unsupported action; only the owner panel may approve or cancel an exact post');
}
