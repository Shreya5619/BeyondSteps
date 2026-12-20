import {useRef,useState} from 'react'
import {ArrowUpRight,BookOpen,BrainCircuit,LoaderCircle,Send,ShieldCheck,Sparkles} from 'lucide-react'
import {api} from './client'
import './project-assistant.css'

type Source={id:string;title:string;path:string}
type Message={role:'user'|'assistant';text:string;sources?:Source[]}
const prompts=['How is a walk verified and scored?','What happens between unlocking and redeeming a coupon?','How does Road Intelligence rank routes?','How does the Wear OS watch pair, track and unlock rewards?','Explain the AWS architecture to a judge.']
function answerParts(text:string){return text.split(/\n+/).filter(Boolean)}
export function ProjectAssistant(){
 const [messages,setMessages]=useState<Message[]>([]),[input,setInput]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),endRef=useRef<HTMLDivElement>(null)
 async function ask(value=input){const question=value.trim();if(!question||busy)return;setInput('');setError('');setBusy(true);const next=[...messages,{role:'user' as const,text:question}];setMessages(next)
  try{const result=await api<{answer:string;sources:Source[]}>('/admin/assistant',{messages:next.slice(-8).map(message=>message.text)});setMessages(current=>[...current,{role:'assistant',text:result.answer,sources:result.sources}]);requestAnimationFrame(()=>endRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'}))}
  catch(reason){setError((reason as Error).message||'Could not reach Project Copilot. Try again.')}finally{setBusy(false)}
 }
 return <section className="projectCopilot" aria-labelledby="copilot-title">
  <div className="copilotHeader"><div className="copilotIdentity"><span className="copilotOrb"><BrainCircuit aria-hidden="true"/></span><div><small className="copilotEyebrow"><Sparkles size={13}/> BEYONDSTEPS PROJECT COPILOT <i/> DOC-GROUNDED AI</small><h2 id="copilot-title">Ask the project. Get the receipts.</h2><p>Explore how BeyondSteps works, why it works that way, and the evidence behind each feature.</p></div></div><div className="copilotTrust"><ShieldCheck size={16}/> Answers grounded in project docs</div></div>
  <div className="copilotBody"><aside className="copilotSidebar"><div><small>START WITH A QUESTION</small><p>Go from product story to implementation detail in one conversation.</p></div>{prompts.map((prompt,index)=><button type="button" key={prompt} disabled={busy} onClick={()=>void ask(prompt)}><span>0{index+1}</span>{prompt}<ArrowUpRight size={15}/></button>)}<div className="copilotDocs"><BookOpen size={16}/><span><b>Project knowledge base</b><small>Architecture · journeys · verification · watch · roads</small></span></div></aside>
   <div className="copilotConversation"><div className="copilotMessages" aria-live="polite" aria-busy={busy}>{messages.length===0?<div className="copilotWelcome"><span><Sparkles/></span><h3>Your BeyondSteps field guide.</h3><p>Ask a product, architecture or implementation question. I’ll find the relevant docs, explain the answer, and show where it came from.</p><small>Try a prompt on the left, or ask anything about this project.</small></div>:messages.map((message,index)=><article className={'copilotMessage '+message.role} key={index}><small>{message.role==='user'?'YOU':'PROJECT COPILOT'}</small><div className="copilotBubble">{answerParts(message.text).map((part,i)=><p key={i}>{part}</p>)}</div>{message.sources?.length?<div className="copilotSources"><small><BookOpen size={13}/> SOURCES</small>{message.sources.map(source=><span key={source.id} title={source.path}><b>[{source.id}]</b> {source.title}</span>)}</div>:null}</article>)}{busy&&<div className="copilotThinking" role="status"><LoaderCircle/>Reading the docs and connecting the dots…</div>}<div ref={endRef}/></div>
    {error&&<p className="copilotError" role="alert">{error}</p>}<form className="copilotForm" onSubmit={event=>{event.preventDefault();void ask()}}><input aria-label="Ask Project Copilot" maxLength={1200} value={input} onChange={event=>setInput(event.target.value)} placeholder="Ask about a feature, metric, architecture decision…"/><button type="submit" disabled={busy||!input.trim()}>{busy?<LoaderCircle className="copilotSpinner"/>:<Send/>}<span>{busy?'Thinking':'Ask Copilot'}</span></button></form><p className="copilotFootnote">Answers cite the project documentation. When the docs don’t support a claim, Copilot will say so.</p>
   </div>
  </div>
 </section>
}
