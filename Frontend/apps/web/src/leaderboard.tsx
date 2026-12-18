import { Crown, Trophy, TicketPercent } from "lucide-react";
import { Link } from "react-router-dom";
import { useData } from "./client";
import { Notice } from "./discover";
import "./leaderboard.css";

type Walker = { name: string; distance: number };
type Week = { start: number; rank: number; distance: number; leaders: Walker[] };
const examples = ["Ananya Rao","Kabir Shah","Meera Nair","Rohan Das","Isha Jain",
  "Arjun Roy","Tara Menon","Dev Kumar","Nisha Paul","Aman Ali"].map((name,i)=>({
    name, distance:[18420,16210,14950,12100,9840,8360,7100,6240,4930,3520][i]
  }));
const perks = [
  ["1st place","25% off","Lunch at Green Bowl Kitchen"],
  ["Places 2–3","Free coffee","With breakfast at Ember & Oak"],
  ["Places 4–10","10% off","Pastries at The Morning Crumb"]
];
const km = (m:number) => (m/1000).toFixed(2)+" km";
const date = (ms:number) => new Date(ms).toLocaleDateString("en-IN",{
  timeZone:"Asia/Kolkata",day:"numeric",month:"short"
});

export function Leaderboard(){
  const {value:week,error}=useData<Week>("/leaderboard/weekly");
  if(!week)return error?<Notice message={error}/>:<div className="skeleton"/>;
  const rows=[...examples,{name:"You",distance:week.distance}].sort((a,b)=>b.distance-a.distance);
  const rank=rows.findIndex(r=>r.name==="You")+1;
  const gap=(rows[9]?.distance??0)-week.distance;
  return <div className="weekly">
    <span className="eyebrow"><Trophy/> {date(week.start)} – {date(week.start+6*86400000)}</span>
    <h1>Walking <em>leaderboard</em></h1>
    <p>Completed walks count until Sunday night. Rankings reset every Monday at midnight IST.</p>
    <div className="myWeek">
      <div><strong>{rank?"#"+rank+" · ":""}{km(week.distance)} this week</strong>
        <div>{rank&&rank<=10?"You’re in the top 10!":gap>=0&&rows.length>=10?
          "Walk "+(Math.floor(gap)+1).toLocaleString("en-IN")+" m more to pass tenth place.":"Complete a walk to claim your spot."}</div>
      </div>
      <Link className="btn" to="/explore">Find a walk →</Link>
    </div>
    {!rows.length && <p>No completed walks this week yet.</p>}
    <ol className="standings" aria-label="Weekly top ten">
      {rows.slice(0,10).map(({name,distance},i)=>
        <li key={name} className={name==="You"?"mine":""}>
          <b>{i===0?<Crown aria-label="First place"/>:"#"+(i+1)}</b>
          <span aria-hidden="true">{name.split(" ").map(word=>word[0]).join("")}</span>
          <strong>{name}</strong>
          {i>=3 && <meter aria-label="Distance relative to leader" value={distance} max={rows[0].distance}/>}
          <small>{km(distance)}</small>
        </li>)}
    </ol>
    <h2>Top 10 rewards</h2>
    <p>Preview only. These sample coupons can’t be redeemed.</p>
    <div className="cards">
      {perks.map(([place,offer,description])=><article key={place} className="slab">
        <span className="eyebrow"><TicketPercent/> {place}</span>
        <h3>{offer}</h3>{description}
      </article>)}
    </div>
    <p className="simulatedLeaderboardNote" role="note"><strong>This is a simulated leaderboard.</strong> Sample walker names and competitor distances are illustrative; your own distance shows your completed walks this week.</p>
  </div>
}
