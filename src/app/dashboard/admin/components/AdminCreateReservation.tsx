'use client';
import React, { useEffect, useState, useRef } from 'react';
async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const data = await response.json();
  if (!response.ok || data.success === false) throw new Error(data.error || 'Erreur API ' + response.status);
  return data;
}
export function AdminCreateReservation({onClose,onSuccess}: {onClose:()=>void;onSuccess:()=>Promise<void>}) {
  const [name,setName] = useState(''), [client,setClient] = useState<number|null>(null), [clients,setClients] = useState<any[]>([]);
  const [agentText,setAgentText] = useState(''), [agent,setAgent] = useState<number|null>(null), [agents,setAgents] = useState<any[]>([]);
  const [panels,setPanels] = useState<any[]>([]), [panelText,setPanelText] = useState(''), [face,setFace] = useState('');
  const [start,setStart] = useState(''), [end,setEnd] = useState(''), [price,setPrice] = useState('');
  const [error,setError] = useState(''), [searchError,setSearchError] = useState(''), [ready,setReady] = useState(false), [busy,setBusy] = useState(false), [searching,setSearching] = useState(false);
  const lock = useRef(false);
  const [open,setOpen] = useState<'client'|'agent'|'panel'|null>(null);
  const [panelId,setPanelId] = useState<number|null>(null);
  const [cache,setCache] = useState<any[]>([]);
  const [agentReady,setAgentReady] = useState(false), [panelReady,setPanelReady] = useState(false);
  const normalize=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const matches=(v:unknown,q:string)=>normalize(q).split(/\s+/).every(word=>normalize(v).includes(word));
  const dropdown='absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl';
  const option='block w-full text-left px-3 py-2 text-sm hover:bg-blue-50 focus:bg-blue-50 border-b last:border-0';
  useEffect(()=>{let live=true;
    api('/api/admin/users').then(a=>{if(live){setAgents(a.filter((u:any)=>u.profil_code==='COMMERCIAL'&&Number(u.actif)===1));setAgentReady(true);}}).catch(e=>{if(live)setError(e.message);});
    api('/api/panneaux').then(p=>{if(live){setPanels(p);setPanelReady(true);}}).catch(e=>{if(live)setError(e.message);});
    api('/api/commercials/clients').then(d=>{if(live)setCache(prev=>Array.from(new Map([...prev,...(d.data||[])].map(c=>[c.id_client,c])).values()).slice(-1000));}).catch(()=>{});
    return()=>{live=false;};},[]);
  useEffect(()=>{setReady(agentReady&&panelReady);},[agentReady,panelReady]);
  useEffect(()=>{if(client!==null||open!=='client'){setSearching(false);return;}
    const controller=new AbortController();setSearching(true);setSearchError('');
    api('/api/commercials/clients?search='+encodeURIComponent(name.trim()),{signal:controller.signal}).then(d=>{if(!controller.signal.aborted){const rows=d.data||[];setClients(rows);setCache(prev=>Array.from(new Map([...prev,...rows].map(c=>[c.id_client,c])).values()).slice(-1000));}}).catch(e=>{if(!controller.signal.aborted)setSearchError(e.message);}).finally(()=>{if(!controller.signal.aborted)setSearching(false);});
    return()=>controller.abort();},[name,client,open]);
  const visibleClients=(searching?cache:clients).filter(c=>matches(c.raison_sociale,name)).slice(0,30);
  // GDP_FACES_DISPONIBLES_V3

  const [availableIds, setAvailableIds] =
    useState<number[]>([]);

  const [availabilityKey, setAvailabilityKey] =
    useState('');

  const [availabilityError, setAvailabilityError] =
    useState('');

  const [refreshAvailability, setRefreshAvailability] =
    useState(0);

  const validPeriod = Boolean(start && end && start < end);

  const periodKey = start + '|' + end + '|' + refreshAvailability;

  const availabilityReady =
    validPeriod && availabilityKey === periodKey;

  const availableSet = new Set(availableIds);

  useEffect(() => {

    setFace('');
    setPanelId(null);
    setPanelText('');
    setAvailableIds([]);
    setAvailabilityKey('');
    setAvailabilityError('');

    if (!validPeriod) return;

    const controller = new AbortController();

    api(
      '/api/admin/reservations?mode=faces-disponibles' +
      '&debut=' + encodeURIComponent(start) +
      '&fin=' + encodeURIComponent(end),
      { signal: controller.signal }
    )
    .then(data => {

      if (controller.signal.aborted) return;

      if (!Array.isArray(data.faces)) {
        throw new Error('Reponse de disponibilite invalide');
      }

      setAvailableIds(
        data.faces.map((f: any) => Number(f.id_face))
      );

      setAvailabilityKey(periodKey);

    })
    .catch(error => {

      if (!controller.signal.aborted) {

        setAvailabilityError(
          error instanceof Error
            ? error.message
            : 'Erreur de verification des disponibilites'
        );
      }
    });

    return () => controller.abort();

  }, [start, end, refreshAvailability]);

  const availablePanels = availabilityReady
    ? panels
        .map(p => ({
          ...p,
          faces: (p.faces || []).filter(
            (f: any) =>
              Number(f.est_active) === 1 &&
              availableSet.has(Number(f.id_face))
          )
        }))
        .filter(p => p.faces.length > 0)
    : [];

  const selectedPanel = availablePanels.find(
    p => Number(p.id_panneau) === panelId
  );

  const createClient = async () => { if(lock.current || searching || searchError || !name.trim())return; if(!window.confirm('Créer ce client : '+name.trim()+' ?'))return;lock.current=true;setBusy(true);try{const d=await api('/api/commercials/clients',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raison_sociale:name.trim()})});setClient(Number(d.id_client));setName(d.client?.raison_sociale||name.trim());setOpen(null);}catch(e){setError(e instanceof Error?e.message:'Erreur client');}finally{lock.current=false;setBusy(false);} };
  const submit = async (e:React.FormEvent) => {e.preventDefault();if(lock.current||!client||!agent||!face||!availabilityReady||!availableSet.has(Number(face)))return;if(!window.confirm('Activer cette réservation pour cet agent ? Aucun paiement ne sera enregistré.'))return;lock.current=true;setBusy(true);setError('');try{await api('/api/commercials/reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id_client:client,id_commercial:agent,id_face:Number(face),date_debut:start,date_fin:end,prix_vente_net:Number(price||0),activation_administrative:true})});await onSuccess();}catch(e){setError(e instanceof Error?e.message:'Erreur réservation');}finally{lock.current=false;setBusy(false);} };
  const cls='w-full border rounded-md p-2 text-sm bg-white';
  const agentName=(u:any)=>[u.prenom,u.nom].filter(Boolean).join(' ');
  return <div className="fixed inset-0 z-[100] bg-black/50 flex justify-center items-center p-2"><form onSubmit={submit} className="bg-white rounded-xl w-full max-w-xl max-h-[95dvh] overflow-y-auto p-4 space-y-3 text-gray-900"><div className="flex justify-between items-center"><h2 className="font-bold">Nouvelle réservation</h2><button type="button" disabled={busy} onClick={onClose}>Fermer</button></div>
  {error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}
  <div className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(v=>v==='client'?null:v);}}>
    <label className="block text-sm">Client<input autoComplete="off" placeholder="Saisir le nom du client" className={cls} value={name} disabled={busy} onFocus={()=>{if(client===null)setOpen('client');}} onChange={e=>{setName(e.target.value);setClient(null);setSearching(true);setSearchError('');setOpen('client');}} /></label>
    {client!==null&&<p className="text-green-700 text-xs">Client sélectionné</p>}
    {open==='client'&&client===null&&<div className={dropdown}>{visibleClients.map(c=><button type="button" className={option} key={c.id_client} onClick={()=>{setClient(Number(c.id_client));setName(c.raison_sociale);setOpen(null);}}>{c.raison_sociale}</button>)}{searching&&<p className="p-2 text-xs text-gray-500">Recherche...</p>}{searchError&&<p className="p-2 text-red-600">{searchError}</p>}{!searching&&!searchError&&!visibleClients.length&&<p className="p-2 text-xs">Aucun client trouvé</p>}{!searching&&!searchError&&name.trim()&&!clients.some(c=>normalize(c.raison_sociale)===normalize(name))&&<button type="button" disabled={busy} className={option+' text-blue-700'} onClick={createClient}>+ Créer {name}</button>}</div>}
  </div>
  <div className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(v=>v==='agent'?null:v);}}>
    <label className="block text-sm">Agent commercial<input autoComplete="off" placeholder="Nom ou prénom" className={cls} value={agentText} disabled={busy} onFocus={()=>{if(agent===null)setOpen('agent');}} onChange={e=>{setAgentText(e.target.value);setAgent(null);setOpen('agent');}} /></label>
    {open==='agent'&&agent===null&&<div className={dropdown}>{agents.filter(u=>matches(agentName(u),agentText)).slice(0,50).map(u=><button type="button" key={u.id_user} className={option} onClick={()=>{setAgent(Number(u.id_user));setAgentText(agentName(u));setOpen(null);}}>{agentName(u)}</button>)}{!agentReady?<p className="p-2 text-xs">Chargement...</p>:!agents.some(u=>matches(agentName(u),agentText))&&<p className="p-2 text-xs">Aucun agent trouvé</p>}</div>}
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><label className="text-sm">Début<input required type="date" className={cls} disabled={busy} value={start} onChange={e=>{setFace('');setPanelId(null);setStart(e.target.value);}}/></label><label className="text-sm">Fin<input required type="date" className={cls} disabled={busy} min={start||undefined} value={end} onChange={e=>{setFace('');setPanelId(null);setEnd(e.target.value);}}/></label></div>
  <div className="rounded-lg border p-3 text-sm space-y-2">

    {!validPeriod ? (
      <p className="text-gray-500">
        Choisissez les dates de campagne avant le panneau.
      </p>
    ) : availabilityError ? (
      <p className="text-red-600">
        {availabilityError}
      </p>
    ) : !availabilityReady ? (
      <p className="text-blue-600 animate-pulse">
        Verification des faces disponibles...
      </p>
    ) : availableIds.length === 0 ? (
      <p className="text-red-600 font-medium">
        Aucune face disponible pour cette periode.
      </p>
    ) : (
      <p className="text-green-700 font-semibold">
        {availableIds.length} face(s) disponible(s)
        {' - '}
        {availablePanels.length} panneau(x)
      </p>
    )}

    {validPeriod && (
      <button
        type="button"
        disabled={busy}
        className="text-blue-600 underline text-xs"
        onClick={() => setRefreshAvailability(v => v + 1)}
      >
        Actualiser les disponibilites
      </button>
    )}

  </div>
  <div className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(v=>v==='panel'?null:v);}}>
    <label className="block text-sm">Rechercher un panneau<input autoComplete="off" placeholder="Nom, adresse ou tronçon" className={cls} value={panelText} disabled={busy||!availabilityReady} onFocus={()=>{if(panelId===null)setOpen('panel');}} onChange={e=>{setPanelText(e.target.value);setPanelId(null);setFace('');setOpen('panel');}} /></label>
    {open==='panel'&&panelId===null&&<div className={dropdown}>{availablePanels.filter(p=>matches([p.nom,p.adresse,p.troncon_nom,p.dimension].join(' '),panelText)).slice(0,50).map(p=><button type="button" key={p.id_panneau} className={option} onClick={()=>{setPanelId(Number(p.id_panneau));setPanelText(p.nom);setFace('');setOpen(null);}}>{p.nom} {p.dimension||''}<span className="block text-xs text-gray-500">{p.troncon_nom||p.adresse}</span></button>)}{!panelReady?<p className="p-2 text-xs">Chargement...</p>:!availablePanels.some(p=>matches([p.nom,p.adresse,p.troncon_nom,p.dimension].join(' '),panelText))&&<p className="p-2 text-xs">Aucun panneau trouvé</p>}</div>}
  </div>
  <label className="block text-sm">Face<select required disabled={!selectedPanel||busy||!availabilityReady} className={cls} value={face} onChange={e=>setFace(e.target.value)}><option value="">{selectedPanel?'Choisir une face':'Sélectionner un panneau'}</option>{(selectedPanel?.faces||[]).filter((f:any)=>Number(f.est_active)===1).map((f:any)=><option key={f.id_face} value={f.id_face}>{f.orientation||f.id_face}</option>)}</select></label>
  <label className="block text-sm">Prix net (facultatif)<input type="number" min="0" step="0.01" className={cls} value={price} onChange={e=>setPrice(e.target.value)}/></label>
  <button type="submit" disabled={!ready||!availabilityReady||!availableSet.has(Number(face))||busy||!client||!agent||!face||!start||!end||start>=end} className="w-full bg-blue-600 text-white rounded p-3 disabled:opacity-50">{busy?'Traitement...':'Créer et activer'}</button></form></div>;
}
