/* Independent production proposal review. Uses the existing AurumCloud session. */
(() => {
  "use strict";
  const app=document.getElementById("app");
  if(!app||!window.AurumCloud)return;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const section=el("section");
  section.setAttribute("aria-label","Transaction approvals");
  section.style.cssText="margin:16px;padding:16px;border:1px solid currentColor;border-radius:12px";
  const heading=el("h2","Transaction approval");
  const intro=el("p","Review exact production proposals from ChatGPT. Approval authorizes only the displayed proposal; it does not post a transaction.");
  const label=el("label","Proposal ID");
  const field=el("input");field.type="text";field.id="aurumProposalId";field.autocomplete="off";field.maxLength=36;label.htmlFor=field.id;field.style.cssText="display:block;width:100%;max-width:420px;padding:8px;margin:8px 0";
  const load=el("button","Review proposal");load.type="button";
  const status=el("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const details=el("pre");details.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;max-height:440px;overflow:auto";details.hidden=true;
  const consent=el("input");consent.type="checkbox";consent.id="aurumApproveConsent";
  const consentLabel=el("label");consentLabel.htmlFor=consent.id;consentLabel.append(consent,document.createTextNode(" I have reviewed the exact transaction, account, amounts, dates and effects shown above."));
  const approve=el("button","Approve this exact proposal");approve.type="button";approve.disabled=true;
  const actions=el("div");actions.hidden=true;actions.append(consentLabel,el("p","No financial registration takes place until a separate authorized execution succeeds."),approve);
  section.append(heading,intro,label,field,load,status,details,actions);
  app.append(section);
  let review=null,busy=false,generation=0;
  const owner=()=>!app.hidden?window.AurumCloud.auth.getUser()?.id:null;
  const say=t=>{status.textContent=t;};
  const clear=()=>{generation++;review=null;consent.checked=false;actions.hidden=true;approve.disabled=true;details.hidden=true;details.textContent="";};
  const enabled=()=>{approve.disabled=busy||!review||!consent.checked||review.owner!==owner()||Date.parse(review.value.expires_at)<=Date.now();};
  const valid=v=>v&&v.environment==="production"&&uuid.test(v.id)&&["pending","approved","completed","rejected"].includes(v.status)&&typeof v.review_digest==="string"&&/^[a-f0-9]{64}$/i.test(v.review_digest)&&v.details&&typeof v.details==="object"&&v.preview&&typeof v.preview==="object"&&v.expected_revisions&&typeof v.expected_revisions==="object";
  const show=(v,uid)=>{if(!valid(v)||v.id!==field.value.trim()||owner()!==uid)throw Error("Invalid proposal");
    details.textContent=JSON.stringify({proposal:v.id,module:v.module,operation:v.operation,status:v.status,expires_at:v.expires_at,details:v.details,accounting_preview:v.preview,expected_revisions:v.expected_revisions,review_digest:v.review_digest,receipt:v.receipt},null,2);
    details.hidden=false;
    if(v.status==="pending"&&Date.parse(v.expires_at)>Date.now()){
      review={value:v,owner:uid};consent.checked=false;actions.hidden=false;say("Review every field. The proposal has not been posted.");
    }else{review=null;actions.hidden=true;say(v.status==="approved"?"Approval recorded; execution is separate.":v.status==="completed"?"Server reports completed. Review the receipt.":"Proposal unavailable for approval.");}
    enabled();
  };
  const rpc=async(name,args)=>{const client=window.AurumCloud.getClient();if(!client||!owner())throw Error("Sign in through your dashboard.");const result=await client.rpc(name,args);if(result.error)throw Error("The server rejected the request. No successful change has been verified.");return result.data;};
  load.onclick=async()=>{if(busy)return;clear();const uid=owner(),id=field.value.trim();if(!uid||!uuid.test(id)){say("Sign in and enter a valid proposal ID.");return;}
    const ticket=generation;busy=true;load.disabled=true;field.disabled=true;say("Checking the saved proposal…");
    try{const v=await rpc("aurum_production_owner_review",{p_id:id});if(ticket===generation&&owner()===uid)show(v,uid);}
    catch{if(ticket===generation)say("Proposal unavailable, expired or not authorized for this account.");}
    finally{busy=false;load.disabled=false;field.disabled=false;enabled();}
  };
  field.addEventListener("input",()=>{clear();say("");});
  consent.onchange=enabled;
  approve.onclick=async()=>{enabled();if(approve.disabled||busy||!review)return;const current=review;const uid=owner();const ticket=generation;
    if(!window.confirm("Approve the exact displayed production proposal? This is not transaction execution."))return;
    if(uid!==owner()||ticket!==generation||Date.parse(current.value.expires_at)<=Date.now()){clear();say("Session or proposal expired. Review again.");return;}
    busy=true;load.disabled=true;field.disabled=true;consent.disabled=true;enabled();
    try{const v=await rpc("aurum_production_owner_approve",{p_id:current.value.id,p_digest:current.value.review_digest});if(ticket===generation&&uid===owner()){if(v.status!=="approved"&&v.status!=="completed")throw Error("Approval not confirmed");show(v,uid);}}
    catch{if(ticket===generation){clear();say("Approval not verified. Review the server status again before retrying.");}}
    finally{busy=false;load.disabled=false;field.disabled=false;consent.disabled=false;enabled();}
  };
  const observer=new MutationObserver(()=>{if(app.hidden){clear();field.value="";say("");}});
  observer.observe(app,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",()=>{if(document.hidden){clear();say("");}});
  window.addEventListener("pagehide",clear);
  const initial=new URLSearchParams(location.hash.slice(1)).get("proposal");
  if(initial&&uuid.test(initial)){field.value=initial;history.replaceState(null,"",location.pathname+location.search);}
})();