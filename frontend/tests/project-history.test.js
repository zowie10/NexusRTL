import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProjectHistory, saveProjectHistory, orderProjects } from '../src/data/projectHistory.js';
const storage = () => { let value = null; return { getItem: () => value, setItem: (_, v) => { value = v; } }; };
test('pins persist and ordering keeps recent order within each group', () => {
  const store = storage();
  const projects = [{name:'a',path:'a'}, {name:'b',path:'b',pinned:true}, {name:'c',path:'c',pinned:true}];
  saveProjectHistory(projects, projects[1], store);
  const restored = loadProjectHistory(store);
  assert.deepEqual(orderProjects(restored.projects).map(p=>p.name), ['b','c','a']);
  assert.equal(restored.activeProject.pinned, true);
  assert.deepEqual(orderProjects(restored.projects.map(p=>({...p,pinned:false}))).map(p=>p.name), ['a','b','c']);
});
test('removed project stays absent after reload and selection clears', () => {
  const store = storage();
  const alpha = { name: 'alpha', path: 'alpha' }, beta = { name: 'beta', path: 'beta' };
  saveProjectHistory([alpha, beta], alpha, store);
  saveProjectHistory([beta], null, store);
  assert.deepEqual(loadProjectHistory(store), { projects: [beta], activeProject: null });
});
test('restores recent projects and selected project after remount', () => {
  const store = storage();
  const projects = [{ name: 'alpha', path: 'parent/alpha' }, { name: 'beta', path: 'parent/beta' }];
  saveProjectHistory(projects, projects[1], store);
  assert.deepEqual(loadProjectHistory(store), { projects, activeProject: projects[1] });
});
test('does not serialize directory handles or credentials', () => {
  const store = storage();
  const handle = {}; handle.circular = handle;
  saveProjectHistory([{ name: 'alpha', path: 'alpha', directoryHandle: handle, apiKey: 'not-to-store' }], null, store);
  assert.deepEqual(loadProjectHistory(store), { projects: [{ name: 'alpha', path: 'alpha' }], activeProject: null });
});
test('empty or corrupt history has no selected project', () => {
  assert.deepEqual(loadProjectHistory(storage()), { projects: [], activeProject: null });
  assert.deepEqual(loadProjectHistory({ getItem: () => '{bad' }), { projects: [], activeProject: null });
});
