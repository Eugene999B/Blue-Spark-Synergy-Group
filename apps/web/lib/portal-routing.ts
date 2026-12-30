// Keep the public customer experience separate from the staff workspace.
// This is route separation, not a replacement for staff authentication or authorization.
export function staffPageBlocked(portal:"company"|"customer"|"staff"|undefined,target:"company"|"customer"|"staff",path:string):boolean{
 return (portal==="company"||portal==="customer")&&target==="staff"&&!path.startsWith("/verify/");
}
