import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, BarChart, Bar } from 'recharts';
import './style.css';

const DEMO = `0,22
2,24.5
4,26.3301
6,27
8,26.3301
10,24.5`;
const TARGETS = '1,3,5,7,9';
const ACTUAL = '23.2941,25.5355,26.8296,26.8296,25.5355';
const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

function parseReadings(text) {
  // Split on actual newline characters; accept comma, semicolon or whitespace between x and y.
  const lines = text.trim().split(/\r?\n/).filter(line => line.trim());
  const points = lines.map((line, index) => {
    const parts = line.trim().split(/[;, \t]+/).filter(Boolean);
    if (parts.length !== 2 || !Number.isFinite(Number(parts[0])) || !Number.isFinite(Number(parts[1]))) {
      throw new Error(`Line ${index + 1}: enter time,value (for example 0,22).`);
    }
    return { x: Number(parts[0]), y: Number(parts[1]) };
  });
  if (points.length < 2) throw new Error('Enter at least two sensor readings.');
  if (new Set(points.map(p => p.x)).size !== points.length) throw new Error('Time values must be unique.');
  return points.sort((a,b)=>a.x-b.x);
}
function parseList(text, label, allowEmpty=false) {
  if (!text.trim() && allowEmpty) return null;
  const arr=text.split(/[,\s]+/).filter(Boolean).map(Number);
  if (!arr.length || arr.some(v=>!Number.isFinite(v))) throw new Error(`Please enter valid ${label}.`);
  return arr;
}
function App() {
  const [data,setData]=useState(DEMO), [targets,setTargets]=useState(TARGETS), [actual,setActual]=useState(ACTUAL);
  const [order,setOrder]=useState('all'), [method,setMethod]=useState('auto');
  const [result,setResult]=useState(null), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const readings=useMemo(()=>{try{return parseReadings(data)}catch{return []}},[data]);
  const loadDemo=()=>{setData(DEMO);setTargets(TARGETS);setActual(ACTUAL);setOrder('all');setMethod('auto');setError('');setResult(null)};
  async function analyze(){
    setBusy(true);setError('');
    try{
      const readings=parseReadings(data), targetValues=parseList(targets,'target times');
      const actualValues=parseList(actual,'actual values',true);
      if(actualValues && actualValues.length!==targetValues.length) throw new Error('Actual values count must match target times.');
      const payload={readings,targets:targetValues,actual:actualValues,method,order:order==='all'?null:Number(order)};
      const response=await fetch(`${API}/api/analyze`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const body=await response.json();
      if(!response.ok) throw new Error(body.detail || 'Backend analysis failed.');
      setResult(body);
    }catch(e){setError(e.message);setResult(null)}
    finally{setBusy(false)}
  }
  const rows=result?.results||[];
  const graphData=useMemo(()=>{
    if(!result)return [];
    const map=new Map();
    readings.forEach(p=>map.set(p.x,{time:p.x,known:p.y}));
    rows.forEach(r=>map.set(r.time,{...(map.get(r.time)||{}),time:r.time,equal:r.equal_prediction,unequal:r.unequal_prediction,actual:r.actual}));
    return [...map.values()].sort((a,b)=>a.time-b.time);
  },[result,readings,rows]);
  const errorData=rows.map(r=>({time:r.time,equal:r.equal_abs_error,unequal:r.unequal_abs_error}));
  const fmt=v=>v==null||!Number.isFinite(v)?'—':Number(v).toFixed(6);
  const m=result?.metrics;
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="logo">∑</div><div><small>NUMERICAL METHODS · CAPSTONE</small><b>Interpolation Lab</b></div></div><div className="top-tags"><span>UBA1007</span><span className="live">● API CONNECTED</span></div></header>
    <section className="hero"><div className="hero-main"><small>SENSOR DATA PREDICTION WORKSPACE</small><h1>Estimate the readings<br/>between sensor samples.</h1><p>Explore equal and unequal interval interpolation, compare prediction errors, and understand how node spacing changes numerical accuracy.</p></div><div className="hero-side"><div className="live">● SYSTEM READY</div><label>ACTIVE ANALYSIS</label><strong>{result?.spacing==='equal'?'Equal interval':result?.spacing==='unequal'?'Unequal interval':'Auto-select'}</strong><p>Spacing-aware interpolation engine</p><div className="method-chip">Newton · Polynomial</div></div></section>
    <section className="metrics">
      <Metric title="MAE · Equal interval" value={fmt(m?.equal?.mae)} hint="Mean absolute error (°C)"/>
      <Metric title="RMSE · Equal interval" value={fmt(m?.equal?.rmse)} hint="Root mean square error (°C)"/>
      <Metric title="MAE · Unequal interval" value={fmt(m?.unequal?.mae)} hint="Mean absolute error (°C)"/>
      <Metric title="RMSE · Unequal interval" value={fmt(m?.unequal?.rmse)} hint="Root mean square error (°C)"/>
    </section>
    <div className="main-grid"><aside>
      <section className="panel"><div className="panel-title"><h2>01 / Sensor data</h2><span>INPUT</span></div>
        <label>Known readings — time,value (one per line)</label><textarea value={data} onChange={e=>setData(e.target.value)} spellCheck="false"/>
        <label>Target times (comma separated)</label><input value={targets} onChange={e=>setTargets(e.target.value)}/>
        <label>Actual values at target times (optional)</label><input value={actual} onChange={e=>setActual(e.target.value)}/>
        <div className="field-row"><div><label>Polynomial order</label><select value={order} onChange={e=>setOrder(e.target.value)}><option value="all">All available</option>{[2,3,4,5].map(v=><option key={v} value={v}>{v}nd / {v}rd order</option>)}</select></div><div><label>Method</label><select value={method} onChange={e=>setMethod(e.target.value)}><option value="auto">Auto detect</option><option value="equal">Equal interval</option><option value="unequal">Unequal interval</option></select></div></div>
        <div className="button-row"><button className="primary" onClick={analyze} disabled={busy}>{busy?'Calculating…':'Run analysis ↗'}</button><button onClick={loadDemo}>Load project demo</button><button className="quiet" onClick={()=>{setData('');setTargets('');setActual('');setResult(null);setError('')}}>Clear</button></div>
        {error&&<div className="error">{error}</div>}
        <p className="hint">Tip: constant time gaps use Newton forward/backward. Irregular timestamps use divided differences. Enter actual values to calculate error metrics.</p>
      </section>
      <section className="panel"><div className="panel-title"><h2>02 / Workflow</h2><span>3 MODULES</span></div><div className="flow-step"><b>Data acquisition</b><small>Clean · Sort · Check spacing</small></div><div className="flow-step"><b>Equal intervals</b><small>Newton forward / backward</small></div><div className="flow-step"><b>Unequal intervals</b><small>Newton divided difference</small></div><p className="hint">Readings → spacing test → interpolation → predicted values → error analysis.</p></section>
    </aside><main>
      <section className="panel"><div className="panel-title"><h2>03 / Sensor trend</h2><span>{result?.selected_method||'Actual + predicted'}</span></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={graphData} margin={{top:12,right:18,left:4,bottom:10}}><CartesianGrid stroke="#203650" strokeDasharray="3 3"/><XAxis dataKey="time" stroke="#91a9c1" tick={{fontSize:11}}/><YAxis stroke="#91a9c1" tick={{fontSize:11}} domain={['auto','auto']}/><Tooltip contentStyle={{background:'#0d1b2c',border:'1px solid #29435d',borderRadius:12}}/><Legend/><Line type="monotone" dataKey="known" name="Known sensor readings" stroke="#60a5fa" strokeWidth={3} connectNulls dot={{r:4}}/><Line type="monotone" dataKey="equal" name="Equal interval" stroke="#ffb454" strokeWidth={2} connectNulls dot={false}/><Line type="monotone" dataKey="unequal" name="Unequal interval" stroke="#75d6a1" strokeWidth={2} strokeDasharray="5 4" connectNulls dot={false}/></LineChart></ResponsiveContainer></div></section>
      <div className="lower-grid"><section className="panel"><div className="panel-title"><h2>04 / Prediction output</h2><span>°C</span></div><div className="table-scroll"><table><thead><tr><th>Time</th><th>Actual</th><th>Equal</th><th>Unequal</th></tr></thead><tbody>{rows.length?rows.map(r=><tr key={r.time}><td>{r.time}</td><td>{fmt(r.actual)}</td><td>{fmt(r.equal_prediction)}</td><td>{fmt(r.unequal_prediction)}</td></tr>):<tr><td colSpan="4">Run analysis to view results</td></tr>}</tbody></table></div></section>
      <section className="panel"><div className="panel-title"><h2>05 / Absolute error</h2><span>°C</span></div><div className="small-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={errorData}><CartesianGrid stroke="#203650" strokeDasharray="3 3"/><XAxis dataKey="time" stroke="#91a9c1" tick={{fontSize:10}}/><YAxis stroke="#91a9c1" tick={{fontSize:10}}/><Tooltip contentStyle={{background:'#0d1b2c',border:'1px solid #29435d',borderRadius:12}}/><Bar dataKey="equal" name="Equal" fill="#60a5fa" radius={[4,4,0,0]}/><Bar dataKey="unequal" name="Unequal" fill="#75d6a1" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section></div>
      <section className="panel"><div className="panel-title"><h2>06 / Interpretation</h2><span className="status">{result?.lower_mae_method?`${result.lower_mae_method} has lower MAE`:'AWAITING ANALYSIS'}</span></div><p className="interpret">{result?.lower_mae_method?`On the supplied test values, ${result.lower_mae_method} interval interpolation has the lower MAE. Accuracy depends on node placement, polynomial order and measurement noise.`:'Run the analysis to compare both interpolation methods. Lower MAE means the prediction is closer on average to the actual values.'}</p><p className="hint">{result?.note||'This demo uses synthetic sensor values for illustration, not experimental measurements.'}</p></section>
    </main></div><footer>Numerical Prediction of Sensor Data Using Equal and Unequal Interval Interpolation · Capstone Demo</footer>
  </div>;
}
function Metric({title,value,hint}){return <div className="metric"><label>{title}</label><strong>{value}</strong><small>{hint}</small></div>}
createRoot(document.getElementById('root')).render(<App/>);
