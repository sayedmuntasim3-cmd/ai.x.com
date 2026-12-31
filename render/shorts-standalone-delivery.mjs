/** Standalone Shorts review/download manifest. This is not the film delivery
 * system, a publication approval, or a substitute for audience/rights review. */
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, lstatSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { cleanShortDetails, makeShortKit } from "../engine/src/shorts-delivery.mjs";

export const STANDALONE_DELIVERY = "standalone-delivery.json";

/** @param {string} outDir @param {any} data */
function persist(outDir,data){
  mkdirSync(outDir,{recursive:true});
  const file=join(outDir,STANDALONE_DELIVERY);
  const temp=join(outDir,`.standalone-delivery-${randomUUID()}.tmp`);
  writeFileSync(temp,JSON.stringify({version:1,kind:"standalone-short",ready:false,...data},null,2),{flag:"wx"});
  renameSync(temp,file);
}

/** Replace previous manifest before render starts; never advertise stale media.
 * @param {string} outDir @param {"rendering"|"render-failed"} state */
export function standaloneDeliveryState(outDir,state){
  persist(outDir,{state,downloads:[],kit:null,quality:null});
}

/** Fixed-name, regular nonempty files only; return no local paths.
 * @param {string} outDir @param {string} name */
async function artifact(outDir,name){
  try{
    const path=join(outDir,name),before=lstatSync(path);
    if(!before.isFile()||before.size<=0)return null;
    const hash=createHash("sha256");
    for await(const chunk of createReadStream(path))hash.update(chunk);
    const after=lstatSync(path);
    if(!after.isFile()||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs)return null;
    return {name,bytes:after.size,sha256:hash.digest("hex")};
  }catch{return null;}
}

/** Only present one current successful standalone render and its matching cover.
 * Do not carry report paths, raw stderr, source voice, authorizations or tickets.
 * @param {string} outDir @param {any} report @param {any} rawWords */
export async function writeStandaloneDelivery(outDir,report,rawWords){
  const row=report?.count===1&&Array.isArray(report.shorts)&&report.shorts.length===1?report.shorts[0]:null;
  if(!row||row.failed||row.id!=="short-1"||typeof row.file!=="string"||resolve(row.file)!==resolve(outDir,"short-1.mp4")||row.width!==1080||row.height!==1920){
    standaloneDeliveryState(outDir,"render-failed");return;
  }
  const video=await artifact(outDir,"short-1.mp4");
  if(!video){standaloneDeliveryState(outDir,"render-failed");return;}
  const kit=makeShortKit(row,rawWords,null);
  const maybeCover=Number.isInteger(kit.coverFrame)?await artifact(outDir,"short-1.cover.jpg"):null;
  const cover=maybeCover&&maybeCover.sha256===row.editorial?.coverProof?.sha256?maybeCover:null;
  const clean=cleanShortDetails([{id:row.id,state:"delivered",seconds:row.seconds,quality:row.quality,kit:{...kit,coverFrame:cover?kit.coverFrame:null}}])?.[0];
  if(!clean||clean.seconds===null){standaloneDeliveryState(outDir,"render-failed");return;}
  const rights=row.editorial?.rights;
  const motion=row.editorial?.sourceMotionShare;
  // Current standalone product remains private review only, even with a
  // technically passing file. No invented quality score or view prediction.
  persist(outDir,{
    state:"review-only",downloads:[{...video,kind:"video"},...(cover?[{...cover,kind:"cover",frame:kit.coverFrame}]:[])],
    seconds:clean.seconds,portrait:{width:1080,height:1920},kit:clean.kit,
    quality:{...clean.quality,ready:false},
    evidence:{sourceRights:Number.isInteger(rights?.total)&&rights.total>0?rights.blocked>0?"blocked":rights.unreviewed>0?"unreviewed":rights.declaredCommercial===rights.total?"declared-reviewed":"review-pending":"unreviewed",
      independentMotionShare:typeof motion==="number"&&Number.isFinite(motion)&&motion>=0&&motion<=1?motion:null,
      audience:"independent-review-required"},
  });
}
