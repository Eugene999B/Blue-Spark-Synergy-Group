// This release deliberately ignores the previous theme key so all browsers start
// in light mode once. Only an explicit choice made after this release is saved.
export type Theme="light"|"dark";
type Preference={theme:Theme;at:number};
type ThemeController={sync:()=>Theme;select:(theme:Theme)=>Theme};
declare global {interface Window {blueSparkThemeV3?:ThemeController}}

// Keep this initializer self-contained: the layout runs its exact source before
// hydration to prevent a previously saved dark theme flashing on screen.
export function installThemeController():ThemeController {
 const key="blue-spark-theme-v3",obsolete=["blue-spark-theme","blue-spark-theme-v2"];
 const host=location.hostname,shared=host==="bluesparksynergygroup.com"||host.endsWith(".bluesparksynergygroup.com");
 let latest:Preference={theme:"light",at:0};
 function parse(value:string|null|undefined):Preference|null{
  const m=/^(light|dark)\.([0-9]{1,16})$/.exec(value||"");if(!m)return null;
  const at=Number(m[2]);return Number.isSafeInteger(at)&&at>0?{theme:m[1] as Theme,at}:null;
 }
 function apply(theme:Theme){
  const scheme=theme==="light"?"only light":"dark";
  document.documentElement.dataset.bsTheme=theme;
  document.documentElement.style.colorScheme=scheme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content",scheme);
  return theme;
 }
 function sync():Theme{
  // Storage can be denied independently of cookies. Prefer the newest explicit
  // choice, including the in-memory preference if both browser stores are off.
  const candidates: (Preference|null)[]=[latest];
  try{candidates.push(parse(localStorage.getItem(key)));}catch{}
  if(shared)try{
   for(const part of document.cookie.split(";")){
    const item=part.trim();if(item.startsWith(key+"="))candidates.push(parse(item.slice(key.length+1)));
   }
  }catch{}
  for(const value of candidates)if(value&&value.at>latest.at)latest=value;
  return apply(latest.theme);
 }
 function select(theme:Theme):Theme{
  sync();latest={theme,at:Math.max(Date.now(),latest.at+1)};
  const value=theme+"."+latest.at;
  try{localStorage.setItem(key,value);}catch{}
  if(shared)try{document.cookie=key+"="+value+"; Domain=bluesparksynergygroup.com; Path=/; Max-Age=31536000; SameSite=Lax; Secure";}catch{}
  apply(theme);window.dispatchEvent(new Event("blue-spark-theme-change"));return theme;
 }
 // Expire old theme preferences on this browser only; never touch sessions or other settings.
 // The new version also ignores writes from tabs that still run the older controller.
 for(const legacy of obsolete){
  try{localStorage.removeItem(legacy);}catch{}
  try{document.cookie=legacy+"=; Path=/; Max-Age=0; SameSite=Lax; Secure";if(shared)document.cookie=legacy+"=; Domain=bluesparksynergygroup.com; Path=/; Max-Age=0; SameSite=Lax; Secure";}catch{}
 }
 const controller={sync,select};window.blueSparkThemeV3=controller;sync();return controller;
}
export function browserThemeController(){return window.blueSparkThemeV3??installThemeController();}
export const themeBootstrap="("+installThemeController.toString()+")();";
