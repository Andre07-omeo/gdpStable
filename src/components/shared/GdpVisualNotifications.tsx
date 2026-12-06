'use client';

import {useEffect,useState,useRef} from 'react';

import {
  BellRing,
  X,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  CalendarCheck,
  Database,
  ArrowRight
} from 'lucide-react';

import {usePathname,useRouter} from 'next/navigation';
import {createPortal} from 'react-dom';

import {
  enableGdpNativeNotifications,
  displayGdpNotification
} from '@/lib/notifications/gdpVisualNotification';

import {
  testNotificationSound
} from '@/lib/notifications/notificationSound';

type Item = {
  id:string;
  type:string;
  title:string;
  message:string;
  lien:string|null;
};

function appearance(type:string) {

  const value=type.toLowerCase();

  if (/refus|rejet|error|incident|echec/.test(value)) {
    return {
      color:'#dc2626',
      background:'#fef2f2',
      Icon:ShieldAlert
    };
  }

  if (/problem|alert|ending|warning/.test(value)) {
    return {
      color:'#d97706',
      background:'#fffbeb',
      Icon:AlertTriangle
    };
  }

  if (/backup|sauvegarde/.test(value)) {
    return {
      color:'#7c3aed',
      background:'#f5f3ff',
      Icon:Database
    };
  }

  if (/valid|success|affich|photo/.test(value)) {
    return {
      color:'#059669',
      background:'#ecfdf5',
      Icon:CheckCircle2
    };
  }

  if (/reservation|campaign/.test(value)) {
    return {
      color:'#2563eb',
      background:'#eff6ff',
      Icon:CalendarCheck
    };
  }

  return {
    color:'#2563eb',
    background:'#eff6ff',
    Icon:BellRing
  };
}

