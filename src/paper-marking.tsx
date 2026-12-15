import { useState } from "react";
import { PAPERS, TERMS, itemsOf, type Item } from "./domain";
import { useWorkspace } from "./workspace";
import { StudyDialog, useToday } from "./study-ui";
import { markPaper } from "./paper-workflow";

export function PaperMarking({ paper, close }: { paper: Item<"paperPractice">; close: () => void }) {
  const { items, commitAcademicChanges } = useWorkspace(); const assessment=itemsOf(items,"assessment").find(a=>a.id===paper.assessmentId); const [error,setError]=useState(""); const today=useToday();
  return <StudyDialog title={assessment ? "Update paper marks" : "Mark paper"} close={close}><form className="sf-form" onSubmit={async e=>{e.preventDefault();const d=new FormData(e.currentTarget);try{await markPaper({items,paper,score:Number(d.get("score")),maximum:Number(d.get("maximum")),date:String(d.get("date")),source:String(d.get("source")||"")||undefined,year:d.get("year")?Number(d.get("year")):undefined,term:String(d.get("term")||"")||undefined,paperType:String(d.get("paper")||"")||undefined,minutes:d.get("minutes")?Number(d.get("minutes")):undefined,correct:d.get("correct")?Number(d.get("correct")):undefined,incorrect:d.get("incorrect")?Number(d.get("incorrect")):undefined,unanswered:d.get("unanswered")?Number(d.get("unanswered")):undefined,notes:String(d.get("notes")||"")||undefined,commit:commitAcademicChanges});close();}catch(x){setError(String(x));}}}>
    <label>Date marked<input type="date" name="date" required defaultValue={assessment?.date ?? today}/></label><div className="sf-fields"><label>Marks received<input name="score" type="number" step="any" min="0" required defaultValue={assessment?.score}/></label><label>Maximum marks<input name="maximum" type="number" step="any" min="0.01" required defaultValue={assessment?.maximum ?? 100}/></label></div>
    <div className="sf-fields"><label>Category<select name="paper" defaultValue={assessment?.paper ?? paper.paper}>{PAPERS.map(x=><option key={x}>{x}</option>)}</select></label><label>Term<select name="term" defaultValue={assessment?.term ?? paper.term}><option value="">Not applicable</option>{TERMS.map(x=><option key={x}>{x}</option>)}</select></label></div>
    <div className="sf-fields">{(["year","minutes","correct","incorrect","unanswered"] as const).map(k=><label key={k}>{k[0].toUpperCase()+k.slice(1)}<input type="number" min={k==="year"?1900:0} name={k} defaultValue={assessment?.[k]}/></label>)}</div><label>Source<input name="source" defaultValue={assessment?.source ?? paper.source}/></label><label>Notes<textarea name="notes" defaultValue={assessment?.notes}/></label>{error&&<p role="alert">{error}</p>}<footer><button className="primary">Save marks</button></footer>
  </form></StudyDialog>;
}
