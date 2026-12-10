const escapeXml=value=>String(value??'').replace(/[&<>"']/gu,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const safeImage=value=>typeof value==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/u.test(value)?value:null;
const assetsFor=mode=>mode==='away'?['demo_away_front','demo_away_back','demo_gk_front','demo_gk_back']:['demo_home_front','demo_home_back','demo_gk_front','demo_gk_back'];
function img(name,data,x,y,width,height,extra=''){
  const src=safeImage(data);return src?`<image data-asset="${escapeXml(name)}" href="${src}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet" ${extra}/>`:'';
}
function playerIndex(players,lineup){
  const map=new Map((Array.isArray(players)?players:[]).map(player=>[player.id,player]));
  for(const player of lineup.attendeePlayers||[])map.set(player.id,{...(map.get(player.id)||{}),...player});
  return map;
}
function quarterSvg(q,{formation,x,y,width,height,players,kitMode,assets,goalkeeperMode='included'}){
  const padX=34,padTop=84,padBottom=30,kitPanel=90,fieldX=x+padX,fieldY=y+padTop,fieldW=width-padX*2,fieldH=height-padTop-padBottom-kitPanel;
  const boardHeader=`<text x="${x+padX}" y="${y+34}" class="quarter">Q${q.quarter}</text><text x="${x+padX+60}" y="${y+34}" class="formation">${escapeXml(formation)}</text><text x="${x+width-padX}" y="${y+34}" text-anchor="end" class="status">${escapeXml(kitMode==='away'?'AWAY KIT':'HOME KIT')} · ${goalkeeperMode==='field-only'?'GK 현장 배정':'GK KIT'}</text>`;
  const pitch=`<rect x="${fieldX}" y="${fieldY}" width="${fieldW}" height="${fieldH}" rx="16" fill="#146548" stroke="#dbf4e8" stroke-width="3"/><line x1="${fieldX}" y1="${fieldY+fieldH/2}" x2="${fieldX+fieldW}" y2="${fieldY+fieldH/2}" stroke="#dbf4e8" stroke-width="2" opacity=".8"/><circle cx="${fieldX+fieldW/2}" cy="${fieldY+fieldH/2}" r="${Math.min(fieldW,fieldH)*.12}" fill="none" stroke="#dbf4e8" stroke-width="2" opacity=".8"/><rect x="${fieldX+fieldW*.24}" y="${fieldY}" width="${fieldW*.52}" height="${fieldH*.16}" fill="none" stroke="#dbf4e8" stroke-width="2" opacity=".8"/><rect x="${fieldX+fieldW*.24}" y="${fieldY+fieldH*.84}" width="${fieldW*.52}" height="${fieldH*.16}" fill="none" stroke="#dbf4e8" stroke-width="2" opacity=".8"/>`;
  const markers=(q.assignments||[]).map(assignment=>{
    const player=players.get(assignment.playerId)||{};const px=fieldX+fieldW*(Number(assignment.x??50)/100);const py=fieldY+fieldH*(Number(assignment.y??50)/100);const radius=Math.max(18,Math.min(30,width/36));
    const number=Number.isInteger(player.jerseyNumber)&&player.jerseyNumber>0?`#${player.jerseyNumber}`:'등번호 미확인';const name=player.name||assignment.playerName||'미배정';const role=assignment.role||'—';
    return `<g data-player-id="${escapeXml(assignment.playerId||'')}" transform="translate(${px} ${py})"><circle r="${radius}" fill="#f8fafc" stroke="#0a1b14" stroke-width="3"/><text y="4" text-anchor="middle" class="marker-role">${escapeXml(role)}</text><text y="${radius+16}" text-anchor="middle" class="marker-number">${escapeXml(number)}</text><text y="${radius+31}" text-anchor="middle" class="marker-name">${escapeXml(name)}</text></g>`;
  }).join('');
  const keeperPlaceholder=goalkeeperMode==='field-only'?`<g data-goalkeeper-assignment="field-only" transform="translate(${fieldX+fieldW*.5} ${fieldY+fieldH*.88})"><circle r="${Math.max(18,Math.min(30,width/36))}" fill="none" stroke="#ffd166" stroke-width="3" stroke-dasharray="6 4"/><text y="4" text-anchor="middle" class="marker-role">GK</text><text y="${Math.max(18,Math.min(30,width/36))+31}" text-anchor="middle" class="keeper-label">현장 배정 · GK 포지션은 기록하지 않음</text></g>`:'';
  const kit=assetsFor(kitMode);const imageY=y+height-82;const kitImages=kit.map((name,i)=>{const image=img(name,assets[name],x+padX+i*74,imageY,64,70,`data-kit="${i<2?kitMode:'gk'}"`);if(image)return image;const kitX=x+padX+i*74,color=i>=2?'#e9b949':kitMode==='away'?'#e8edf0':'#488fdb';return `<g class="generic-kit" data-generic-kit="${i<2?kitMode:'gk'}"><path d="M${kitX+17} ${imageY+5}h9l6 7 6-7h9l12 11-8 8-6-5v43h-32V19l-6 5-8-8z" fill="${color}" stroke="#f8fafc" stroke-width="2"/><text x="${kitX+32}" y="${imageY+38}" text-anchor="middle" class="generic-kit-label">${i>=2?'GK':kitMode==='away'?'AWAY':'HOME'}</text></g>`;}).join('');
  const labels=`<text x="${x+padX+300}" y="${y+height-40}" class="kit-label">${escapeXml(kitMode==='away'?'AWAY / 경기장 적용 유니폼':'HOME / 경기장 적용 유니폼')} · ${goalkeeperMode==='field-only'?'골키퍼: 현장 배정':'골키퍼: GK 유니폼'}</text>`;
  return `${boardHeader}${pitch}${markers}${keeperPlaceholder}${kitImages}${labels}`;
}

export function buildLineupSvg({lineup,players=[],quarter=null,kitMode='home',assets={}}={}){
  if(!lineup||!Array.isArray(lineup.quarters)||!lineup.quarters.length)throw new TypeError('내보낼 라인업 쿼터가 없습니다.');
  if(lineup.complete===false||lineup.validationStatus==='failed'||lineup.reviewStatus==='blocked')throw new Error('검증 통과한 라인업만 전술 보드로 내보낼 수 있습니다.');
  if(!['home','away'].includes(kitMode))throw new RangeError('유니폼은 home 또는 away로 지정해 주세요.');
  const indexedPlayers=playerIndex(players,lineup);
  const selected=quarter===null?lineup.quarters:lineup.quarters.filter(row=>Number(row.quarter)===Number(quarter));
  if(!selected.length)throw new RangeError('요청한 쿼터를 찾을 수 없습니다.');
  if(selected.some(row=>row.complete===false))throw new Error('검증 통과한 라인업만 전술 보드로 내보낼 수 있습니다.');
  const combined=quarter===null;
  if(combined){
    const quarterNumbers=selected.map(row=>Number(row.quarter)).sort((a,b)=>a-b);
    if(quarterNumbers.length!==4||quarterNumbers.some((number,index)=>number!==index+1))throw new RangeError('4쿼터 통합 이미지는 Q1~Q4가 모두 있는 라인업에서만 만들 수 있습니다.');
  }
  const width=1600;const height=combined?1120:960;const pad=combined?24:34;const gap=24;const cols=combined?2:1;const rows=combined?2:1;const top=combined?116:106;const bottom=combined?24:10;const boardW=(width-pad*2-gap*(cols-1))/cols;const boardH=(height-top-bottom-2*pad-gap*(rows-1))/rows;
  const header=`<rect width="1600" height="${height}" fill="#07130f"/><text x="128" y="53" class="brand">Demo FC · 전술 보드</text><text x="128" y="80" class="subtitle">${escapeXml(lineup.formation)} · ${combined?'4쿼터 통합 이미지':`Q${selected[0].quarter} 라인업`} · ${escapeXml(kitMode==='away'?'AWAY':'HOME')}</text>`;
  const boards=selected.map((row,i)=>{const col=combined?i%2:0;const r=combined?Math.floor(i/2):0;const bx=pad+col*(boardW+gap);const by=top+pad+r*(boardH+gap);return `<g transform="translate(${bx} ${by})">${quarterSvg(row,{formation:lineup.formation,x:0,y:0,width:boardW,height:boardH,players:indexedPlayers,kitMode,assets,goalkeeperMode:lineup.goalkeeperMode??'included'})}</g>`;}).join('');
  const style=`<style>.brand{font:700 30px system-ui,sans-serif;fill:#f8fafc}.subtitle{font:500 16px system-ui,sans-serif;fill:#a7c2b5}.quarter{font:700 24px system-ui,sans-serif;fill:#f8fafc}.formation{font:600 18px system-ui,sans-serif;fill:#d3e6dc}.status,.kit-label{font:600 13px system-ui,sans-serif;fill:#d3e6dc}.marker-role{font:700 13px system-ui,sans-serif;fill:#08130f}.keeper-label{font:600 10px system-ui,sans-serif;fill:#ffd166;paint-order:stroke;stroke:#07130f;stroke-width:3px;stroke-linejoin:round}.generic-kit-label{font:700 9px system-ui,sans-serif;fill:#07130f}.marker-number{font:600 11px system-ui,sans-serif;fill:#f8fafc;paint-order:stroke;stroke:#07130f;stroke-width:3px;stroke-linejoin:round}.marker-name{font:600 11px system-ui,sans-serif;fill:#f8fafc;paint-order:stroke;stroke:#07130f;stroke-width:3px;stroke-linejoin:round}</style>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1600 ${height}" role="img" aria-label="Demo FC ${combined?'4쿼터 통합':'쿼터별'} 전술 보드"><title>${escapeXml(lineup.formation)} ${combined?'4쿼터 통합':`Q${selected[0].quarter}`}</title>${style}${header}${boards}</svg>`;
}

export async function downloadLineupPng({lineup,players,quarter=null,kitMode='home',assets=globalThis.__agtLineupAssets}={}){
  if(!assets)throw new Error('라인업 이미지 에셋이 준비되지 않았습니다.');
  const svg=buildLineupSvg({lineup,players,quarter,kitMode,assets});
  const image=new Image();image.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=quarter===null?1120:960;
  const context=canvas.getContext('2d');if(!context)throw new Error('PNG 변환을 위한 Canvas를 사용할 수 없습니다.');context.drawImage(image,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('PNG 파일 생성에 실패했습니다.');
  const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`agt-fc-${lineup.formation}-${quarter===null?'all-quarters':`q${quarter}`}-${kitMode}.png`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return {bytes:blob.size,width:canvas.width,height:canvas.height};
}
