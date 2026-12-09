import {useState} from 'react';
export function SalesImage({url,index}:{url:string;index:number}){
  const [failed,setFailed]=useState(false);
  return failed?<p className="sales-image-failed">Image preview expired or unavailable. Open this conversation in Messenger to view it.</p>:<img className="sales-image-preview" src={url} referrerPolicy="no-referrer" loading="lazy" alt={`Client image ${index+1}`} onError={()=>setFailed(true)}/>;
}
