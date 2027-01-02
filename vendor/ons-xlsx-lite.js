(function(global){
  'use strict';
  const td=new TextDecoder('utf-8');
  const u16=(v,o)=>v.getUint16(o,true),u32=(v,o)=>v.getUint32(o,true);
  function decodeXml(s){return String(s??'').replace(/&#(x?[0-9a-f]+);|&(amp|lt|gt|quot|apos);/gi,(m,num,named)=>{if(num){const n=num[0].toLowerCase()==='x'?parseInt(num.slice(1),16):parseInt(num,10);return (Number.isFinite(n)&&n>=0&&n<=0x10FFFF)?String.fromCodePoint(n):'\uFFFD';}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[named.toLowerCase()];});}
  function attr(src,name){const m=String(src).match(new RegExp('(?:^|\\s)'+name.replace(':','\\:')+'\\s*=\\s*["\\\']([^"\\\']*)["\\\']','i'));return m?decodeXml(m[1]):'';}
  const MAX_ENTRY_BYTES=50*1024*1024,MAX_TOTAL_BYTES=100*1024*1024,MAX_COL_INDEX=16383,MAX_ZIP_ENTRIES=256,MAX_ROWS=50000,MAX_TOTAL_CELLS=500000;
  function sizeLimitErr(msg){const err=new Error(msg);err.code='XLSX_SIZE_LIMIT';return err;}
  async function inflate(bytes,budget){
    if(typeof DecompressionStream==='undefined')throw new Error('Browser ini belum mendukung pembacaan XLSX offline. Gunakan CSV atau browser Chrome/Edge terbaru.');
    let last;
    for(const format of ['deflate-raw','deflate']){
      let reader=null;
      try{
        reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
        const chunks=[];let entrySize=0;
        while(true){
          const step=await reader.read();
          if(step.done)break;
          const chunk=step.value;
          entrySize+=chunk.byteLength;
          if(entrySize>MAX_ENTRY_BYTES||((budget?budget.total:0)+entrySize)>MAX_TOTAL_BYTES){
            try{await reader.cancel();}catch(_){}
            throw sizeLimitErr('Ukuran isi file XLSX melebihi batas aman (maks 50 MB per bagian / 100 MB total).');
          }
          chunks.push(chunk);
        }
        const out=new Uint8Array(entrySize);let off=0;
        for(const c of chunks){out.set(c,off);off+=c.byteLength;}
        if(budget)budget.total+=entrySize;
        return out;
      }catch(e){
        if(reader){try{await reader.cancel();}catch(_){}}
        if(e&&e.code==='XLSX_SIZE_LIMIT')throw e;
        last=e;
      }
    }
    throw last||new Error('Data XLSX terkompresi tidak dapat dibaca.');
  }
  async function unzip(buffer){
    if(!buffer||typeof buffer.byteLength!=='number')throw new Error('File bukan XLSX/ZIP yang valid.');
    const bytes=new Uint8Array(buffer),view=new DataView(buffer);
    if(bytes.length<22)throw new Error('File bukan XLSX/ZIP yang valid.');
    let eocd=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(u32(view,i)===0x06054b50){eocd=i;break;}}
    if(eocd<0)throw new Error('File bukan XLSX/ZIP yang valid.');
    const count=u16(view,eocd+10),central=u32(view,eocd+16),entries=new Map();
    if(count>MAX_ZIP_ENTRIES)throw sizeLimitErr('Jumlah bagian dalam file XLSX melebihi batas aman (maks 256 entri).');
    if(central>=bytes.length)throw new Error('File XLSX rusak atau terpotong.');
    let p=central;
    for(let n=0;n<count;n++){
      if(p+46>bytes.length)throw new Error('File XLSX rusak atau terpotong.');
      if(u32(view,p)!==0x02014b50)throw new Error('Struktur XLSX tidak valid.');
      const method=u16(view,p+10),size=u32(view,p+20),nameLen=u16(view,p+28),extraLen=u16(view,p+30),commentLen=u16(view,p+32),local=u32(view,p+42);
      if(p+46+nameLen+extraLen+commentLen>bytes.length)throw new Error('File XLSX rusak atau terpotong.');
      const name=td.decode(bytes.slice(p+46,p+46+nameLen));
      if(local+30>bytes.length)throw new Error('File XLSX rusak atau terpotong.');
      if(u32(view,local)!==0x04034b50)throw new Error('File XLSX rusak atau terpotong.');
      const localNameLen=u16(view,local+26),localExtraLen=u16(view,local+28),start=local+30+localNameLen+localExtraLen;
      if(start>bytes.length||start+size>bytes.length)throw new Error('File XLSX rusak atau terpotong.');
      const compressed=bytes.slice(start,start+size);
      entries.set(name,{method,compressed});p+=46+nameLen+extraLen+commentLen;
    }
    const cache=new Map(),budget={total:0};
    return async name=>{name=String(name).replace(/^\//,'');if(cache.has(name))return cache.get(name);const e=entries.get(name);if(!e)return null;let data;if(e.method===0){if(e.compressed.byteLength>MAX_ENTRY_BYTES||(budget.total+e.compressed.byteLength)>MAX_TOTAL_BYTES)throw sizeLimitErr('Ukuran isi file XLSX melebihi batas aman (maks 50 MB per bagian / 100 MB total).');budget.total+=e.compressed.byteLength;data=e.compressed;}else if(e.method===8){data=await inflate(e.compressed,budget);}else{throw new Error('Metode kompresi XLSX tidak didukung.');}const text=td.decode(data);cache.set(name,text);return text;};
  }
  function colIndex(ref){const m=String(ref).match(/^([A-Z]+)/i);if(!m)return 0;let n=0;for(const ch of m[1].toUpperCase()){n=n*26+ch.charCodeAt(0)-64;if(n-1>MAX_COL_INDEX)throw new Error('Indeks kolom XLSX melebihi batas Excel (maks 16384 kolom).');}return Math.max(0,n-1);}
  function extractText(src){
    const clean=String(src||'').replace(/<(?:\w+:)?rPh\b[^>]*?(?:\/\s*>|>[\s\S]*?<\/(?:\w+:)?rPh>)/gi,'');
    return [...clean.matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?t>)/gi)].map(x=>decodeXml(x[1]??'')).join('');
  }
  function parseShared(xml){if(!xml)return[];return [...xml.matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?si>)/gi)].map(m=>extractText(m[1]));}
  function parseSheet(xml,shared){
    const rows=[]; if(!xml)return rows;
    let nextRow=0,totalCells=0;
    for(const rm of xml.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?row>)/gi)){
      const rAttr=attr(rm[1]||'','r'),parsedR=rAttr?parseInt(rAttr,10):NaN;
      const rowIdx=(Number.isInteger(parsedR)&&parsedR>=1)?(parsedR-1):nextRow;
      if(rowIdx>=MAX_ROWS)throw sizeLimitErr('Jumlah baris XLSX melebihi batas aman (maks 50.000 baris).');
      nextRow=rowIdx+1;
      const row=[];let nextCol=0;
      const rowBody=rm[2]||'';
      for(const cm of rowBody.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?c>)/gi)){
        const attrs=cm[1]||'',body=cm[2]||'',ref=attr(attrs,'r'),type=attr(attrs,'t');let value='';
        const vm=body.match(/<(?:\w+:)?v\b[^>]*?(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?v>)/i),inline=extractText(body);
        const fm=body.match(/<(?:\w+:)?f\b[^>]*?(?:\/\s*>|>([\s\S]*?)<\/(?:\w+:)?f>)/i);
        const raw=(vm&&vm[1]!==undefined)?decodeXml(vm[1]):inline;
        if(type==='e'){value=raw&&raw.trim()?raw.trim():'#ERROR!';}
        else if(type==='s'){value=raw!==''?(shared[Number(raw)]??''):'';}
        else if(type==='b'){value=(raw==='1'||String(raw).toLowerCase()==='true')?'TRUE':'FALSE';}
        else if(fm&&(!vm||(type!=='str'&&raw===''))){const fTxt=fm[1]!==undefined?decodeXml(fm[1]).trim():'';value=fTxt?(fTxt.startsWith('=')?fTxt:'='+fTxt):'=FORMULA';}
        else{value=raw;}
        const idx=ref?colIndex(ref):nextCol;
        if(idx>MAX_COL_INDEX)throw new Error('Indeks kolom XLSX melebihi batas Excel (maks 16384 kolom).');
        row[idx]=value;nextCol=idx+1;
      }
      while(row.length&&row[row.length-1]===undefined)row.pop();
      totalCells+=row.length;
      if(totalCells>MAX_TOTAL_CELLS)throw sizeLimitErr('Jumlah sel XLSX melebihi batas aman (maks 500.000 sel).');
      for(let i=0;i<row.length;i++)if(row[i]===undefined)row[i]='';
      rows[rowIdx]=row;
    }
    for(let r=0;r<rows.length;r++)if(!rows[r])rows[r]=[];
    return rows;
  }
  function normalizeTarget(target){let raw=String(target||'').replace(/^\//,'');if(!raw.startsWith('xl/'))raw='xl/'+raw;const parts=raw.split('/'),out=[];for(const p of parts){if(!p||p==='.')continue;if(p==='..')out.pop();else out.push(p);}return out.join('/');}
  async function read(buffer){
    const get=await unzip(buffer),workbook=await get('xl/workbook.xml');if(!workbook)throw new Error('Workbook XLSX tidak ditemukan.');
    const relXml=await get('xl/_rels/workbook.xml.rels')||'',rels=Object.create(null);for(const m of relXml.matchAll(/<(?:\w+:)?Relationship\b([^>]*?)\/?\s*>/gi)){const rIdMatch=m[1].match(/(?:^|\s)(?:\w+:)?id\s*=\s*["']([^"']*)["']/i);const relId=attr(m[1],'Id')||(rIdMatch?decodeXml(rIdMatch[1]):'');if(relId)rels[relId]=normalizeTarget(attr(m[1],'Target'));}
    const shared=parseShared(await get('xl/sharedStrings.xml'));
    const sheets=[];for(const m of workbook.matchAll(/<(?:\w+:)?sheet\b([^>]*?)\/?\s*>/gi)){const name=attr(m[1],'name')||`Sheet ${sheets.length+1}`,rid=attr(m[1],'r:id')||attr(m[1],'id'),path=rels[rid];if(path)sheets.push({name,rows:parseSheet(await get(path),shared)});}
    if(!sheets.length){let i=1;while(true){const xml=await get(`xl/worksheets/sheet${i}.xml`);if(!xml)break;sheets.push({name:`Sheet ${i}`,rows:parseSheet(xml,shared)});i++;}}
    return sheets;
  }
  global.ONSXlsxLite={read};
})(window);
