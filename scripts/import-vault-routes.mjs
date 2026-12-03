import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.argv[2]) throw Error('Pass the path to the Valorant Entry Lab vault.');
const folder = path.join(process.argv[2], 'Site scenarios');
const agents = ['Hush','Iso','Jett','Neon','Phoenix','Raze','Reyna','Waylay','Yoru'];
const links = text => [...text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g)].map(([,label,url])=>({label,url}));
const prose = text => text.replace(/\s*\[[^\]]+\]\(https?:\/\/[^)]+\)/g,'').trim();
function section(text, heading) {
  const prefix = '## '+heading+'\n';
  if (!text.includes(prefix)) throw Error('Missing '+heading);
  return text.split(prefix)[1].split('\n## ')[0].trim();
}
const sites = [];
for (const file of readdirSync(folder).sort()) {
  const match=/^(.+) ([ABC]) entries\.md$/.exec(file);
  if (!match) continue;
  const [,map,site]=match;
  const note=readFileSync(path.join(folder,file),'utf8').replaceAll('\r','');
  const defense={};
  for(const name of ['Cypher','Killjoy']) {
    const body=section(note,'Entering against '+name),first=body.split('\n')[0];
    const response=body.match(/\*\*Practice response\.\*\* (.+)/)?.[1];
    if(!response) throw Error(file+' missing '+name+' response');
    defense[name]={setup:prose(first.replace('**Defensive setup.** ','')),response,
      alternate:body.match(/\*\*Change the read\.\*\* (.+)/)?.[1] || '',source:links(first)[0]?.url || ''};
  }
  const routes=[];
  for (const agent of agents) {
    const part=section(note,agent);
    const replay=part.match(/\*\*Replay check\.\*\* (.+)/)?.[1];
    const utilitySources=links(part.match(/^Related utility demonstrations: (.+)$/m)?.[1] || '');
    const rows=[...part.matchAll(/^([1-3])\. \*\*(.+?)\*\* · (Tutorial|Draft)\. (.+)$/gm)];
    if(rows.map(x=>x[1]).join('')!=='123'||!replay)throw Error(file+' '+agent+' incomplete');
    for(const [,num,title,evidence,raw] of rows){
      const source=links(raw)[0]?.url || '';
      if(evidence==='Tutorial'&&!source) throw Error(file+' tutorial lacks source');
      const instruction=prose(raw).replace(/^Start when move when /i,'Move when ').replace(/^Start when (stay |hold |wait |let )/i,(_,verb)=>verb[0].toUpperCase()+verb.slice(1));
      routes.push({agent,slot:Number(num),title,instruction,evidence,source,replay,utilitySources});
    }
  }
  sites.push({map,site,defense,routes});
}
if(sites.length!==28 || sites.reduce((n,s)=>n+s.routes.length,0)!==756)throw Error('Incomplete vault import');
writeFileSync(path.join(root,'app','vault-routes.json'),JSON.stringify(sites,null,2)+'\n');
console.log('Imported 756 routes from 28 site notes.');
