if(location.origin==='http://127.0.0.1:18341'&&location.pathname==='/'){
 chrome.runtime.sendMessage({wake:true}).catch(()=>{});
}
