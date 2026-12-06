import { requireGdpServerRole, GdpAccessError } from '@/lib/gdpServerSecurity';
import { writeGdpAudit } from '@/lib/gdpAudit';
import { query } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, mkdir, cp, rm, stat, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { createHash, timingSafeEqual } from 'node:crypto';
export const runtime='nodejs';
export const dynamic='force-dynamic';
let busy=false;
const attempts=new Map<number,{count:number,until:number}>();
const hash=(s:string)=>createHash('sha256').update(s).digest();
/* GDP_BACKUP_FIX_V73 */

function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  output?: string
) {
  return new Promise<void>((resolve,reject)=>{

    console.log(
      '[GDP BACKUP] Execution:',
      path.basename(command)
    );

    const child=spawn(command,args,{
      cwd,
      env,
      windowsHide:true,
      stdio:['ignore','pipe','pipe']
    });

    let stderr='';

    child.stderr.on('data',chunk=>{
      stderr=(stderr+String(chunk)).slice(-4000);
    });

    const timer=setTimeout(()=>{
      child.kill();
    },15*60*1000);

    const written=output
      ? pipeline(
          child.stdout,
          createWriteStream(output,{
            flags:'wx',
            mode:0o600
          })
        )
      : Promise.resolve();

    if(!output)child.stdout.resume();

    written.catch(()=>child.kill());

    child.once('error',error=>{
      clearTimeout(timer);
      reject(error);
    });

    child.once('close',code=>{

      clearTimeout(timer);

      written.then(()=>{

        if(code===0){
          resolve();
        }else{

          const safeError=stderr.replace(
            /password\s*[:=]\s*\S+/gi,
            'password=[MASQUE]'
          );

          reject(new Error(
            path.basename(command)+
            ' | Code '+code+
            ' | '+safeError
          ));
        }

      },reject);
    });
  });
}

