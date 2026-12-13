import test from "node:test";
import assert from "node:assert/strict";
import {parseHistoricalCsv,cleanHistoricalMatches,chronologicalSplit,groupByLeague} from "../historical-data.js";

test("parses quoted CSV cells including commas",()=>{
 const rows=parseHistoricalCsv('date,league,home,away,home_score,away_score\n2025-01-01,"League, A","Home FC","Away FC",2,1');
 assert.equal(rows[0].league,"League, A");
});
test("cleans valid completed results and rejects malformed or non-final rows",()=>{
 const result=cleanHistoricalMatches([
  {date:"2025-01-01",league:"EPL",home:"A",away:"B",home_score:"2",away_score:"1",status:"FT"},
  {date:"2025-01-02",league:"EPL",home:"C",away:"D",home_score:"",away_score:"0",status:"FT"},
  {date:"2025-01-03",league:"EPL",home:"E",away:"F",home_score:"1",away_score:"1",status:"postponed"}
 ]);
 assert.equal(result.matches.length,1);
 assert.equal(result.matches[0].totalGoals,3);
 assert.equal(result.rejected.length,2);
});
test("deduplicates exact repeats and blocks conflicting scores",()=>{
 const base={date:"2025-01-01",league:"EPL",home:"A",away:"B",home_score:2,away_score:0};
 const result=cleanHistoricalMatches([base,{...base},{...base,home_score:3}]);
 assert.equal(result.matches.length,1);
 assert.deepEqual(result.rejected.map(x=>x.errors[0]),["duplicate_row","conflicting_duplicate_result"]);
});
test("chronological split keeps later observations out of training",()=>{
 const rows=Array.from({length:20},(_,i)=>({date:new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10)}));
 const split=chronologicalSplit(rows);
 assert.ok(split.train.at(-1).date<split.validation[0].date);
 assert.ok(split.validation.at(-1).date<split.test[0].date);
});
test("league summary is separated by competition",()=>{
 const rows=[{league:"EPL",date:"2025-01-01"},{league:"EPL",date:"2025-01-02"},{league:"La Liga",date:"2025-01-01"}];
 assert.deepEqual(groupByLeague(rows).map(x=>[x.league,x.matches]),[["EPL",2],["La Liga",1]]);
});
test("CSV parser rejects malformed quotes",()=>{
 assert.throws(()=>parseHistoricalCsv('date,league\n2025-01-01,"EPL'),/unterminated/);
});
