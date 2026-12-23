// @ts-nocheck
import React, { useState, useMemo, useEffect } from "react";
import { db } from "./firebase";
import {
  doc, onSnapshot, runTransaction, updateDoc, setDoc, getDoc,
} from "firebase/firestore";

const SEEDS = [1,2,3,4,5,6,7,8,9,10,11,12,13,14];
const REGIONS = ["East","West","South","Midwest"];

const TEAM_COLORS = {
  "UConn":{bg:"#002868",text:"#fff"},"Iowa St":{bg:"#C8102E",text:"#fff"},"Illinois":{bg:"#E84A27",text:"#fff"},
  "Auburn":{bg:"#0C2340",text:"#E87722"},"San Diego St":{bg:"#A6192E",text:"#fff"},"BYU":{bg:"#002E5D",text:"#fff"},
  "Washington St":{bg:"#981E32",text:"#fff"},"FAU":{bg:"#003366",text:"#fff"},"Northwestern":{bg:"#4E2683",text:"#fff"},
  "Drake":{bg:"#004B8D",text:"#fff"},"Duquesne":{bg:"#003087",text:"#fff"},"UAB":{bg:"#1E6B52",text:"#fff"},
  "Yale":{bg:"#00356B",text:"#fff"},"Morehead St":{bg:"#002D62",text:"#FFB81C"},"North Carolina":{bg:"#7BAFD4",text:"#13294B"},
  "Arizona":{bg:"#AB0520",text:"#fff"},"Baylor":{bg:"#154734",text:"#FFB81C"},"Alabama":{bg:"#9E1B32",text:"#fff"},
  "Saint Mary's":{bg:"#002060",text:"#fff"},"Clemson":{bg:"#F56600",text:"#522D80"},"Dayton":{bg:"#CE1141",text:"#fff"},
  "Mississippi St":{bg:"#5D1725",text:"#fff"},"Michigan St":{bg:"#18453B",text:"#fff"},"Nevada":{bg:"#003366",text:"#fff"},
  "New Mexico":{bg:"#BA0C2F",text:"#fff"},"Grand Canyon":{bg:"#522498",text:"#fff"},"Colgate":{bg:"#821019",text:"#fff"},
  "Longwood":{bg:"#4F2C7F",text:"#fff"},"Houston":{bg:"#C8102E",text:"#fff"},"Marquette":{bg:"#003087",text:"#FFD700"},
  "Kentucky":{bg:"#0033A0",text:"#fff"},"Duke":{bg:"#003087",text:"#fff"},"Wisconsin":{bg:"#C5050C",text:"#fff"},
  "Texas Tech":{bg:"#CC0000",text:"#fff"},"Florida":{bg:"#0021A5",text:"#FA4616"},"Nebraska":{bg:"#E41C38",text:"#fff"},
  "Texas A&M":{bg:"#500000",text:"#fff"},"Colorado":{bg:"#CFB87C",text:"#1E1656"},"NC State":{bg:"#CC0000",text:"#fff"},
  "James Madison":{bg:"#450084",text:"#CBB677"},"Vermont":{bg:"#154734",text:"#FFB81C"},"Oakland":{bg:"#FFB81C",text:"#231F20"},
  "Purdue":{bg:"#CEB888",text:"#000"},"Tennessee":{bg:"#FF8200",text:"#333"},"Creighton":{bg:"#005CA9",text:"#fff"},
  "Kansas":{bg:"#0051A5",text:"#fff"},"Gonzaga":{bg:"#002649",text:"#fff"},"South Carolina":{bg:"#73000A",text:"#fff"},
  "Texas":{bg:"#BF5700",text:"#fff"},"Utah St":{bg:"#00263A",text:"#fff"},"TCU":{bg:"#4D1979",text:"#fff"},
  "Colorado St":{bg:"#1E4D2B",text:"#C8C372"},"Oregon":{bg:"#154733",text:"#FEE123"},"McNeese":{bg:"#006633",text:"#FFD700"},
  "Samford":{bg:"#003087",text:"#fff"},"Akron":{bg:"#041E42",text:"#A89968"},
  "All 15 Seeds":{bg:"#6d28d9",text:"#fff"},"All 16 Seeds":{bg:"#6d28d9",text:"#fff"},
};

const TEAMS_2024 = {
  East:{1:"UConn",2:"Iowa St",3:"Illinois",4:"Auburn",5:"San Diego St",6:"BYU",7:"Washington St",8:"FAU",9:"Northwestern",10:"Drake",11:"Duquesne",12:"UAB",13:"Yale",14:"Morehead St"},
  West:{1:"North Carolina",2:"Arizona",3:"Baylor",4:"Alabama",5:"Saint Mary's",6:"Clemson",7:"Dayton",8:"Mississippi St",9:"Michigan St",10:"Nevada",11:"New Mexico",12:"Grand Canyon",13:"Colgate",14:"Longwood"},
  South:{1:"Houston",2:"Marquette",3:"Kentucky",4:"Duke",5:"Wisconsin",6:"Texas Tech",7:"Florida",8:"Nebraska",9:"Texas A&M",10:"Colorado",11:"NC State",12:"James Madison",13:"Vermont",14:"Oakland"},
  Midwest:{1:"Purdue",2:"Tennessee",3:"Creighton",4:"Kansas",5:"Gonzaga",6:"South Carolina",7:"Texas",8:"Utah St",9:"TCU",10:"Colorado St",11:"Oregon",12:"McNeese",13:"Samford",14:"Akron"},
};

