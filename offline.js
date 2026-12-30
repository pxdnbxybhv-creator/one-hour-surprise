/* Optional full offline asset cache. Respect the browser's Save-Data preference. */
if ('serviceWorker' in navigator && !navigator.connection?.saveData && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', {scope:'./'}).catch(()=>{}), {once:true});
}
