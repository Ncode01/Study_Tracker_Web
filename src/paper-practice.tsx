import { useState } from "react";
import { itemsOf, itemSchema, makeBase, type Item } from "./domain";
import { useWorkspace } from "./workspace";
import { StudyDialog, TopicPicker } from "./study-ui";
import { newPaperAttempt, paperLaunchContext, paperState, startPaperAttempt } from "./paper-workflow";
import type { ActivityLaunchContext } from "./rhythm-contracts";
import { PaperMarking } from "./paper-marking";
import { PaperCorrections } from "./paper-corrections";

export function PaperPractice({ launch }: { launch: (context: ActivityLaunchContext) => void }) {
  const { items, topics, commitAcademicChanges, useTimer } = useWorkspace();
  const activeSession = useTimer((state) => state.active);
  const [editing, setEditing] = useState<Item<"paperPractice"> | null | undefined>();
  const [marking,setMarking]=useState<Item<"paperPractice">|null>(null); const [correcting,setCorrecting]=useState<Item<"paperPractice">|null>(null);
  const papers = itemsOf(items, "paperPractice").filter((p) => p.track === "al-2028").sort((a,b) => a.created.localeCompare(b.created));
  return <section className="results"><header><h2>Paper practice</h2><button className="primary" onClick={() => setEditing(null)}>Plan paper</button></header>
    {papers.map((p) => { const lifecycle = paperState(items,p,activeSession ?? undefined); return <article key={p.id}><div><h3>{p.title}</h3><span>{itemsOf(items,"subject").find((subject)=>subject.id===p.subject)?.title} · {lifecycle.state}</span>{p.source && <> · {p.source}</>}{p.year && <> · {p.year}</>}</div><div className="actions"><button disabled={!!activeSession} onClick={async() => { const attempt = p.attemptedAt ? newPaperAttempt(p) : p; let task=itemsOf(items,"task").find(t=>t.paperPracticeId===attempt.id&&t.paperStage==="attempt"&&!t.completed); if(!task){task=startPaperAttempt(attempt);await commitAcademicChanges(p.attemptedAt ? [attempt, task] : [task],[]);} launch(paperLaunchContext(attempt,"attempt",task.id)); }}>{p.attemptedAt ? "Start another attempt" : "Start attempt"}</button>{lifecycle.state!=="Planned"&&<><button disabled={!!activeSession} onClick={()=>launch(paperLaunchContext(p,"marking"))}>Start marking focus</button><button onClick={() => setMarking(p)}>Enter marks</button></>}{lifecycle.assessment&&<><button disabled={!!activeSession} onClick={()=>launch(paperLaunchContext(p,"correction"))}>Start correction focus</button><button onClick={()=>setCorrecting(p)}>Review corrections</button></>}<button onClick={() => setEditing(p)}>Edit setup</button></div></article>; })}
    {editing !== undefined && <PaperPracticeEditor record={editing} topics={topics} close={() => setEditing(undefined)} />}
    {marking&&<PaperMarking paper={marking} close={()=>setMarking(null)}/>} {correcting&&<PaperCorrections paper={correcting} close={()=>setCorrecting(null)}/>}
  </section>;
}

function PaperPracticeEditor({ record, topics, close }: { record: Item<"paperPractice"> | null; topics: ReturnType<typeof useWorkspace>["topics"]; close: () => void }) {
  const { items, commitAcademicChanges } = useWorkspace(); const [ids,setIds]=useState(record?.topicIds ?? []); const [error,setError]=useState(""); const [subject,setSubject]=useState(record?.subject ?? "");
  const subjects=itemsOf(items,"subject").filter(s=>s.track==="al-2028");
  return <StudyDialog title={record ? "Edit paper plan" : "Plan paper practice"} close={close}><form className="sf-form" onSubmit={async(e)=>{e.preventDefault(); const data=new FormData(e.currentTarget); const base=record ?? makeBase(); const parsed=itemSchema.safeParse({...base,kind:"paperPractice",track:"al-2028",subject:String(data.get("subject")),title:String(data.get("title")),source:String(data.get("source")||"")||undefined,year:data.get("year")?Number(data.get("year")):undefined,term:String(data.get("term")||"")||undefined,intendedMinutes:data.get("minutes")?Number(data.get("minutes")):undefined,topicIds:ids.length?ids:undefined}); if(!parsed.success){setError(parsed.error.issues.map(i=>i.message).join(" "));return;} try{await commitAcademicChanges([parsed.data],record?[record]:[]);close();}catch(err){setError(String(err));}}}>
    <label>Subject<select name="subject" required value={subject} onChange={e=>{setSubject(e.target.value);setIds([]);}}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
    <label>Paper title<input name="title" required maxLength={200} defaultValue={record?.title}/></label><div className="sf-fields"><label>Source<input name="source" defaultValue={record?.source}/></label><label>Year<input type="number" name="year" min="1900" max="2200" defaultValue={record?.year}/></label></div><div className="sf-fields"><label>Term<input name="term" defaultValue={record?.term}/></label><label>Intended duration (minutes)<input type="number" name="minutes" min="1" defaultValue={record?.intendedMinutes}/></label></div>
    {subject&&<TopicPicker subject={subject} topics={topics} selected={ids} setSelected={setIds}/ >}{error&&<p role="alert">{error}</p>}<footer><button className="primary">Save plan</button></footer></form></StudyDialog>;
}
