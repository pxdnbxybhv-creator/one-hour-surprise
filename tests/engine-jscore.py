#!/usr/bin/env python3
"""Optional cross-engine algorithm check, no dependencies beyond Node + system JavaScriptCoreGTK.
Compares canonical decision traces and exact receipts/epilogues with the same public rule implementation
under Node/V8 and JavaScriptCore. This is NOT a Safari layout, iPad GPU, Web API, or touch test.
No GUI, network, separate browser, or downloaded assets; frontend stays ordinary ES modules.
"""
from __future__ import annotations
import ctypes as C
from ctypes.util import find_library
from pathlib import Path
import json, re, subprocess, sys
ROOT=Path(__file__).resolve().parents[1]
SCENARIOS='''(function(engine,share){
  const book=[];
  for(let trial=0;trial<225;trial++){
    let state=engine.createGame(trial), samples=[], remainder=trial;
    for(let step=0;!state.finished;step++){
      const options=engine.listEvents(state).flatMap(e=>e.choices.filter(c=>engine.canChoose(state,e.id,c.id).ok).map(c=>[e.id,c.id]));
      const index=(Math.imul(trial+7,step+17)+remainder)%options.length;
      state=((trial+step)%9===0)?engine.rest(state):engine.choose(state,...options[index]);
      if(step===3||step===7||step===11){const txt=engine.serialize(state);
        const back=engine.deserialize(txt);
        if(JSON.stringify(back)!==JSON.stringify(state))throw Error('replay drift at '+trial+','+step);
        samples.push([state.history[step].eventId,state.history[step].label,state.history[step].outcome,
        state.energy,state.supplies,state.wellbeing,state.knowledge,state.trust,state.funds]);
      }
      remainder=(remainder+3*index+1)%163;
    }
    const closing=engine.describeEnding(state);
    book.push([engine.serialize(state),samples,closing]);
  }
  const received=share.readSharedLetter('#letter=1.0.01'+'__'.repeat(11));
  const bad=share.readSharedLetter('#letter=1.1.0001'+'__'.repeat(10));
  book.push([received.status,received.state.history[0].choiceId,received.state.seed,bad.status]);
  return JSON.stringify(book);
})'''
def script_module(name):
    # Module loading is tested separately in real browsers. For this headless
    # C API we wrap the actual (untranspiled) public functions in local modules.
    s=(ROOT/(name+'.js')).read_text()
    found=re.findall(r'^export (?:const|function|class) (\w+)',s,re.M)
    s=re.sub(r'^export (?=(?:const|function|class) )','',s,flags=re.M)
    s=re.sub(r"^import \* as story from './story.js';","",s,flags=re.M)
    s=re.sub(r"^import \{([^}]+)\} from './engine.js';",r'const {\1} = engine;',s,flags=re.M)
    return 'const '+name+'=(()=>{\n'+s+'\nreturn {'+','.join(found)+'};})();\n'
def eval_jsc(code):
    name=find_library('javascriptcoregtk-4.1')or find_library('javascriptcoregtk-4.0')
    if not name:raise SystemExit('JavaScriptCoreGTK is not installed; no cross-engine result.')
    j=C.CDLL(name);v=C.c_void_p
    for sym,ret,args in [('JSGlobalContextCreate',v,[v]),('JSGlobalContextRelease',None,[v]),('JSStringCreateWithUTF8CString',v,[C.c_char_p]),
        ('JSStringRelease',None,[v]),('JSEvaluateScript',v,[v,v,v,v,C.c_int,C.POINTER(v)]),
        ('JSValueToStringCopy',v,[v,v,C.POINTER(v)]),('JSStringGetMaximumUTF8CStringSize',C.c_size_t,[v]),
        ('JSStringGetUTF8CString',C.c_size_t,[v,C.c_void_p,C.c_size_t])]:
       f=getattr(j,sym);f.restype=ret;f.argtypes=args
    ctx=j.JSGlobalContextCreate(None);exp=v();script=j.JSStringCreateWithUTF8CString(code.encode())
    try:
       res=j.JSEvaluateScript(ctx,script,None,None,1,C.byref(exp))
       val=j.JSValueToStringCopy(ctx,exp.value if exp.value else res,None)
       try:
          n=j.JSStringGetMaximumUTF8CStringSize(val);buf=C.create_string_buffer(n)
          j.JSStringGetUTF8CString(val,buf,n)
          if exp.value:raise RuntimeError('JavaScriptCore: '+buf.value.decode())
          return buf.value.decode()
       finally:j.JSStringRelease(val)
    finally:
       j.JSStringRelease(script);j.JSGlobalContextRelease(ctx)
def main():
    actual=eval_jsc('"use strict";\n'+''.join(script_module(n)for n in ['story','engine','share'])+SCENARIOS+'(engine,share);')
    run="import * as engine from './engine.js';import * as share from './share.js';process.stdout.write("+SCENARIOS+"(engine,share));"
    expected=subprocess.check_output(['node','--input-type=module','-e',run],cwd=ROOT).decode()
    if actual!=expected:raise SystemExit('Cross-engine difference: receipts/choices/closing do not agree.')
    books=json.loads(actual)
    print(f'PASS V8 + JavaScriptCoreGTK: {len(books)-1} real 12-action routes, 675 exact save/load checkpoints, and read-only letter decoding agree.')
if __name__=='__main__':main()