export async function POST(request:Request) {
  let actor: Awaited<ReturnType<typeof requireGdpServerRole>>;
  try { actor=await requireGdpServerRole(['SUPER_ADMIN'],request); }
  catch(e){return Response.json({error:'Acces interdit'},{status:e instanceof GdpAccessError?e.status:500});}
  const log=async(resultat:string)=>{try{await writeGdpAudit({actor:{id:actor.id,profil:actor.profil},action:'SAUVEGARDE',entite:'SYSTEME',resultat});}catch{console.error('Audit sauvegarde indisponible');}};
  if(request.headers.get('x-gdp-backup')!=='1') return Response.json({error:'Requete invalide'},{status:403});
  const prior=attempts.get(actor.id);
  if(prior && prior.until>Date.now() && prior.count>=5) return Response.json({error:'Trop de tentatives. Reessayez dans 15 minutes.'},{status:429});
  const body=await request.json().catch(()=>null);
  const prefix=process.env.GDP_BACKUP_PREFIX;
  const date=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Kinshasa',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date()).replace(/\D/g,'');
  if(!prefix) return Response.json({error:'GDP_BACKUP_PREFIX non configure'},{status:503});
  const userRows:any[]=await query('SELECT mot_de_passe_hash FROM user WHERE id_user=? AND actif=1',[actor.id]);
  const valid=typeof body?.code==='string' && body.code.length<256 && timingSafeEqual(hash(body.code),hash(prefix+date)) && typeof body?.password==='string' && Buffer.byteLength(body.password)<=72 && !!userRows[0]?.mot_de_passe_hash && await bcrypt.compare(body.password,userRows[0].mot_de_passe_hash);
  if(!valid){attempts.set(actor.id,{count:prior&&prior.until>Date.now()?prior.count+1:1,until:prior&&prior.until>Date.now()?prior.until:Date.now()+900000});await log('REFUSE');return Response.json({error:'Confirmation incorrecte'},{status:403});}
  attempts.delete(actor.id);
  if(busy) return Response.json({error:'Sauvegarde deja en cours'},{status:409});
  busy=true;
  let dir='';
  try {
    const db=process.env.MYSQL_DATABASE;
    console.log('[GDP BACKUP] Verification configuration');
    const roots=(process.env.GDP_BACKUP_MEDIA_DIRS||'public/uploads').split(';').map(x=>x.trim()).filter(Boolean);
    if(!db || !roots.length) throw new Error('Configuration incomplete');
    dir=await mkdtemp(path.join(tmpdir(),'gdp-backup-'));
    const stage=path.join(dir,'content'); await mkdir(stage,{mode:0o700});
    await mkdir(path.join(stage,'database')); await mkdir(path.join(stage,'medias'));
    const dump=process.env.GDP_MYSQLDUMP || (process.platform==='win32'?'C:\\xampp\\mysql\\bin\\mysqldump.exe':'mysqldump');
    const env={...process.env,MYSQL_PWD:process.env.MYSQL_PASSWORD||''};
    console.log('[GDP BACKUP] Export MySQL');
    await run(dump,['--host='+ (process.env.MYSQL_HOST||'127.0.0.1'),'--port='+ (process.env.MYSQL_PORT||'3306'),'--user='+ (process.env.MYSQL_USER||'root'),'--default-character-set=utf8mb4','--single-transaction','--quick','--skip-lock-tables','--no-tablespaces','--routines','--events','--triggers','--hex-blob','--databases',db],stage,env,path.join(stage,'database','gdp.sql'));
    console.log('[GDP BACKUP] Export SQL termine');
    const mapping=[];
    for(let i=0;i<roots.length;i++){
      console.log('[GDP BACKUP] Copie dossier media',i+1);
      const source=await realpath(path.resolve(roots[i]));
      if(!(await stat(source)).isDirectory()) throw new Error('Dossier media invalide');
      const target='media-'+(i+1);
      await cp(source,path.join(stage,'medias',target),{recursive:true,dereference:false,filter:async src=>!(await (await import('node:fs/promises')).lstat(src)).isSymbolicLink()});
      mapping.push({archive:'medias/'+target,source:roots[i]});
    }
    await writeFile(path.join(stage,'manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),actorId:actor.id,database:db,media:mapping,warning:'SQL snapshot and media copy are not atomic; restore in a test environment first.'},null,2));
    const zip=path.join(dir,'backup.zip');
    if(process.platform==='win32') {

      console.log('[GDP BACKUP] Compression ZIP Windows');

      const zipScript = [
        "$ErrorActionPreference='Stop'",
        "Add-Type -AssemblyName System.IO.Compression.FileSystem",
        "[System.IO.Compression.ZipFile]::CreateFromDirectory(" +
          "$env:GDP_ZIP_SOURCE," +
          "$env:GDP_ZIP_TARGET," +
          "[System.IO.Compression.CompressionLevel]::Optimal," +
          "$false)"
      ].join('; ');

      await run(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          zipScript
        ],
        stage,
        {
          ...process.env,
          GDP_ZIP_SOURCE:stage,
          GDP_ZIP_TARGET:zip
        }
      );

    }
    else await run('zip',['-q','-r',zip,'.'],stage,process.env);
    const size=(await stat(zip)).size;
    console.log('[GDP BACKUP] Archive generee :',size,'octets');
    if(!size) throw new Error('Archive vide');
    await log('SUCCESS');
    const stream=createReadStream(zip);
    const cleanup=()=>{void rm(dir,{recursive:true,force:true}).catch(()=>{}).finally(()=>{busy=false;});};
    stream.once('close',cleanup);
    request.signal.addEventListener('abort',()=>stream.destroy(),{once:true});
    return new Response(Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="GDP-BACKUP-'+date+'-'+Date.now()+'.zip"','Content-Length':String(size),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  } catch(error) {
    console.error(
      '[GDP BACKUP ERROR]',
      error instanceof Error
        ? error.message
        : 'Erreur inconnue'
    );
    if(dir) await rm(dir,{recursive:true,force:true}).catch(()=>{});busy=false;await log('ECHEC');return Response.json({error:'Sauvegarde impossible. Verifier mysqldump, zip, droits MySQL et dossiers medias.'},{status:500}); }
}
