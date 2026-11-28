// #Agentrunner — Local-only challenge reference; host must bind stop to visibility/pagehide and unmount.
export function createLocalLocationChallenge({geolocation,onPosition,onError=()=>{},onClear=()=>{}}={}){
  if(!geolocation||typeof geolocation.watchPosition!=="function"||typeof geolocation.clearWatch!=="function"||typeof onPosition!=="function")throw Error("LOCATION_ADAPTER_REQUIRED");
  let active=false,watchId=null,generation=0;
  function stop(){active=false;generation++;const id=watchId;watchId=null;try{if(id!==null)geolocation.clearWatch(id)}finally{onClear()}}
  function start({consent=false,secureContext=false}={}){
    if(consent!==true||secureContext!==true)throw Error("LOCATION_CONSENT_REQUIRED");
    if(active)return false;
    active=true;const current=++generation;
    try{
      const id=geolocation.watchPosition(p=>{
        if(!active||current!==generation)return;
        const {latitude,longitude,accuracy}=p?.coords??{};
        if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180||!Number.isFinite(accuracy)||accuracy<0)return;
        // Only a transient coarse local display; no network, logging or persistence.
        onPosition({latitude:Math.round(latitude*100)/100,longitude:Math.round(longitude*100)/100,accuracy:Math.max(1000,Math.ceil(accuracy))});
      },()=>{if(active&&current===generation){stop();onError("LOCATION_UNAVAILABLE")}}, {enableHighAccuracy:false,maximumAge:0,timeout:10000});
      if(active&&current===generation)watchId=id;else geolocation.clearWatch(id);
      return active;
    }catch{stop();onError("LOCATION_UNAVAILABLE");return false}
  }
  return Object.freeze({start,stop});
}