export default function GdpVisualNotifications(){

  const pathname=usePathname();
  const router=useRouter();

  const [mounted,setMounted]=useState(false);
  const [items,setItems]=useState<Item[]>([]);
  const [permission,setPermission]=useState('');
  const [dismissed,setDismissed]=useState(false);

  const timers=useRef(
    new Map<string,ReturnType<typeof setTimeout>>()
  );

  const active=pathname.startsWith('/dashboard');

  useEffect(()=>{
    setMounted(true);

    setPermission(
      'Notification' in window
        ? Notification.permission
        : 'unsupported'
    );
  },[]);

  useEffect(()=>{

    if(!active){
      setItems([]);
      return;
    }

    function receive(event:Event){

      const item=(event as CustomEvent<Item>).detail;

      if(!item?.id)return;

      setItems(previous=>[
        item,
        ...previous.filter(v=>v.id!==item.id)
      ].slice(0,4));

      const previous=timers.current.get(item.id);

      if(previous)clearTimeout(previous);

      const timer=setTimeout(()=>{

        setItems(previous=>
          previous.filter(v=>v.id!==item.id)
        );

        timers.current.delete(item.id);

      },12000);

      timers.current.set(item.id,timer);
    }

    window.addEventListener(
      'gdp:visual-notification',
      receive
    );

    return ()=>{
      window.removeEventListener(
        'gdp:visual-notification',
        receive
      );

      timers.current.forEach(timer=>clearTimeout(timer));
      timers.current.clear();
    };

  },[active]);

  function close(id:string){
    const timer=timers.current.get(id);

    if(timer)clearTimeout(timer);

    timers.current.delete(id);

    setItems(previous=>
      previous.filter(item=>item.id!==id)
    );
  }

  async function activate(){

    try {

      await enableGdpNativeNotifications();

      setPermission(
        'Notification' in window
          ? Notification.permission
          : 'unsupported'
      );

    } catch {
      setPermission('denied');
    }
  }

  // Outils de test locaux.
  useEffect(()=>{

    if(!active)return;

    const w=window as any;

    w.gdpEnableVisualNotifications=activate;

    w.gdpTestVisualNotification=async()=>{

      await testNotificationSound();

      await displayGdpNotification({
        id:'test-'+Date.now(),
        type:'reservation_created',
        title:'Test de notification GDP',
        message:'Le son et la notification visuelle fonctionnent.',
        lien:null
      });
    };

    return ()=>{
      delete w.gdpEnableVisualNotifications;
      delete w.gdpTestVisualNotification;
    };

  },[active]);

  if(!mounted||!active)return null;

  return createPortal(

    <div
      className="fixed top-20 right-3 left-3 sm:left-auto sm:right-5 sm:w-[400px] z-[99999] pointer-events-none space-y-3"
      aria-live="polite"
    >

      {permission==='default'&&!dismissed&&(

        <div className="pointer-events-auto rounded-2xl bg-white border border-blue-100 shadow-2xl p-4">

          <div className="flex gap-3">

            <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <BellRing size={22}/>
            </div>

            <div className="flex-1">

              <h3 className="text-sm font-bold text-slate-900">
                Notifications GDP
              </h3>

              <p className="text-xs text-slate-500 mt-1">
                Recevez les alertes directement sur votre appareil.
              </p>

            </div>

            <button
              type="button"
              aria-label="Fermer"
              onClick={()=>setDismissed(true)}
              className="text-slate-400"
            >
              <X size={18}/>
            </button>

          </div>

          <button
            type="button"
            onClick={activate}
            className="mt-3 w-full bg-blue-600 hover:bg-blue-700 rounded-xl text-white font-semibold text-sm py-2.5"
          >
            Activer les notifications natives
          </button>

        </div>
      )}

      {items.map(item=>{

        const {color,background,Icon}=
          appearance(item.type);

        return (

          <article
            key={item.id}
            role="status"
            className="pointer-events-auto relative overflow-hidden bg-white rounded-2xl border border-slate-200 shadow-2xl"
            style={{
              animation:'gdpToastIn .25s ease-out'
            }}
          >

            <div
              className="absolute left-0 top-0 bottom-0 w-1"
              style={{background:color}}
            />

            <div className="p-4 pl-5 flex gap-3">

              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{color,background}}
              >
                <Icon size={23}/>
              </div>

              <div className="flex-1 min-w-0">

                <div className="text-[10px] tracking-widest text-slate-400 font-semibold">
                  GDP - NOTIFICATION
                </div>

                <h3
                  className="font-bold text-sm mt-1 break-words"
                  style={{color}}
                >
                  {item.title}
                </h3>

                <p className="text-sm text-slate-600 mt-1 break-words whitespace-pre-line">
                  {item.message}
                </p>

                <div className="text-xs text-slate-400 mt-2">
                  A l'instant
                </div>

                {item.lien&&(

                  <button
                    type="button"
                    onClick={()=>{
                      close(item.id);
                      router.push(item.lien!);
                    }}
                    className="mt-3 flex gap-2 items-center font-semibold text-xs"
                    style={{color}}
                  >
                    Voir les details
                    <ArrowRight size={14}/>
                  </button>

                )}

              </div>

              <button
                type="button"
                aria-label="Fermer la notification"
                onClick={()=>close(item.id)}
                className="self-start text-slate-400 hover:text-slate-700"
              >
                <X size={18}/>
              </button>

            </div>

            <div
              className="h-1 origin-left"
              style={{
                background:color,
                animation:'gdpToastProgress 12s linear forwards'
              }}
            />

          </article>
        );
      })}

      <style>{`
        @keyframes gdpToastIn {
          from {
            opacity:0;
            transform:translateY(-12px);
          }
          to {
            opacity:1;
            transform:translateY(0);
          }
        }

        @keyframes gdpToastProgress {
          from {transform:scaleX(1);}
          to {transform:scaleX(0);}
        }

        @media(prefers-reduced-motion:reduce){
          [role="status"]{
            animation:none!important;
          }
        }
      `}</style>

    </div>,
    document.body
  );
}