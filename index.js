const express = require('express');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// config
const DICE = parseInt(process.env.DICE) || 3;
const SIDES = parseInt(process.env.SIDES) || 6;
const SAMPLES = parseInt(process.env.SAMPLES) || 25;
const PREVIEW_OFFSET = parseInt(process.env.PREVIEW_OFFSET) || 35;
const PREVIEW_AT_SECOND = 60 - PREVIEW_OFFSET;

let state = {
  minuteKey: null,
  sampleCounts: {},
  samplesTaken: 0,
  previewResult: null,
  previewAt: null,
  finalResult: null,
  finalAt: null
};

function generateSample(){
  let sum=0;
  for(let i=0;i<DICE;i++){
    sum += crypto.randomInt(1,SIDES+1);
  }
  return sum;
}
function minuteKeyForDate(d){
  const y=d.getUTCFullYear();
  const m=String(d.getUTCMonth()+1).padStart(2,'0');
  const day=String(d.getUTCDate()).padStart(2,'0');
  const hh=String(d.getUTCHours()).padStart(2,'0');
  const mm=String(d.getUTCMinutes()).padStart(2,'0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}
function mostFrequent(counts){
  let best=null,bestCount=-1;
  for(const k of Object.keys(counts)){
    const c=counts[k], num=Number(k);
    if(c>bestCount || (c===bestCount && num<best)){
      best=num; bestCount=c;
    }
  }
  return best===null?null:{value:best,count:bestCount};
}
function reset(minKey){
  state.minuteKey=minKey;
  state.sampleCounts={};
  state.samplesTaken=0;
  state.previewResult=null;
  state.previewAt=null;
  state.finalResult=null;
  state.finalAt=null;
}
function scheduleEngine(){
  const now=new Date();
  const ms=1000-now.getMilliseconds();
  setTimeout(()=>{
    minuteTick();
    setInterval(minuteTick,1000);
  },ms);
}
function minuteTick(){
  const now=new Date();
  const sec=now.getUTCSeconds();
  const curKey=minuteKeyForDate(now);

  if(state.minuteKey!==curKey && sec===0){
    if(state.previewResult && !state.finalResult){
      state.finalResult=state.previewResult;
      state.finalAt=new Date(now.getTime());
    }
    reset(curKey);
    state.samplingSchedule=[];
    if(SAMPLES<=PREVIEW_AT_SECOND){
      for(let i=0;i<SAMPLES;i++) state.samplingSchedule.push(i);
    }else{
      for(let i=0;i<SAMPLES;i++){
        const scaled=Math.floor((i*PREVIEW_AT_SECOND)/SAMPLES);
        state.samplingSchedule.push(scaled);
      }
    }
    state._idx=0;
  }

  if(state.minuteKey===curKey){
    if(sec<PREVIEW_AT_SECOND){
      while(state._idx<(state.samplingSchedule?state.samplingSchedule.length:0) &&
            state.samplingSchedule[state._idx]===sec){
        const sample=generateSample();
        const k=String(sample);
        state.sampleCounts[k]=(state.sampleCounts[k]||0)+1;
        state.samplesTaken++;
        state._idx++;
      }
    }
    if(sec===PREVIEW_AT_SECOND && state.previewResult==null){
      const mf=mostFrequent(state.sampleCounts);
      state.previewResult=mf?mf.value:generateSample();
      state.previewAt=new Date(now.getTime());
    }
  }
}
scheduleEngine();

app.get('/result',(req,res)=>{
  const now=new Date();
  const curKey=minuteKeyForDate(now);
  if(state.minuteKey && state.minuteKey!==curKey && !state.finalResult && state.previewResult){
    state.finalResult=state.previewResult;
    state.finalAt=new Date(now.getTime());
  }
  const sec=now.getUTCSeconds();
  res.json({
    serverUtcNow: now.toISOString(),
    minuteKey: state.minuteKey||curKey,
    samplesTaken: state.samplesTaken,
    sampleCounts: state.sampleCounts,
    preview: state.previewResult?{value:state.previewResult,publishedAt:state.previewAt.toISOString()}:null,
    final: state.finalResult?{value:state.finalResult,lockedAt:state.finalAt.toISOString()}:null,
    timing:{
      secondsUntilPreview: Math.max(0,((PREVIEW_AT_SECOND-sec)+60)%60),
      secondsUntilFinal: (60-sec)%60
    }
  });
});
app.get('/',(req,res)=>{
  res.send('CSPRNG Minute Result API — use /result for JSON');
});

app.listen(PORT,()=>console.log(`Listening on port ${PORT}`));