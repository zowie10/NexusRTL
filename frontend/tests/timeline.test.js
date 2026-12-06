import test from 'node:test';
import assert from 'node:assert/strict';
import { nexusReducer } from '../src/context/nexusReducer.js';
import { backendToFrontendIR } from '../src/data/irConverter.js';
const ir = {module_name:'adder',interface_def:[{name:'a',width:8,direction:'input'}],timing_fsm:{},constraints:{},control_data_flow:{}};
const base = () => ({...backendToFrontendIR(ir),irRevision:1,checkedRevision:1,checkStatus:'passed',defects:[],messages:[],currentStage:3});
test('check events retain round anchors and stale results cannot update timeline or stage',()=>{
 let s=base();
 s=nexusReducer(s,{type:'ADD_MESSAGE',payload:{id:'c1',kind:'check',revision:1,status:'pending'}});
 s=nexusReducer(s,{type:'SET_CHECK_PENDING'}); assert.equal(s.currentStage,3);
 s=nexusReducer(s,{type:'SET_NOTES',payload:'edited'});
 assert.equal(s.messages[0].status,'stale'); assert.equal(s.checkStatus,'unchecked');
 const before=s;
 s=nexusReducer(s,{type:'UPDATE_MESSAGE',id:'c1',revision:1,payload:{status:'complete'}}); assert.equal(s,before);
 s=nexusReducer(s,{type:'SET_STAGE',revision:1,payload:4}); assert.equal(s,before);
});
test('same revision recheck verifies historical repair and no-op repair preserves check',()=>{
 let s=base(); const changed=structuredClone(ir);changed.interface_def[0].width=16;
 s=nexusReducer(s,{type:'APPLY_IR_FIX',revision:1,payload:backendToFrontendIR(changed),defectId:'d'});
 assert.equal(s.messages[0].kind,'fix'); assert.equal(s.checkStatus,'unchecked');
 s=nexusReducer(s,{type:'SET_CHECK_RESULT',eventId:'c2',payload:{revision:2,passed:true,defects:[]}});
 assert.equal(s.messages[0].report.verified,true);assert.equal(s.showUndoBar,false);
 s=nexusReducer(s,{type:'APPLY_IR_FIX',revision:2,payload:backendToFrontendIR(changed)});
 assert.equal(s.irRevision,2);assert.equal(s.checkStatus,'passed');assert.equal(s.messages.at(-1).report.changes.length,0);
});
test('pending repair event is replaced in place by actual change report, including no-op',()=>{
 let s=base();
 s=nexusReducer(s,{type:'ADD_MESSAGE',payload:{id:'repair',kind:'progress',revision:1,status:'pending'}});
 const changed=structuredClone(ir);changed.interface_def[0].width=16;
 s=nexusReducer(s,{type:'APPLY_IR_FIX',revision:1,eventId:'repair',payload:backendToFrontendIR(changed)});
 assert.equal(s.messages.length,1);assert.equal(s.messages[0].id,'repair');assert.equal(s.messages[0].status,'complete');assert.equal(s.messages[0].report.changes.length,1);
 s=nexusReducer(s,{type:'ADD_MESSAGE',payload:{id:'no-op',kind:'progress',revision:2,status:'pending'}});
 s=nexusReducer(s,{type:'APPLY_IR_FIX',revision:2,eventId:'no-op',payload:backendToFrontendIR(changed)});
 assert.equal(s.messages.length,2);assert.equal(s.messages[1].id,'no-op');assert.equal(s.messages[1].report.changes.length,0);assert.equal(s.irRevision,2);
});
test('transport failure preserves valid check, fatal recheck revokes generation',()=>{
 let s=nexusReducer(base(),{type:'SET_CHECK_PENDING'});
 s=nexusReducer(s,{type:'SET_CHECK_ERROR',revision:1});assert.equal(s.checkStatus,'passed');
 s=nexusReducer(s,{type:'SET_CHECK_RESULT',payload:{revision:1,passed:true,defects:[{type:'warning'}]}}); assert.equal(s.generateLocked,false);
 s=nexusReducer(s,{type:'SET_CHECK_RESULT',payload:{revision:1,passed:false,defects:[{type:'fatal'}]}});assert.equal(s.generateLocked,true);
});
