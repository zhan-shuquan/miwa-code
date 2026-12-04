import assert from 'node:assert/strict';
import {resolveLocalEnvironment} from '../js/shell/local-environment.js';
import {HOME_REGISTRY} from '../js/config/home-registry.js';
import {configureSelectionNavigation,selectionRouteAllowed} from '../js/config/selection-navigation.js';

for (const [region,label,zone,hour] of [
  ['东京','日本・東京','Asia/Tokyo','09'], ['千叶','日本・千葉','Asia/Tokyo','09'],
  ['福建','中国・福建','Asia/Shanghai','08'], ['上海','中国・上海','Asia/Shanghai','08']
]) {
  const actual=resolveLocalEnvironment({locationName:region,countryName:'日本',timeZone:'Asia/Tokyo'});
  assert.equal(actual.locationLabel,label);assert.equal(actual.timeZone,zone);
  assert.equal(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',timeZone:actual.timeZone}).format(new Date('2026-11-28T00:00:00Z')),hour);
  assert.equal(actual.latitude,null);assert.equal(actual.longitude,null);
}
assert.equal(resolveLocalEnvironment({}).locationLabel,'地区未确认');
assert.equal(resolveLocalEnvironment({timeZone:'invalid'}).latitude,null);
assert.equal(resolveLocalEnvironment({latitude:'',longitude:''}).longitude,null);
assert.equal(resolveLocalEnvironment({latitude:91,longitude:181}).latitude,null);
assert.equal(resolveLocalEnvironment({locationName:'东京',latitude:35.6762,longitude:139.6503}).latitude,35.6762);
const defaults={locationName:'东京',timeZone:'Asia/Tokyo',latitude:35.6762,longitude:139.6503};
assert.equal(resolveLocalEnvironment({locationName:'福建',timeZone:'Asia/Shanghai'},defaults).latitude,null);
assert.equal(resolveLocalEnvironment({locationName:'东京',timeZone:'Asia/Tokyo'},defaults).latitude,35.6762);
const homes=Object.keys(HOME_REGISTRY);assert.equal(homes.length,12);
globalThis.window={AIONE_SELECTION_WORKSPACE_ENABLED:true,location:{hostname:'example.test'}};
const elements=[...homes,'calendar','ai-office','unregistered'].map(route=>({dataset:{headerRoute:route},hidden:false}));
globalThis.document={querySelectorAll:selector=>selector==='[data-header-route]'?elements:elements.filter(e=>e.dataset.headerRoute==='work')};
const calls=[];
for (const [profile, invite] of [['86000',true],['86004',false],['86009',false],['no-selection',false]]) {
  globalThis.fetch=async path=>{calls.push(path);return {ok:true,json:async()=>({manageInvitations:invite})};};
  await configureSelectionNavigation();
  for (const home of homes) {
    assert.equal(elements.find(e=>e.dataset.headerRoute===home).hidden,false,`${profile}: ${home}`);
    assert.equal(selectionRouteAllowed(home),true);
  }
  assert.equal(window.AIONE_MANAGE_INVITATIONS,invite);
  assert.equal(selectionRouteAllowed('work-mine'),true);
  assert.equal(selectionRouteAllowed('company-positioning'),true);
  assert.equal(selectionRouteAllowed('unregistered'),false);
  assert.equal(selectionRouteAllowed('work-batch'),false);
}
assert(calls.every(path=>path.endsWith('/employee-invitations/capabilities')),'Navigation must not query selection grants');
let release;
globalThis.fetch=()=>new Promise(resolve=>{release=resolve;});
const pending=configureSelectionNavigation();
assert.equal(elements.find(e=>e.dataset.headerRoute==='finance-home').hidden,false);
assert.equal(window.AIONE_MANAGE_INVITATIONS,false);
release({ok:true,json:async()=>({manageInvitations:false})});await pending;
globalThis.fetch=async()=>{throw Error('offline')};
await configureSelectionNavigation();
assert.equal(window.AIONE_MANAGE_INVITATIONS,false);
for(const home of homes)assert.equal(elements.find(e=>e.dataset.headerRoute===home).hidden,false);
assert.equal(elements.find(e=>e.dataset.headerRoute==='work').href,'#/work');
console.log('PASS: all 12 homes for four profiles, nested routes, offline navigation, independent invitation authorization, JP/CN local clocks');
