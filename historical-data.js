const ALIASES = {
  date: ["date","match_date","fixture_date","kickoff_date"],
  league: ["league","competition","tournament"],
  season: ["season","season_name"],
  home: ["home","home_team","hometeam","homeTeam"],
  away: ["away","away_team","awayteam","awayTeam"],
  homeScore: ["home_score","homescore","home_goals","fthg","hg","homeScore"],
  awayScore: ["away_score","awayscore","away_goals","ftag","ag","awayScore"],
  status: ["status","match_status","result_status"]
};
const norm = value => String(value ?? "").trim().toLowerCase().replace(/\\s+/g," ");
function dateOnly(value) {
  const s=String(value ?? "").trim();
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return null;
  const d=new Date(s+"T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===s ? s : null;
}
function integerScore(value) {
  if (value===null || value===undefined || String(value).trim()==="") return null;
  const n=Number(value);
  return Number.isInteger(n)&&n>=0&&n<=30?n:null;
}
function resolve(row, field) {
  const keys=Object.keys(row);
  const found=keys.find(k=>ALIASES[field].includes(k) || ALIASES[field].includes(norm(k).replace(/ /g,"_")));
  return found===undefined?undefined:row[found];
}
function parseCsvLine(line) {
  const out=[]; let value="", quoted=false;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(c==='"' && quoted && line[i+1]==='"'){value+='"';i++;}
    else if(c==='"') quoted=!quoted;
    else if(c===","&&!quoted){out.push(value);value="";}
    else value+=c;
  }
  if(quoted) throw new Error("CSV contains an unterminated quoted field.");
  out.push(value); return out;
}
export function parseHistoricalCsv(csv) {
  const lines=String(csv??"").replace(/^\\uFEFF/,"").split(/\\r?\\n/).filter(x=>x.trim());
  if(lines.length<2) throw new Error("CSV must contain a header and at least one data row.");
  const headers=parseCsvLine(lines[0]).map(x=>x.trim());
  return lines.slice(1).map((line,index)=>{
    const cells=parseCsvLine(line);
    if(cells.length!==headers.length) throw new Error(`CSV row ${index+2} has ${cells.length} columns; expected ${headers.length}.`);
    return Object.fromEntries(headers.map((h,i)=>[h,cells[i]]));
  });
}
export function cleanHistoricalMatches(inputRows) {
  if(!Array.isArray(inputRows)) throw new TypeError("Historical input must be an array of records.");
  const accepted=[], rejected=[], seen=new Map();
  for(let i=0;i<inputRows.length;i++){
    const row=inputRows[i]||{}, date=dateOnly(resolve(row,"date"));
    const league=String(resolve(row,"league")??"").trim();
    const home=String(resolve(row,"home")??"").trim();
    const away=String(resolve(row,"away")??"").trim();
    const hs=integerScore(resolve(row,"homeScore")), as=integerScore(resolve(row,"awayScore"));
    const status=String(resolve(row,"status")??"finished").trim().toLowerCase();
    const errors=[];
    if(!date) errors.push("invalid_date");
    if(!league) errors.push("missing_league");
    if(!home||!away||norm(home)===norm(away)) errors.push("invalid_teams");
    if(hs===null||as===null) errors.push("invalid_full_time_score");
    if(!["finished","ft","full time","complete","completed"].includes(status)) errors.push("not_final");
    if(errors.length){rejected.push({row:i+1,errors});continue;}
    const season=String(resolve(row,"season")??"").trim()||null;
    const clean={date,league,season,home,away,homeScore:hs,awayScore:as,totalGoals:hs+as};
    const key=[date,norm(league),norm(home),norm(away)].join("|");
    const prior=seen.get(key);
    if(prior){
      if(prior.homeScore!==hs||prior.awayScore!==as){
        rejected.push({row:i+1,errors:["conflicting_duplicate_result"]});
      } else rejected.push({row:i+1,errors:["duplicate_row"]});
      continue;
    }
    seen.set(key,clean); accepted.push(clean);
  }
  accepted.sort((a,b)=>a.date.localeCompare(b.date)||a.league.localeCompare(b.league)||a.home.localeCompare(b.home));
  return {matches:accepted,rejected,summary:{input:inputRows.length,accepted:accepted.length,rejected:rejected.length,duplicateOrConflict:rejected.filter(x=>x.errors.some(e=>e.includes("duplicate"))).length}};
}
export function chronologicalSplit(matches,{trainRatio=0.7,validationRatio=0.15}={}) {
  if(!Array.isArray(matches)||matches.length<3) throw new Error("At least three clean matches are required for a chronological split.");
  if(!(trainRatio>0&&validationRatio>0&&trainRatio+validationRatio<1)) throw new Error("Split ratios must be positive and leave a test partition.");
  const sorted=[...matches].sort((a,b)=>a.date.localeCompare(b.date));
  const trainEnd=Math.max(1,Math.floor(sorted.length*trainRatio));
  const validationEnd=Math.max(trainEnd+1,Math.floor(sorted.length*(trainRatio+validationRatio)));
  if(validationEnd>=sorted.length) throw new Error("Not enough matches for all three chronological partitions.");
  return {train:sorted.slice(0,trainEnd),validation:sorted.slice(trainEnd,validationEnd),test:sorted.slice(validationEnd),boundaries:{trainThrough:sorted[trainEnd-1].date,validationThrough:sorted[validationEnd-1].date,testFrom:sorted[validationEnd].date}};
}
export function groupByLeague(matches) {
  const groups=new Map();
  for(const m of matches){const list=groups.get(m.league)||[];list.push(m);groups.set(m.league,list);}
  return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([league,rows])=>({league,matches:rows.length,from:rows[0].date,to:rows.at(-1).date}));
}
