const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const load=require('./load-ts.cjs');

test('assistant answers render readable headings, emphasis, lists and tables; owner prompts stay literal', async()=>{
  const {default:ReactMarkdown}=await import('react-markdown');
  const {default:remarkGfm}=await import('remark-gfm');
  const MarkdownPreview=({source})=>React.createElement(ReactMarkdown,{remarkPlugins:[remarkGfm]},source);
  const mock=new Proxy({},{get:()=>()=>null});
  const requireFor=id=>{
    if(id==='react')return React;
    if(id==='react/jsx-runtime')return require('react/jsx-runtime');
    if(id==='react-i18next')return {useTranslation:()=>({t:key=>key})};
    if(id==='@/i18n/useDirection')return {useRtl:()=>false};
    if(id==='./historyModel')return load('src/renderer/src/components/historyModel.ts');
    if(id==='@/markdown/MarkdownPreview')return {MarkdownPreview};
    return mock;
  };
  const code=ts.transpileModule(fs.readFileSync('src/renderer/src/components/HistoryView.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,requireFor);
  const text='## Product findings\n\n**Ready for review**\n\n- E-Invitation\n- YamconTools\n\n| Product | State |\n| --- | --- |\n| E-Invitation | Draft |';
  const reply=renderToStaticMarkup(React.createElement(mod.exports.HistoryRow,{item:{id:'reply',kind:'assistant',at:null,text}}));
  assert.match(reply,/<h2>Product findings<\/h2>/);
  assert.match(reply,/<strong>Ready for review<\/strong>/);
  assert.match(reply,/<ul>/);assert.match(reply,/<table>/);
  const owner=renderToStaticMarkup(React.createElement(mod.exports.HistoryRow,{item:{id:'owner',kind:'user',at:null,text:'**keep this literal**'}}));
  assert.match(owner,/\*\*keep this literal\*\*/);assert.doesNotMatch(owner,/<strong>/);
});
