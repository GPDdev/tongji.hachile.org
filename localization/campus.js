(() => {
  const langs = ['fz','en','ja','ko','de','fr','it'];
  const path = location.pathname.replace(/^\/(fz|en|ja|ko|de|fr|it)(?=\/|$)/, '').replace(/index\.html$/, '') || '/';
  const current = document.documentElement.dataset.edition;
  function switchLanguage(code) {
    const target = new URL(location.href);
    target.pathname = (langs.includes(code) ? '/' + code : '') + path;
    target.searchParams.delete('lang');
    location.assign(target.href);
  }
  const menu = document.getElementById('campus-language');
  if (menu) menu.addEventListener('change', () => switchLanguage(menu.value));
  const original = document.getElementById('source-edition');
  if (original) original.addEventListener('click', event => {event.preventDefault(); switchLanguage('zh')});
  const back = document.getElementById('notice-return');
  if (back && document.referrer && new URL(document.referrer).origin === location.origin &&
      !new URL(document.referrer).pathname.endsWith('terms.html')) back.href = document.referrer;
  const strings = window.campusStrings;
  if (!strings) return;
  const words = Object.keys(strings).filter(s => s.length >= 2 && s.length <= 35 && /^[\u3400-\u9fff]+$/.test(s)).sort((a,b) => b.length-a.length);
  const pattern = words.length ? new RegExp(words.join('|'), 'g') : null;
  const done = new WeakMap();
  function translate(raw) {
    if (!raw || !/[\u3400-\u9fff]/.test(raw)) return raw;
    const value = raw.trim().replace(/\s+/g, ' ');
    if (strings[value]) return raw.replace(raw.trim(), () => strings[value]);
    if (!pattern || value.length>120) return raw;
    return raw.replace(pattern, term => strings[term]);
  }
  function apply(node) {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest('script,style,textarea,code,pre,[contenteditable],[translate=no],#unigun,option:not([value])')) return;
      if (done.get(node) === node.data) return;
      const text = translate(node.data);
      done.set(node, text);
      if (text !== node.data) node.data = text;
    } else if (node.nodeType === 1 && !node.matches('script,style,textarea,code,pre,[translate=no],#unigun')) {
      for (const a of ['aria-label','placeholder','title','alt']) {
        if (!node.hasAttribute(a)) continue;
        const val = node.getAttribute(a);
        const translated = translate(val);
        if (val !== translated) node.setAttribute(a,translated);
      }
      Array.from(node.childNodes).forEach(apply);
    }
  }
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type==='characterData') apply(change.target);
      else if(change.type==='attributes') {
        if(!change.target.closest('[translate=no],#unigun')) {
          const key=change.attributeName, val=change.target.getAttribute(key);
          const replacement=translate(val);
          if(val!==replacement && !Object.values(strings).includes(val)) change.target.setAttribute(key,replacement);
        }
      } else change.addedNodes.forEach(apply);
    }
  });
  apply(document.body);
  observer.observe(document.body, {childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','placeholder','alt']});
})();
