import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = dirname(fileURLToPath(import.meta.url));
const { folder, host, locales, names } = JSON.parse(await readFile(join(base, 'languages.json'), 'utf8'));
const out = join(base, '..', folder);
const archive = folder === '_site';
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const dir = code => code === 'zh' ? '/' : '/' + code + '/';
async function emit(path,data) {
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path, data);
}
async function collect(folder, prefix='') {
  const pages=[];
  for (const e of await readdir(folder,{withFileTypes:true})) {
    if (e.isDirectory() && !(prefix==='' && e.name in locales)) pages.push(...await collect(join(folder,e.name),prefix+e.name+'/'));
    if (e.isFile() && e.name==='index.html') pages.push([prefix,await readFile(join(folder,e.name),'utf8')]);
  }
  return pages;
}
const pages=archive ? await collect(out) : [['',await readFile(join(out,'index.html'),'utf8')]];
for(const file of ['campus.js','campus.css']) await emit(join(out,'languages',file),await readFile(join(base,file)));
for (const [code,tag] of Object.entries(locales)) {
  const {strings,notice,dynamic}=JSON.parse(await readFile(join(base,code+'.json'),'utf8'));
  const prefix=dir(code);
  const clean=t=>t.trim().replaceAll('&amp;','&').replaceAll('&quot;','"').replace(/\s+/g,' ');
  const text=t=>{
    const v=strings[clean(t)];
    return v ? t.replace(t.trim(),()=>escape(v)) : t;
  };
  const t=s=>escape(strings[s]||s);
  const options=Object.keys(locales).map(c=>'<option value="'+c+'" lang="'+locales[c]+'"'+(c===code?' selected':'')+'>'+names[c]+'</option>').join('');
  const alt=path=>Object.entries(locales).map(([c,l])=>'<link rel="alternate" hreflang="'+l+'" href="https://'+host+dir(c)+path+'">').join('\n');
  const bar=(path,terms=false)=>'<div class="campus-language-bar" translate="no">'+
    (!terms && !['zh','fz'].includes(code)?'<small>'+t('含机器翻译')+' <a id="source-edition" href="/'+path+'">'+t('查看原文')+'</a></small>':'')+
    (terms?'<a href="'+prefix+'" id="notice-return">'+t('返回本站')+'</a>':'<a href="'+prefix+'terms.html">'+t('使用条款与隐私说明')+'</a>')+
    '<select id="campus-language" aria-label="'+t('语言')+'">'+options+'</select></div>';
  const assets='<link rel="stylesheet" href="/languages/campus.css"><script defer src="/languages/campus.js"></script>';
  const legal='<!doctype html>\n<html lang="'+tag+'" data-edition="'+code+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+t('使用条款与隐私说明')+' | '+host+'</title>'+alt('terms.html')+assets+'</head><body class="notice-page">'+bar('terms.html',true)+'<main class="notice-copy"><p>'+host+' / 2026-12-13</p><h1>'+t('使用条款与隐私说明')+'</h1>'+notice.map(p=>'<p>'+escape(p)+'</p>').join('\n')+'<p>'+t('联系维护者')+' <a href="mailto:hejiale.ai@outlook.com">GPDdev (hejiale.ai@outlook.com)</a></p></main></body></html>\n';
  await emit(join(out,prefix,'terms.html'),legal);
  const js=Object.keys(dynamic).length>0;
  if(js) await emit(join(out,'languages',code+'.js'),'window.campusStrings = '+JSON.stringify(dynamic)+';\n');
  const sourcePages=[...pages, ['privacy.html',await readFile(join(out,'privacy.html'),'utf8')]];
  for(const [path,raw] of sourcePages){
    let s=raw.replace(/<!--languages:start-->[\s\S]*?<!--languages:end-->/g,'').replace(/\sdata-edition="[^"]+"/g,'');
    if(code!=='zh'){
      s=s.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]*>|[^<]+/gi,part=>{
        if(!part.startsWith('<')) return text(part);
        if(/^<(script|style|!)/i.test(part)) return part;
        return part.replace(/(aria-label|alt|title|placeholder|content)="([^"]*)"/g,(_,attr,value)=>attr+'="'+text(value)+'"');
      });
      s=s.replace(/(<html[^>]*?\blang=")[^"]+"/,'$1'+tag+'"');
      s=s.replace(/(href|src)="((?:\.\.?\/)*(?:assets\/|[a-z0-9_-]+\.(?:css|js|json|png|svg|jpg|ico|webp|ics))[^"]*)"/gi,(_,attr,u)=>attr+'="/'+u.replace(/^(\.\.?\/)+/,'')+'"');
      s=s.replace(/(<link[^>]*rel="canonical"[^>]*href=")[^"]*"/,'$1https://'+host+prefix+path+'"');
      s=s.replace(/(<meta[^>]*(?:property|name)="og:url"[^>]*content=")[^"]*"/,'$1https://'+host+prefix+path+'"');
      if(archive)s=s.replace(/data-index="([^"]*)"/g,(_,idx)=>'data-index="'+idx+' '+escape(idx.split(' ').map(v=>strings[v]||'').join(' ').trim())+'"');
    }
    const marked=s=>'<!--languages:start-->'+s+'<!--languages:end-->';
    s=s.replace(/<html\b/,'<html data-edition="'+code+'"').replace('</head>',()=>marked(alt(path)+(js?'<script defer src="/languages/'+code+'.js"></script>':'')+assets)+'</head>');
    s=s.replace(/<body\b[^>]*>/,m=>m+marked(bar(path)));
    s=s.replaceAll('href="/privacy.html"', 'href="'+prefix+'privacy.html"');
    if(path==='privacy.html')s=s.replace('href="/"','href="'+prefix+'"');
    await emit(path==='privacy.html' ? join(out,prefix,path) : join(out,prefix,path,'index.html'),s);
  }
}
