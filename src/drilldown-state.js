import { objectTypes } from './scene-objects.js';

export const cityOverview = Object.freeze({
  viewLevel:'L0', selectedObjectId:null, selectedBuildingId:null, selectedFloorId:null,
  selectedZoneId:null, selectedDeviceId:null, cameraMode:'orbit', activeScene:'city', regionId:null, mode:'surface',
});

export const interiorZones = [
  {id:'atrium-hall', name:'中央商业中庭', region:'atrium', floor:'1F', layout:'atrium', specialty:'video', devices:['AT-101','CAM-01','EL-401']},
  {id:'retail-unit', name:'典型商铺', region:'shopping', floor:'1F', layout:'shop', specialty:'fire', devices:['FA-02','FA-03','SC-201']},
  {id:'dining-west', name:'西翼餐饮区', region:'shopping', floor:'1F', layout:'dining', specialty:'fire', devices:['IC-D1','FA-01','FA-03']},
  {id:'tower-switchgear', name:'配电室', region:'tower-a', floor:'12F', layout:'electric', specialty:'electric', devices:['ELC-01','ELC-04','IC-E12']},
  {id:'pump-room', name:'消防泵房', region:'parking', floor:'B2', layout:'water', specialty:'water', devices:['WT-01','WT-02','WT-03','WT-04','WT-05']},
  {id:'parking-b2', name:'B2 地下停车区', region:'parking', floor:'B2', layout:'garage', specialty:'garage', devices:['B2-201','HY-221','PK-01','IC-G2']},
  {id:'parking-b3', name:'B3 地下停车区', region:'parking', floor:'B3', layout:'garage', specialty:'garage', devices:['B3-201','IC-G3']},
  {id:'exit-stair', name:'楼梯间及疏散通道', region:'shopping', floor:'1F', layout:'evacuation', specialty:'evacuation', devices:['EV-01','EV-02','FD-202']},
];

export function chooseObject(state, object){
  if(object.objectType===objectTypes.city)return {...cityOverview,cameraMode:state.cameraMode,selectedObjectId:object.id,activeScene:'context'};
  if(object.objectType!==objectTypes.core)return state;
  return coreView(state);
}

export function coreView(state){
  return {...cityOverview,viewLevel:'L1',selectedObjectId:'complex',selectedBuildingId:'complex',cameraMode:state.cameraMode,activeScene:'complex',regionId:'complex'};
}

export function inspectCore(state,{level,regionId,mode='surface',floor=null,zone=null,device=null}){
  if(state.selectedBuildingId!=='complex')return state;
  return {...state,viewLevel:level,selectedObjectId:regionId,regionId,mode,
    selectedFloorId:floor,selectedZoneId:zone,selectedDeviceId:device,
    activeScene:zone?'interior':floor&&mode==='surface'?'floor':mode==='surface'?'complex':'underground'};
}
