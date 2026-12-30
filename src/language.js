// Translate at the presentation boundary. Dialog nodes and focus survive a switch.
(function(root) {
  'use strict';
  const key='ougon-kikan:language', words=root.GoldChinese;
  let chinese=false;
  try { chinese=localStorage.getItem(key)==='zh-CN'; } catch {}
  // Match whole sentences before shorter labels within them. Dynamic messages
  // join labels, numbers and punctuation, so never translate the output twice.
  const pattern=new RegExp(Object.keys(words).sort((a,b)=>b.length-a.length)
    .map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
  function text(source) {
    if(!chinese || typeof source!=='string') return source;
    if(Object.hasOwn(words,source)) return words[source];
    if(!/[一-龥ぁ-ヿ]/.test(source)) return source;
    // 枚 counts both coins and cards in Japanese.
    const phrase=source.replace(/(予約|雷火|機巧|錬金)(　\d+ )枚(?!目)/g,'$1$2张');
    return phrase.replace(pattern,part=>words[part]);
  }
  const originals=new WeakMap();
  function write(el,source) {
    const value=text(source);
    if(el.textContent!==value) el.textContent=value;
    if(el.firstChild) originals.set(el.firstChild,source);
  }
  function translate(node) {
    if(node.nodeType===Node.TEXT_NODE) {
      const source=originals.get(node)??node.data;
      originals.set(node,source);
      const value=text(source);
      if(node.data!==value) node.data=value;
      return;
    }
    if(node.nodeType!==Node.ELEMENT_NODE || node.id==='language') return;
    for(const name of ['title','aria-label']) {
      const attr=node.getAttributeNode(name);
      if(!attr) continue;
      const source=originals.get(attr)??attr.value;
      originals.set(attr,source);
      attr.value=text(source);
    }
    node.childNodes.forEach(translate);
  }
  function refresh() {
    document.documentElement.lang=chinese?'zh-CN':'ja';
    const button=document.getElementById('language');
    button.lang=chinese?'ja':'zh-CN';
    button.textContent=chinese?'日本語':'简体中文';
    translate(document.querySelector('title'));
    translate(document.getElementById('viewport'));
    const diagnostics=document.getElementById('diagnostics');
    if(diagnostics) translate(diagnostics);
  }
  function toggle() {
    chinese=!chinese;
    refresh();
    try { localStorage.setItem(key,document.documentElement.lang); } catch {}
  }
  root.GoldLanguage={text,translate,write,toggle};
  refresh();
})(globalThis);
