import { marked } from 'marked';
import { colors } from './theme';
import type { RosterMember } from '../lib/data';

// The document lives entirely in the bundled WebView; no hosted editor or scripts.
export function visualPostDocument(markdown: string, users: RosterMember[]) {
  const initial = JSON.stringify(marked.parse(markdown, { async: false, breaks: true })).replace(/</g, '\\u003c');
  const roster = JSON.stringify(users.map(({ username, displayName }) => ({ username, displayName }))).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>
  *{box-sizing:border-box}html,body{margin:0;background:${colors.background};color:${colors.text};font:16px/1.35 -apple-system,Roboto,sans-serif}#editor{padding:16px;min-height:100vh;outline:none;overflow-wrap:anywhere}#editor:empty:before{content:'Write your post…';color:${colors.muted}}p, #editor > div{margin:0 0 8px}h1,h2,h3,h4,h5{line-height:1.3;margin:10px 0 6px}h1{font-size:28px}h2{font-size:24px}h3{font-size:21px}h4{font-size:18px}h5{font-size:16px}a{color:${colors.accent}}img{display:block;max-width:100%;max-height:360px;margin:12px 0}blockquote{border-left:2px solid ${colors.accent};margin-left:0;padding-left:12px}#mentions{display:none;position:fixed;left:12px;right:12px;max-height:220px;overflow:auto;background:${colors.panel};border:1px solid ${colors.line};border-radius:5px;z-index:10}#mentions button{display:block;width:100%;text-align:left;padding:10px;border:0;background:transparent;color:${colors.text};font-size:14px}
  </style></head><body><div id="editor" contenteditable="true" role="textbox" aria-label="Post body" aria-multiline="true"></div><div id="mentions"></div><script>
  const editor=document.getElementById('editor'), menu=document.getElementById('mentions'), roster=${roster};
  const doc=new DOMParser().parseFromString(${initial},'text/html');
  const allowed=new Set(['P','BR','DIV','STRONG','B','EM','I','U','H1','H2','H3','H4','H5','A','IMG','BLOCKQUOTE','UL','OL','LI','PRE','CODE','HR']);
  for(const node of Array.from(doc.body.querySelectorAll('*')).reverse()){
    if(['SCRIPT','STYLE','IFRAME','OBJECT'].includes(node.tagName)){node.remove();continue;}
    if(!allowed.has(node.tagName)){node.replaceWith(...node.childNodes);continue;}
    const href=node.getAttribute('href'),src=node.getAttribute('src'),alt=node.getAttribute('alt');
    for(const attr of Array.from(node.attributes))node.removeAttribute(attr.name);
    if(node.tagName==='A'&&(href||'').match('^https?:'))node.setAttribute('href',href);
    if(node.tagName==='IMG'){
      if(!(src||'').match('^(https?:|r2:)')){node.remove();continue;}
      node.dataset.source=src;node.alt=alt||'Image';if(!src.startsWith('r2://'))node.src=src;
    }
  }
  editor.innerHTML=doc.body.innerHTML;
  let savedRange=null;
  function send(type,extra={}){window.ReactNativeWebView.postMessage(JSON.stringify({type,...extra}));}
  function text(node){return Array.from(node.childNodes).map(serialize).join('');}
  function serialize(node){
    if(node.nodeType===3)return node.textContent.replace(/\u00a0/g,' ');
    if(node.nodeType!==1)return '';
    const body=text(node), tag=node.tagName;
    if(tag==='BR')return '\\n';
    if(tag==='STRONG'||tag==='B')return '**'+body+'**';
    if(tag==='EM'||tag==='I')return '*'+body+'*';
    if(tag==='U'||(node.style&&node.style.textDecoration.includes('underline')))return '<u>'+body+'</u>';
    if(/^H[1-5]$/.test(tag))return '\\n\\n'+'#'.repeat(Number(tag[1]))+' '+body.trim()+'\\n\\n';
    if(tag==='A')return '['+body+']('+node.getAttribute('href')+')';
    if(tag==='IMG')return '\\n\\n!['+(node.alt||'Image')+']('+(node.dataset.source||node.src)+')\\n\\n';
    if(tag==='PRE')return '\\n\\n\u0060\u0060\u0060\\n'+node.textContent+'\\n\u0060\u0060\u0060\\n\\n';
    if(tag==='CODE')return '\u0060'+body+'\u0060';
    if(tag==='BLOCKQUOTE')return '\\n\\n'+body.trim().split('\\n').map(line=>'> '+line).join('\\n')+'\\n\\n';
    if(tag==='LI'){const index=Array.from(node.parentNode.children).indexOf(node)+1;return (node.parentNode.tagName==='OL'?index+'. ':'- ')+body.trim()+'\\n';}
    if(tag==='UL'||tag==='OL')return '\\n\\n'+body+'\\n';
    if(tag==='P'||tag==='DIV')return body+'\\n\\n';
    return body;
  }
  function markdown(){return text(editor).replace(/\\n{3,}/g,'\\n\\n').trim();}
  function changed(){send('change',{markdown:markdown()});}
  function restore(){editor.focus();if(savedRange){const sel=getSelection();sel.removeAllRanges();sel.addRange(savedRange);}}
  function mentionQuery(){const sel=getSelection();if(!sel.rangeCount||!sel.isCollapsed||sel.anchorNode.nodeType!==3)return null;const prefix=sel.anchorNode.textContent.slice(0,sel.anchorOffset);const match=/(?:^|\\s)@([a-zA-Z0-9_]*)$/.exec(prefix);return match?{query:match[1].toLowerCase(),node:sel.anchorNode,end:sel.anchorOffset,start:sel.anchorOffset-match[1].length-1}:null;}
  function mentions(){menu.replaceChildren();const query=mentionQuery();if(!query){menu.style.display='none';return;}const matches=[{username:'everyone',displayName:'Everyone'},...roster].filter(u=>u.username.toLowerCase().includes(query.query)||u.displayName.toLowerCase().includes(query.query)).slice(0,5);for(const user of matches){const button=document.createElement('button');button.textContent=user.displayName+' @'+user.username;button.onpointerdown=e=>{e.preventDefault();const range=document.createRange();range.setStart(query.node,query.start);range.setEnd(query.node,query.end);savedRange=range;restore();document.execCommand('insertText',false,'@'+user.username+' ');menu.style.display='none';changed();};menu.append(button);}const rect=getSelection().getRangeAt(0).getBoundingClientRect();menu.style.bottom=Math.max(8,innerHeight-rect.top+8)+'px';menu.style.display=matches.length?'block':'none';}
  function selectionFormats(sel){
    const range=sel.getRangeAt(0), nodes=[];
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(!node.textContent.trim()||!range.intersectsNode(node))continue;
      const start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:node.length;
      if(end>start)nodes.push(node.parentElement);
    }
    const fallback=sel.anchorNode.nodeType===1?sel.anchorNode:sel.anchorNode.parentElement;
    const elements=sel.isCollapsed?[fallback]:nodes;
    const every=predicate=>elements.length>0&&elements.every(predicate);
    const formats={
      bold:sel.isCollapsed?document.queryCommandState('bold'):every(el=>Number(getComputedStyle(el).fontWeight)>=600),
      italic:sel.isCollapsed?document.queryCommandState('italic'):every(el=>getComputedStyle(el).fontStyle==='italic'),
      underline:sel.isCollapsed?document.queryCommandState('underline'):every(el=>{for(let item=el;item&&item!==editor;item=item.parentElement)if(getComputedStyle(item).textDecorationLine.includes('underline'))return true;return false;}),
      link:every(el=>!!el.closest('a'))
    };
    for(let level=1;level<=5;level++)formats['h'+level]=every(el=>!!el.closest('h'+level));
    return formats;
  }
  function reportSelection(){const sel=getSelection();if(sel.rangeCount&&editor.contains(sel.anchorNode)){savedRange=sel.getRangeAt(0).cloneRange();send('selection',{text:sel.toString(),formats:selectionFormats(sel)});mentions();}}
  let explicitParagraph=false;
  editor.addEventListener('beforeinput',event=>{if(event.inputType==='insertParagraph'&&!explicitParagraph&&!event.isComposing){event.preventDefault();document.execCommand('insertLineBreak');changed();reportSelection();}});
  document.addEventListener('selectionchange',reportSelection);
  editor.addEventListener('input',()=>{changed();reportSelection();});
  editor.addEventListener('paste',event=>{event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));});
  editor.addEventListener('click',event=>{if(event.target.closest('a'))event.preventDefault();});
  window.editorCommand=function(command,payload){
    if(command==='flush'){send('done',{markdown:markdown()});return;}
    if(command==='resolve'){for(const image of editor.querySelectorAll('img'))if(image.dataset.source===payload.source)image.src=payload.url;return;}
    restore();
    if(command==='format'){if(payload==='paragraph'){explicitParagraph=true;document.execCommand('insertParagraph');explicitParagraph=false;}else if(/^h[1-5]$/.test(payload))document.execCommand('formatBlock',false,payload);else document.execCommand(payload==='italic'?'italic':payload==='underline'?'underline':'bold',false,null);}
    if(command==='link'){const a=document.createElement('a');a.href=payload.url;a.textContent=payload.label;const sel=getSelection(),range=sel.rangeCount?sel.getRangeAt(0):null;if(range){range.deleteContents();range.insertNode(a);range.setStartAfter(a);range.collapse(true);savedRange=range;}}
    if(command==='image'){const image=document.createElement('img');image.src=payload.url;image.dataset.source=payload.source;image.alt='Image';const sel=getSelection(),range=sel.rangeCount?sel.getRangeAt(0):null;if(range){range.deleteContents();range.insertNode(image);range.setStartAfter(image);range.collapse(true);savedRange=range;}}
    changed();reportSelection();
  };
  editor.focus();const range=document.createRange();range.selectNodeContents(editor);range.collapse(false);savedRange=range;restore();send('ready');
  </script></body></html>`;
}