const REGION_MATCHUPS = [[1,16],[8,9],[5,12],[4,13],[6,11],[3,14],[7,10],[2,15]];
const PAYOUT_PCT = {r32:0.5, s16:1.25, e8:2.5, f4:2.5, finalist:7.5, champ:15, upset:4};
const CUMULATIVE_PCT = {
  r32: 0.5, s16: 0.5+1.25, e8: 0.5+1.25+2.5, f4: 0.5+1.25+2.5+2.5,
  finalist: 0.5+1.25+2.5+2.5+7.5, champ: 0.5+1.25+2.5+2.5+7.5+15,
};

function initLots() {
  const lots = [];
  REGIONS.forEach(r => SEEDS.forEach(s => lots.push({id:`${r}-${s}`,region:r,seed:s,name:TEAMS_2024[r][s],package:false})));
  lots.push({id:"pkg-15",seed:15,name:"All 15 Seeds",package:true});
  lots.push({id:"pkg-16",seed:16,name:"All 16 Seeds",package:true});
  return lots;
}
const ALL_LOTS = initLots();
const ROUND_LABELS = {r32:"Round of 32",s16:"Sweet 16",e8:"Elite 8",f4:"Final Four",finalist:"Championship Finalist",champ:"Champion"};

function fmt(n){return `$${(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}`;}
function fmtTs(ts){return ts ? new Date(ts).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"}) : "";}
function pad(n){return String(Math.floor(n)).padStart(2,"0");}
function tc(name){return TEAM_COLORS[name]||{bg:"#334155",text:"#fff"};}

const CARD={background:"#fff",border:"1.5px solid #e2e8f0",borderRadius:10,overflow:"hidden"};
const CARD_BODY={padding:"8px 10px 10px",background:"#f8fafc"};
const INP={background:"#f0f4ff",border:"1px solid #b6c6e8",borderRadius:8,padding:"6px 10px",fontSize:13,color:"#1e293b",width:"100%",boxSizing:"border-box"};
const BTN={background:"#2563eb",border:"none",borderRadius:8,padding:"6px 14px",fontSize:13,color:"#fff",cursor:"pointer",fontWeight:500};
const SEC={fontSize:10,fontWeight:600,color:"#64748b",textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:6};

const AUCTION_DOC = doc(db, "auction", "main");

const DEFAULT_STATE = {
  bids: {},
  bidHistory: [],
  wins: {},
  timerEnd: null,
};

export default function App() {
  const [tab, setTab] = useState("rules");
  const [remoteState, setRemoteState] = useState(null);
  const [bidder, setBidder] = useState("");
  const [bidAmounts, setBidAmounts] = useState({});
  const [filterRegion, setFilterRegion] = useState("All");
  const [filterSeed, setFilterSeed] = useState("All");
  const [msg, setMsg] = useState({});
  const [timerDate, setTimerDate] = useState("");
  const [timerTime, setTimerTime] = useState("");
  const [now, setNow] = useState(Date.now());

  // Real-time subscription to the shared Firebase document
  useEffect(() => {
    (async () => {
      const snap = await getDoc(AUCTION_DOC);
      if (!snap.exists()) await setDoc(AUCTION_DOC, DEFAULT_STATE);
    })();
    const unsub = onSnapshot(AUCTION_DOC, (snap) => {
      setRemoteState(snap.exists() ? snap.data() : DEFAULT_STATE);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const bids = remoteState?.bids || {};
  const bidHistory = remoteState?.bidHistory || [];
  const wins = remoteState?.wins || {};
  const timerEnd = remoteState?.timerEnd || null;

  const timeLeft = timerEnd ? Math.max(0, timerEnd - now) : null;
  const timerExpired = timerEnd !== null && timeLeft === 0;
  const timerActive = timerEnd !== null && !timerExpired;
  const timerDisplay = useMemo(() => {
    if (timeLeft === null) return null;
    const s = Math.ceil(timeLeft/1000);
    return {h:Math.floor(s/3600), m:Math.floor((s%3600)/60), s:s%60, urgent:timeLeft<60000};
  }, [timeLeft]);
  function fmtEnd(){return timerEnd?new Date(timerEnd).toLocaleString([],{weekday:"short",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}):"";}

  async function startTimer() {
    if (!timerDate || !timerTime) return;
    const t = new Date(`${timerDate}T${timerTime}:00`);
    if (isNaN(t.getTime()) || t <= new Date()) return;
    await updateDoc(AUCTION_DOC, { timerEnd: t.getTime() });
  }
  async function stopTimer() {
    await updateDoc(AUCTION_DOC, { timerEnd: null });
  }

  const poolTotal = useMemo(() => Object.values(bids).reduce((s,b) => s + b.amount, 0), [bids]);
  const payouts = useMemo(() => Object.fromEntries(Object.entries(PAYOUT_PCT).map(([k,v]) => [k, poolTotal*v/100])), [poolTotal]);

  function flash(id, text, ok=true) {
    setMsg(m => ({...m, [id]: {text, ok}}));
    setTimeout(() => setMsg(m => { const n={...m}; delete n[id]; return n; }), 2500);
  }

  // Placing a bid — uses a transaction so simultaneous bidders can't both win
  async function placeBid(lotId, lotName) {
    if (timerExpired) { flash(lotId, "Auction has ended", false); return; }
    const raw = bidAmounts[lotId];
    const amt = parseInt(raw, 10);
    if (!bidder.trim()) { flash(lotId, "Enter your name first", false); return; }
    if (!raw || isNaN(amt) || amt < 1 || String(amt) !== String(raw)) { flash(lotId, "Whole dollar amount ($1 min)", false); return; }

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(AUCTION_DOC);
        const data = snap.data() || DEFAULT_STATE;
        const cur = (data.bids || {})[lotId];
        if (cur && cur.amount >= amt) {
          throw new Error(`Must beat $${cur.amount}`);
        }
        const newBid = { bidder: bidder.trim(), amount: amt, ts: Date.now() };
        const newBids = { ...(data.bids||{}), [lotId]: newBid };
        const historyEntry = {
          lotId, lotName, bidder: bidder.trim(), amount: amt, ts: Date.now(),
          prevBidder: cur?.bidder || null, prevAmount: cur?.amount || null,
        };
        const newHistory = [historyEntry, ...(data.bidHistory||[])].slice(0, 500);
        tx.update(AUCTION_DOC, { bids: newBids, bidHistory: newHistory });
      });
      setBidAmounts(a => ({...a, [lotId]: ""}));
      flash(lotId, `$${amt} bid placed!`);
    } catch (e) {
      flash(lotId, e.message || "Bid failed — try again", false);
    }
  }

  // Bracket writes
  async function setWin(key, val) {
    await updateDoc(AUCTION_DOC, { [`wins.${key}`]: val });
  }
  async function setMatchWin(key, idx, team) {
    const current = wins[key] || {};
    await updateDoc(AUCTION_DOC, { [`wins.${key}`]: { ...current, [idx]: team } });
  }

  // Derived data
  const roundWinners = useMemo(() => {
    const out = {r32:[],s16:[],e8:[],f4:[],finalist:[],champ:[]};
    REGIONS.forEach(r => {
      Object.values(wins[`${r}-r32`]||{}).forEach(t=>{if(t)out.r32.push(t);});
      Object.values(wins[`${r}-s16`]||{}).forEach(t=>{if(t)out.s16.push(t);});
      const e8v = wins[`${r}-e8`]; if (e8v) out.e8.push(e8v);
    });
    const s1=wins["f4-semi1"], s2=wins["f4-semi2"];
    if (s1) out.f4.push(s1); if (s2) out.f4.push(s2);
    const fi1=wins["f4-finalist1"], fi2=wins["f4-finalist2"];
    if (fi1) out.finalist.push(fi1); if (fi2) out.finalist.push(fi2);
    const ch=wins["champion"]; if (ch) out.champ.push(ch);
    return out;
  }, [wins]);

  const r64Winners = useMemo(() => {
    const out = [];
    REGIONS.forEach(r => Object.values(wins[`${r}-r64`]||{}).forEach(t=>{if(t)out.push(t);}));
    return out;
  }, [wins]);

  const leaderboard = useMemo(() => {
    const scores = {};
    const ownerOf = {};
    ALL_LOTS.forEach(lot => {
      const bid = bids[lot.id]; if (!bid) return;
      if (lot.package) REGIONS.forEach(r => { ownerOf[TEAMS_2024[r][lot.seed]] = bid.bidder; });
      else ownerOf[lot.name] = bid.bidder;
    });
    function credit(teamName, roundKey) {
      const owner = ownerOf[teamName]; if (!owner) return;
      if (!scores[owner]) scores[owner] = {bidder:owner, total:0, lines:[]};
      const amt = payouts[roundKey] || 0;
      scores[owner].total += amt;
      scores[owner].lines.push({teamName, roundKey, amt});
    }
    Object.entries(roundWinners).forEach(([rk,teams]) => teams.forEach(t => credit(t, rk)));
    const upsetPool = [...r64Winners, ...roundWinners.r32];
    const candidates = {};
    upsetPool.forEach(name => {
      const lot = ALL_LOTS.find(l => !l.package && l.name === name);
      if (lot && lot.seed >= 9) {
        if (!candidates[lot.seed]) candidates[lot.seed] = [];
        if (!candidates[lot.seed].includes(name)) candidates[lot.seed].push(name);
      }
    });
    const seeds = Object.keys(candidates).map(Number);
    if (seeds.length > 0) {
      const maxSeed = Math.max(...seeds);
      const winners = [...new Set(candidates[maxSeed].map(t => ownerOf[t]).filter(Boolean))];
      const split = payouts.upset / (winners.length || 1);
      winners.forEach(owner => {
        if (!scores[owner]) scores[owner] = {bidder:owner, total:0, lines:[]};
        scores[owner].total += split;
        scores[owner].lines.push({teamName:`Seed ${maxSeed} upset bonus`, roundKey:"upset", amt:split});
      });
    }
    return Object.values(scores).sort((a,b) => b.total - a.total);
  }, [bids, roundWinners, r64Winners, payouts]);

  const filteredLots = useMemo(() => ALL_LOTS.filter(lot => {
    if (lot.package) return filterRegion==="All" && (filterSeed==="All"||filterSeed===String(lot.seed));
    if (filterRegion!=="All" && lot.region!==filterRegion) return false;
    if (filterSeed!=="All" && String(lot.seed)!==filterSeed) return false;
    return true;
  }), [filterRegion, filterSeed]);

  const TABS=["rules","auction","results","leaderboard","history","settings"];
  const TAB_LABELS={rules:"Rules",auction:"Auction Board",results:"Bracket",leaderboard:"Leaderboard",history:"Bid History",settings:"Payouts & Timer"};
  const tabS = t => ({padding:"8px 18px",border:"0.5px solid",borderRadius:8,cursor:"pointer",fontSize:14,fontWeight:tab===t?500:400,background:tab===t?"#2563eb":"transparent",color:tab===t?"#fff":"#64748b",borderColor:tab===t?"#2563eb":"#e2e8f0"});

  // Bracket UI components
  function TeamSlot({name, won, onSelect}) {
    const c = name ? tc(name) : {bg:"#e2e8f0", text:"#94a3b8"};
    const lot = name ? ALL_LOTS.find(l => !l.package && l.name===name) : null;
    const seed = lot ? lot.seed : (name==="All 15 Seeds"?15:name==="All 16 Seeds"?16:null);
    return (
      <div onClick={()=>name&&onSelect&&onSelect(name)}
        style={{display:"flex",alignItems:"center",gap:4,padding:"3px 7px",borderRadius:6,
          background:won?c.bg:"#f1f5f9", border:won?`1.5px solid ${c.bg}`:"1px solid #cbd5e1",
          cursor:name&&onSelect?"pointer":"default", minHeight:26}}>
        {seed && <span style={{fontSize:9,fontWeight:700,color:won?c.text:"#94a3b8",minWidth:12,textAlign:"center"}}>{seed}</span>}
        <span style={{fontSize:11,fontWeight:won?500:400,color:won?c.text:"#475569",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis",maxWidth:88}}>{name||"TBD"}</span>
      </div>
    );
  }
  function Matchup({top, bottom, winner, onPick}) {
    return (
      <div style={{display:"flex",flexDirection:"column",gap:2,marginBottom:6}}>
        <TeamSlot name={top} won={winner===top} onSelect={top?()=>onPick(top):null}/>
        <TeamSlot name={bottom} won={winner===bottom} onSelect={bottom?()=>onPick(bottom):null}/>
      </div>
    );
  }
  function RegionBracket({region}) {
    const r64=wins[`${region}-r64`]||{}, r32=wins[`${region}-r32`]||{}, s16=wins[`${region}-s16`]||{}, e8=wins[`${region}-e8`]||null;
    const m64=REGION_MATCHUPS.map(([s1,s2])=>[s1===15?"All 15 Seeds":(s1===16?"All 16 Seeds":TEAMS_2024[region][s1]),s2===15?"All 15 Seeds":(s2===16?"All 16 Seeds":TEAMS_2024[region][s2])]);
    const colW=112;
    return (
      <div style={{display:"flex",gap:6,alignItems:"flex-start",overflowX:"auto",paddingBottom:8}}>
        <div style={{minWidth:colW}}>
          <div style={SEC}>Round of 64</div>
          {m64.map(([t,b],i)=><Matchup key={i} top={t} bottom={b} winner={r64[i]} onPick={t=>setMatchWin(`${region}-r64`,i,t)}/>)}
        </div>
        <div style={{minWidth:colW,paddingTop:20}}>
          <div style={SEC}>Round of 32</div>
          {[0,1,2,3].map(i=><div key={i} style={{marginBottom:34}}><Matchup top={r64[i*2]||null} bottom={r64[i*2+1]||null} winner={r32[i]} onPick={t=>setMatchWin(`${region}-r32`,i,t)}/></div>)}
        </div>
        <div style={{minWidth:colW,paddingTop:54}}>
          <div style={SEC}>Sweet 16</div>
          {[0,1].map(i=><div key={i} style={{marginBottom:122}}><Matchup top={r32[i*2]||null} bottom={r32[i*2+1]||null} winner={s16[i]} onPick={t=>setMatchWin(`${region}-s16`,i,t)}/></div>)}
        </div>
        <div style={{minWidth:colW,paddingTop:120}}>
          <div style={SEC}>Elite 8</div>
          <Matchup top={s16[0]||null} bottom={s16[1]||null} winner={e8} onPick={t=>setWin(`${region}-e8`,t)}/>
        </div>
        <div style={{minWidth:colW,paddingTop:126,display:"flex",flexDirection:"column",alignItems:"center"}}>
          <div style={{...SEC,marginBottom:8}}>Region Winner</div>
          {e8?<div style={{padding:"5px 10px",borderRadius:8,background:tc(e8).bg,color:tc(e8).text,fontSize:11,fontWeight:500,textAlign:"center",border:"2px solid #fbbf24"}}>{e8}</div>
             :<div style={{padding:"5px 10px",borderRadius:8,background:"#f1f5f9",color:"#94a3b8",fontSize:11,textAlign:"center",border:"1px solid #cbd5e1"}}>TBD</div>}
        </div>
      </div>
    );
  }
  function FinalFour() {
    const rw = REGIONS.map(r => wins[`${r}-e8`]||null);
    const f1=wins["f4-finalist1"]||null, f2=wins["f4-finalist2"]||null, champ=wins["champion"]||null;
    return (
      <div style={{marginTop:28,paddingTop:20,borderTop:"1px solid #e2e8f0"}}>
        <div style={{fontWeight:500,fontSize:14,marginBottom:14}}>Final Four & Championship</div>
        <div style={{display:"flex",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
          <div style={{minWidth:120}}><div style={SEC}>Semi 1 (East vs West)</div><Matchup top={rw[0]} bottom={rw[1]} winner={f1} onPick={t=>setWin("f4-finalist1",t)}/></div>
          <div style={{minWidth:120}}><div style={SEC}>Semi 2 (South vs Midwest)</div><Matchup top={rw[2]} bottom={rw[3]} winner={f2} onPick={t=>setWin("f4-finalist2",t)}/></div>
          <div style={{minWidth:120}}><div style={SEC}>Championship Game</div><Matchup top={f1} bottom={f2} winner={champ} onPick={t=>setWin("champion",t)}/></div>
          <div style={{minWidth:120}}>
            <div style={{...SEC,marginBottom:8}}>Champion</div>
            {champ?<div style={{padding:"7px 12px",borderRadius:10,background:tc(champ).bg,color:tc(champ).text,fontWeight:500,fontSize:13,textAlign:"center",border:"2px solid #fbbf24"}}>{champ}</div>
                  :<div style={{padding:"7px 12px",borderRadius:10,background:"#f1f5f9",color:"#94a3b8",fontSize:12,textAlign:"center",border:"1px solid #cbd5e1"}}>TBD</div>}
          </div>
        </div>
      </div>
    );
  }

  if (!remoteState) {
    return <div style={{padding:"3rem",textAlign:"center",color:"#64748b",fontSize:14}}>Connecting to live auction…</div>;
  }

  return (
    <div style={{padding:"1rem 0",maxWidth:960,margin:"0 auto",fontFamily:"system-ui, sans-serif",color:"#1e293b"}}>
      <div style={{display:"flex",alignItems:"baseline",gap:12,marginBottom:"1.5rem"}}>
        <span style={{fontSize:20,fontWeight:500}}>March Madness Auction</span>
        <span style={{fontSize:13,color:"#64748b"}}>2024 Tournament · Live</span>
      </div>
      <div style={{display:"flex",gap:8,marginBottom:"1.5rem",flexWrap:"wrap"}}>
        {TABS.map(t=><button key={t} style={tabS(t)} onClick={()=>setTab(t)}>{TAB_LABELS[t]}</button>)}
      </div>

      {/* RULES */}
      {tab==="rules"&&(
        <div style={{maxWidth:680}}>
          {[
            {title:"How The Auction Works",color:"#1e3a8a",light:"#eff6ff",border:"#bfdbfe",items:[
              "All 62 teams are open for bidding simultaneously — there is no set order.",
              "The auction closes automatically 1 hour before the first tournament game tips off. All bids must be placed before that deadline.",
              "Each team goes to the highest bidder when the auction closes. If two bids are equal, the earlier bid wins.",
              "Bids must be whole dollar amounts with a minimum of $1. Fractional bids (e.g. $1.25) are not accepted.",
              "You can bid on as many teams as you like. There is no per-person budget limit.",
              "15 seeds and 16 seeds are sold as packages — one bid wins all four teams of that seed across all regions.",
            ]},
            {title:"Payment",color:"#065f46",light:"#f0fdf4",border:"#a7f3d0",items:[
              "All participants must pay for their winning bids by the conclusion of the tournament.",
              "Although payment is not required upfront, participants are responsible for their full bid amount regardless of how their teams perform.",
              "Failure to pay forfeits your teams — forfeited teams are treated as unowned and their winnings roll to the championship winner.",
            ]},
            {title:"Unclaimed Teams",color:"#92400e",light:"#fffbeb",border:"#fcd34d",items:[
              "If a team receives no bids by the time the auction closes, that team is unowned for the duration of the tournament.",
              "Any payouts the unowned team would have earned based on round advancement are added to the championship winner's payout.",
              "This means the championship winner's total payout can exceed the standard 29.25% of the pool if unowned teams advance deep.",
            ]},
            {title:"Payout Structure (Cumulative)",color:"#1e3a8a",light:"#eff6ff",border:"#bfdbfe",items:[
              "All prizes are cumulative — a team earns the payout for every round it wins, not just the final round reached.",
              `Round of 32: +${PAYOUT_PCT.r32}% of the pool (${CUMULATIVE_PCT.r32}% total if eliminated here).`,
              `Sweet 16: +${PAYOUT_PCT.s16}% of the pool (${CUMULATIVE_PCT.s16}% total cumulative).`,
              `Elite 8: +${PAYOUT_PCT.e8}% of the pool (${CUMULATIVE_PCT.e8}% total cumulative).`,
              `Final Four: +${PAYOUT_PCT.f4}% of the pool (${CUMULATIVE_PCT.f4}% total cumulative).`,
              `Championship finalist: +${PAYOUT_PCT.finalist}% of the pool (${CUMULATIVE_PCT.finalist}% total cumulative).`,
              `Championship winner: +${PAYOUT_PCT.champ}% of the pool (${CUMULATIVE_PCT.champ}% total cumulative — the maximum any single team can earn).`,
              `Upset bonus: ${PAYOUT_PCT.upset}% of the pool — see below. This is paid in addition to round-advancement prizes.`,
              "All payouts are calculated as a percentage of the final pool (sum of all winning bids) and are distributed at the conclusion of the tournament.",
            ]},
            {title:"The Upset Bonus",color:"#6b21a8",light:"#faf5ff",border:"#d8b4fe",items:[
              "One upset bonus is awarded at the conclusion of the tournament to the owner of the lowest-seeded team to win at least one game.",
              "If multiple teams tie for the lowest winning seed, the bonus is split evenly between their owners.",
              "The 15-seed and 16-seed packages each cover four teams — if any of those teams earns the upset, the package owner collects.",
              "If the upset-winning team is unowned or forfeited, the upset bonus rolls to the championship winner.",
              `The upset bonus is ${PAYOUT_PCT.upset}% of the pool and is paid in addition to any round-advancement prizes the owner also earns.`,
            ]},
            {title:"During The Tournament",color:"#065f46",light:"#f0fdf4",border:"#a7f3d0",items:[
              "The host updates results on the Bracket tab by clicking the winning team in each matchup.",
              "Winners automatically advance to the next round in the bracket.",
              "The Leaderboard tab shows each participant's earnings broken down by team and round, and updates automatically as results are entered.",
              "Payouts are based on the final pool total at auction close — the pool does not change after bidding ends.",
              "All prizes are distributed at the conclusion of the tournament.",
            ]},
          ].map(s=>(
            <div key={s.title} style={{background:s.light,border:`1px solid ${s.border}`,borderRadius:10,padding:"16px 20px",marginBottom:14}}>
              <div style={{fontWeight:500,fontSize:15,color:s.color,marginBottom:10}}>{s.title}</div>
              <ul style={{margin:0,paddingLeft:18,display:"flex",flexDirection:"column",gap:6}}>
                {s.items.map((item,i)=><li key={i} style={{fontSize:13,color:"#1e293b",lineHeight:1.6}}>{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* AUCTION BOARD */}
      {tab==="auction"&&(<div>
        {timerDisplay&&(
          <div style={{marginBottom:"1.25rem",borderRadius:10,padding:"16px 20px",
            background:timerExpired?"#fef2f2":timerDisplay.urgent?"#fff7ed":"#1e3a8a",
            border:timerExpired?"2px solid #fca5a5":timerDisplay.urgent?"2px solid #fb923c":"none",
            display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
            <div>
              <div style={{fontSize:12,color:timerExpired?"#dc2626":timerDisplay.urgent?"#c2410c":"#93c5fd",fontWeight:600,marginBottom:4,textTransform:"uppercase"}}>
                {timerExpired?"Auction Closed":timerDisplay.urgent?"Closing Soon":"Auction Closes In"}
              </div>
              <div style={{fontSize:36,fontWeight:500,color:timerExpired?"#dc2626":timerDisplay.urgent?"#ea580c":"#fff"}}>
                {timerDisplay.h>0&&<>{pad(timerDisplay.h)}h </>}{pad(timerDisplay.m)}m {pad(timerDisplay.s)}s
              </div>
              {!timerExpired&&<div style={{fontSize:12,color:timerDisplay.urgent?"#c2410c":"#93c5fd",marginTop:4}}>Closes {fmtEnd()}</div>}
            </div>
            <button onClick={stopTimer} style={{background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.35)",borderRadius:8,padding:"6px 14px",fontSize:13,color:"#fff",cursor:"pointer"}}>Cancel Timer</button>
          </div>
        )}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginBottom:"1.25rem"}}>
          <div style={{background:"#1e3a8a",borderRadius:10,padding:"14px 18px",gridColumn:"span 2"}}>
            <div style={{fontSize:10,color:"#93c5fd",fontWeight:600,textTransform:"uppercase",marginBottom:4}}>Total Pool</div>
            <div style={{fontSize:28,fontWeight:500,color:"#fff"}}>{fmt(poolTotal)}</div>
          </div>
          {[{label:"Championship Winner",k:"champ"},{label:"Finalists (Each)",k:"finalist"},{label:"Final Four (Each)",k:"f4"},{label:"Elite Eight (Each)",k:"e8"},{label:"Sweet 16 (Each)",k:"s16"},{label:"Round Of 32 (Each)",k:"r32"},{label:"Upset Bonus",k:"upset"}].map(({label,k})=>(
            <div key={k} style={{background:"#f8fafc",border:"1.5px solid #e2e8f0",borderRadius:10,padding:"10px 14px"}}>
              <div style={{fontSize:10,color:"#64748b",marginBottom:4,fontWeight:600,textTransform:"uppercase"}}>{label} ({PAYOUT_PCT[k]}%)</div>
              <div style={{fontSize:15,fontWeight:500,color:"#1e293b"}}>{fmt(payouts[k])}</div>
            </div>
          ))}
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr auto",gap:8,marginBottom:"1rem",alignItems:"end"}}>
          <div><label style={{fontSize:12,color:"#64748b",display:"block",marginBottom:4}}>Your Name</label>
            <input style={INP} placeholder="Enter your name" value={bidder} onChange={e=>setBidder(e.target.value)}/></div>
          <div><label style={{fontSize:12,color:"#64748b",display:"block",marginBottom:4}}>Filter Region</label>
            <select style={INP} value={filterRegion} onChange={e=>setFilterRegion(e.target.value)}><option>All</option>{REGIONS.map(r=><option key={r}>{r}</option>)}</select></div>
          <div><label style={{fontSize:12,color:"#64748b",display:"block",marginBottom:4}}>Seed</label>
            <select style={{...INP,width:"auto"}} value={filterSeed} onChange={e=>setFilterSeed(e.target.value)}><option>All</option>{[...SEEDS,15,16].map(s=><option key={s}>{s}</option>)}</select></div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(205px,1fr))",gap:10}}>
          {filteredLots.map(lot=>{
            const cur=bids[lot.id]; const m=msg[lot.id]; const c=tc(lot.name);
            return (
              <div key={lot.id} style={CARD}>
                <div style={{background:c.bg,padding:"8px 10px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontWeight:500,fontSize:13,color:c.text}}>{lot.name}</span>
                  <span style={{fontSize:11,padding:"2px 7px",borderRadius:99,background:"rgba(0,0,0,0.28)",color:"#fff"}}>#{lot.seed}</span>
                </div>
                <div style={CARD_BODY}>
                  <div style={{fontSize:11,color:"#64748b",marginBottom:5}}>{lot.package?"Package (4 teams)":lot.region}</div>
                  {cur?<div style={{fontSize:12,marginBottom:7,background:"#e0f2fe",border:"1px solid #7dd3fc",borderRadius:6,padding:"4px 8px",color:"#0369a1"}}><strong>${cur.amount}</strong> — {cur.bidder}</div>
                      :<div style={{fontSize:12,color:"#94a3b8",marginBottom:7,fontStyle:"italic"}}>No bids yet</div>}
                  <div style={{display:"flex",gap:6}}>
                    <input type="number" min="1" step="1" placeholder="$" style={{...INP,width:64,padding:"5px 8px",background:"#fff",border:"1px solid #94a3b8"}}
                      value={bidAmounts[lot.id]||""} disabled={timerExpired}
                      onChange={e=>setBidAmounts(a=>({...a,[lot.id]:e.target.value}))}
                      onKeyDown={e=>e.key==="Enter"&&placeBid(lot.id,lot.name)}/>
                    <button style={{...BTN,flex:1,background:timerExpired?"#94a3b8":"#2563eb"}} onClick={()=>placeBid(lot.id,lot.name)} disabled={timerExpired}>Bid</button>
                  </div>
                  {m&&<div style={{fontSize:11,marginTop:4,color:m.ok?"#16a34a":"#dc2626"}}>{m.text}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>)}

      {/* BRACKET */}
      {tab==="results"&&(
        <div>
          <div style={{background:"#f0f4ff",border:"1px solid #b6c6e8",borderRadius:8,padding:"10px 14px",fontSize:13,color:"#1e40af",marginBottom:"1.25rem"}}>
            Click the winning team to advance them. Pool total: <strong>{fmt(poolTotal)}</strong>
          </div>
          {REGIONS.map(region=>(
            <div key={region} style={{marginBottom:28}}>
              <div style={{fontWeight:500,fontSize:14,marginBottom:10,paddingBottom:6,borderBottom:"0.5px solid #e2e8f0"}}>{region} Region</div>
              <div style={{overflowX:"auto"}}><RegionBracket region={region}/></div>
            </div>
          ))}
          <FinalFour/>
        </div>
      )}

      {/* LEADERBOARD */}
      {tab==="leaderboard"&&(<div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:"1.5rem"}}>
          {[{label:"Participants",val:[...new Set(Object.values(bids).map(b=>b.bidder))].length},{label:"Teams Claimed",val:Object.keys(bids).length},{label:"Pool Total",val:fmt(poolTotal)}].map(({label,val})=>(
            <div key={label} style={{background:"#f8fafc",border:"1.5px solid #e2e8f0",borderRadius:10,padding:"12px 16px"}}>
              <div style={{fontSize:10,color:"#64748b",fontWeight:600,textTransform:"uppercase",marginBottom:6}}>{label}</div>
              <div style={{fontSize:20,fontWeight:500,color:"#1e293b"}}>{val}</div>
            </div>
          ))}
        </div>
        {leaderboard.length===0?<div style={{fontSize:13,color:"#64748b"}}>No bids yet.</div>
          :leaderboard.map((p,i)=>(
            <div key={p.bidder} style={{borderRadius:10,marginBottom:10,background:"#fff",border:`1.5px solid ${i===0?"#93c5fd":"#e2e8f0"}`,overflow:"hidden"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,padding:"10px 14px",background:i===0?"#dbeafe":"#f8fafc"}}>
                <div style={{width:28,height:28,borderRadius:"50%",background:i===0?"#2563eb":i===1?"#64748b":"#e2e8f0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:500,color:i<=1?"#fff":"#64748b"}}>{i+1}</div>
                <div style={{flex:1,fontWeight:500,fontSize:15,color:"#1e293b"}}>{p.bidder}</div>
                <div style={{fontWeight:500,fontSize:18,color:i===0?"#1e40af":"#1e293b"}}>{fmt(p.total)}</div>
              </div>
              {p.lines.length>0&&(
                <div style={{padding:"8px 14px 10px",borderTop:"1px solid #e2e8f0",display:"flex",flexWrap:"wrap",gap:6}}>
                  {p.lines.map((line,j)=>(
                    <div key={j} style={{fontSize:11,padding:"3px 8px",borderRadius:6,background:"#f0f4ff",border:"1px solid #b6c6e8",color:"#1e40af"}}>
                      <span style={{fontWeight:500}}>{line.teamName}</span>
                      <span style={{color:"#3b82f6",marginLeft:4}}>— {ROUND_LABELS[line.roundKey]||line.roundKey}: {fmt(line.amt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        }
      </div>)}

      {/* BID HISTORY */}
      {tab==="history"&&(<div>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"1rem"}}>
          <span style={{fontSize:14,fontWeight:500}}>Bid History</span>
          <span style={{fontSize:12,color:"#64748b"}}>{bidHistory.length} bid{bidHistory.length!==1?"s":""} placed</span>
        </div>
        {bidHistory.length===0?<div style={{fontSize:13,color:"#64748b"}}>No bids placed yet.</div>
          :bidHistory.map((h,i)=>{
            const c=TEAM_COLORS[h.lotName]||{bg:"#334155",text:"#fff"};
            return (
              <div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",borderRadius:8,marginBottom:6,background:"#f8fafc",border:"1.5px solid #e2e8f0"}}>
                <div style={{width:10,height:10,borderRadius:"50%",background:c.bg,flexShrink:0}}/>
                <div style={{flex:1,minWidth:0}}>
                  <span style={{fontWeight:500,fontSize:13}}>{h.bidder}</span>
                  <span style={{fontSize:13,color:"#64748b"}}> bid </span>
                  <span style={{fontWeight:500,fontSize:13,color:"#2563eb"}}>${h.amount}</span>
                  <span style={{fontSize:13,color:"#64748b"}}> on </span>
                  <span style={{fontSize:13,fontWeight:500}}>{h.lotName}</span>
                  {h.prevBidder&&<span style={{fontSize:11,color:"#94a3b8",marginLeft:6}}>outbid {h.prevBidder} (${h.prevAmount})</span>}
                </div>
                <div style={{fontSize:11,color:"#94a3b8"}}>{fmtTs(h.ts)}</div>
              </div>
            );
          })
        }
      </div>)}

      {/* PAYOUTS & TIMER */}
      {tab==="settings"&&(<div style={{maxWidth:500}}>
        <div style={{fontWeight:500,fontSize:15,marginBottom:12}}>Auction Countdown Timer</div>
        <div style={{background:"#f8fafc",border:"1.5px solid #e2e8f0",borderRadius:10,padding:"16px 20px",marginBottom:"2rem"}}>
          <p style={{fontSize:13,color:"#64748b",marginBottom:14,marginTop:0}}>This timer is shared with everyone connected — set it once as the host. Per the rules, it should be set to 1 hour before the first game tips off.</p>
          <div style={{display:"flex",gap:10,alignItems:"flex-end",marginBottom:14,flexWrap:"wrap"}}>
            <div><label style={{fontSize:12,color:"#64748b",display:"block",marginBottom:4}}>Closing Date</label>
              <input type="date" style={{...INP,width:"auto"}} value={timerDate} onChange={e=>setTimerDate(e.target.value)} disabled={timerActive}/></div>
            <div><label style={{fontSize:12,color:"#64748b",display:"block",marginBottom:4}}>Closing Time</label>
              <input type="time" style={{...INP,width:"auto"}} value={timerTime} onChange={e=>setTimerTime(e.target.value)} disabled={timerActive}/></div>
            <button style={{...BTN,padding:"7px 20px",background:timerActive?"#94a3b8":"#2563eb"}} onClick={startTimer} disabled={timerActive}>{timerActive?"Running…":"Set Timer"}</button>
            {timerActive&&<button onClick={stopTimer} style={{padding:"7px 16px",fontSize:13,border:"1.5px solid #e2e8f0",borderRadius:8,background:"transparent",cursor:"pointer",color:"#64748b"}}>Cancel</button>}
          </div>
          {timerDisplay&&<div style={{fontSize:13,color:timerExpired?"#dc2626":timerActive?"#16a34a":"#64748b",fontWeight:500}}>
            {timerExpired?"Auction closed — bidding is disabled.":`Closes ${fmtEnd()} · ${timerDisplay.h>0?pad(timerDisplay.h)+"h ":""}${pad(timerDisplay.m)}m ${pad(timerDisplay.s)}s remaining`}
          </div>}
        </div>
        <div style={{fontWeight:500,fontSize:15,marginBottom:12}}>Payout Structure</div>
        <div style={{background:"#f8fafc",border:"1.5px solid #e2e8f0",borderRadius:10,overflow:"hidden"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
            <thead><tr style={{borderBottom:"1px solid #e2e8f0"}}>
              <th style={{padding:"10px 14px",textAlign:"left",fontWeight:600,color:"#64748b",fontSize:11}}>Round</th>
              <th style={{padding:"10px 14px",textAlign:"right",fontWeight:600,color:"#64748b",fontSize:11}}>Per Round</th>
              <th style={{padding:"10px 14px",textAlign:"right",fontWeight:600,color:"#64748b",fontSize:11}}>Cumulative</th>
              <th style={{padding:"10px 14px",textAlign:"right",fontWeight:600,color:"#64748b",fontSize:11}}>Value</th>
            </tr></thead>
            <tbody>
              {[{label:"Round Of 32",k:"r32"},{label:"Sweet 16",k:"s16"},{label:"Elite 8",k:"e8"},{label:"Final Four",k:"f4"},{label:"Championship Finalist",k:"finalist"},{label:"Championship Winner",k:"champ"},{label:"Upset Bonus",k:"upset"}].map(({label,k},i,arr)=>(
                <tr key={k} style={{borderBottom:i<arr.length-1?"1px solid #f1f5f9":"none"}}>
                  <td style={{padding:"9px 14px",color:"#1e293b"}}>{label}</td>
                  <td style={{padding:"9px 14px",textAlign:"right",color:"#2563eb",fontWeight:500}}>+{PAYOUT_PCT[k]}%</td>
                  <td style={{padding:"9px 14px",textAlign:"right",color:"#64748b"}}>{k==="upset"?"separate":CUMULATIVE_PCT[k]?`${CUMULATIVE_PCT[k]}%`:"—"}</td>
                  <td style={{padding:"9px 14px",textAlign:"right",fontWeight:500,color:"#1e293b"}}>{fmt(payouts[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{marginTop:"1rem",padding:"12px 16px",background:"#f0f4ff",border:"1px solid #b6c6e8",borderRadius:8,fontSize:13,color:"#1e40af"}}>Pool total: <strong>{fmt(poolTotal)}</strong></div>
      </div>)}
    </div>
  );
}
