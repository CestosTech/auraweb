import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  BrickWall,
  BriefcaseBusiness,
  Bug,
  Camera,
  Car,
  Droplets,
  Flame,
  GraduationCap,
  Hammer,
  Home,
  Laptop,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Paintbrush,
  Plug,
  Plus,
  Scissors,
  Search,
  Share2,
  Shirt,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Trees,
  Truck,
  UtensilsCrossed,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { command } from '../utils/commandApi';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from './context';
import { useRemote, friendly } from './hooks';
import { Row, imageOf, money } from './model';
import { auraShareUrl } from './share';
import { useSeo } from './seo';
import { Button, Dialog, Field, GridSkeleton, Notice, Photo, Select } from './ui';
import { MediaEditor } from './EditorFields';
import { RouteDirectionsDialog } from './Location';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { auth } from '../firebase/config';
import type { LocationCoords } from '../types';
import { Gallery } from './Gallery';
import { GrowEmpty } from './GrowEmpty';
import { itemPopularity, pageTracker, usePopularity } from './item-popularity';

const categories = ['Carpenter','Electrician','Plumber','Mechanic','Welder','Mason & Builder','Painter','Roofer','AC & Refrigeration','Appliance Repair','Cleaner','Barber & Hair Stylist','Tailor','Caterer','Photographer & Videographer','Tutor','Phone & Computer Repair','Generator Repair','Gardener & Landscaper','Mover & Haulage','Pest Control','Auto Body Repair'];
const categoryIcons: Record<string, React.ComponentType<{ size?: number }>> = {
  Carpenter: Hammer,
  Electrician: Zap,
  Plumber: Droplets,
  Mechanic: Wrench,
  Welder: Flame,
  'Mason & Builder': BrickWall,
  Painter: Paintbrush,
  Roofer: Home,
  'AC & Refrigeration': Snowflake,
  'Appliance Repair': Plug,
  Cleaner: Sparkles,
  'Barber & Hair Stylist': Scissors,
  Tailor: Shirt,
  Caterer: UtensilsCrossed,
  'Photographer & Videographer': Camera,
  Tutor: GraduationCap,
  'Phone & Computer Repair': Laptop,
  'Generator Repair': BatteryCharging,
  'Gardener & Landscaper': Trees,
  'Mover & Haulage': Truck,
  'Pest Control': Bug,
  'Auto Body Repair': Car,
};
const CategoryIcon = ({ category, size = 15 }: { category: string; size?: number }) => {
  const Icon = categoryIcons[category] || Hammer;
  return <Icon size={size} />;
};
const places: Record<string,string[]> = { Bomi:['Tubmanburg','Klay','Dowein','Suehn Mecca','Senjeh'], Bong:['Gbarnga','Totota','Salala','Suakoko','Palala','Kokoyah'], Gbarpolu:['Bopolu','Gbarma','Belleh','Bokomu','Kongba'], 'Grand Bassa':['Buchanan','Compound Number 3','Edina','St. John River','Neekreen'], 'Grand Cape Mount':['Robertsport','Sinje','Tewor','Garwula','Bomi Hills'], 'Grand Gedeh':['Zwedru','Tchien','Konobo','B’hai'], 'Grand Kru':['Barclayville','Sasstown','Buah','Wlogba'], Lofa:['Voinjama','Zorzor','Foya','Kolahun','Salayea','Vahun'], Margibi:['Kakata','Harbel','Marshall','Mambah-Kaba','Cotton Tree'], Maryland:['Harper','Pleebo','Fish Town','Barrobo','Karloken'], Montserrado:['Monrovia','Sinkor','Paynesville','Congo Town','Gardnersville','New Georgia','Barnersville','Brewerville'], Nimba:['Ganta','Sanniquellie','Yekepa','Bensonville','Tappita','Saclepea','Gbehlay-Geh'], 'River Cess':['Cestos City','River Cess','Timbo','Zartlahn'], 'River Gee':['Fish Town','Gbeapo','Karforh','Chedepo'], Sinoe:['Greenville','Dugbe River','Juarzon','Kpayan','Plahn Nyarn'] };
const counties = Object.keys(places);
const locationKey = (value:unknown) => String(value||'').toLowerCase().replace(/\s+county$/,'').replace(/[^a-z]/g,'');
const matchCounty = (value:unknown) => counties.find(c=>locationKey(c)===locationKey(value)) || '';
const matchLocality = (county:string,value:unknown) => (places[county]||[]).find(x=>locationKey(x)===locationKey(value)) || '';
const servicePrice = (item:Row) => Number(item.rateUsd)>0 ? `${money(Number(item.rateUsd))}${item.pricingType==='hourly'?'/hr':' / job'}` : 'Price on request';
export function ServicesMarket() {
  const { user } = useAuth();
  const { requireLogin, openChat, toast } = usePlatform();
  const feed = useRemote<{items:Row[];nextCursor?:string|null}>('/v1/services', undefined, 0, false);
  const myServices = useRemote<{items:Row[]}>(user ? '/v1/my-services' : null);
  const [visibleCount, setVisibleCount] = useState(24), [extra, setExtra] = useState<Row[]>([]), [next, setNext] = useState<string | null>(null), [paging, setPaging] = useState(false), [pageError, setPageError] = useState<string | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const pagingRef = useRef(false);
  const popularity = usePopularity('service_offerings'), pages = useRef(pageTracker());
  useEffect(() => { setExtra([]); setNext(feed.data?.nextCursor ?? null); setPageError(null); }, [feed.data]);
  const [query,setQuery] = useState(''), [category,setCategory] = useState(''), [county,setCounty] = useState(''), [locality,setLocality] = useState(''), [filters,setFilters] = useState(false), [profile,setProfile] = useState(false), [compose,setCompose] = useState(false), [editingService,setEditingService] = useState<Row|null>(null), [selected,setSelected] = useState<Row|null>(null), [stars,setStars] = useState<Record<string,number>>({});
  useEffect(() => {
    let alive = true;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const result = await command('/v1/maps/reverse', { lat: position.coords.latitude, lng: position.coords.longitude }, undefined, false);
        if (!alive) return;
        const foundCounty = matchCounty(result.county);
        const foundLocality = matchLocality(foundCounty, result.locality || result.area);
        if (foundCounty) {
          setCounty(old => old || foundCounty);
          setLocality(old => old || foundLocality || '');
        }
      } catch { /* Location filtering is optional; manual filters remain available. */ }
    }, () => {}, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('item');
    if (!id) return;
    const found = (feed.data?.items || []).find((i) => i.id === id);
    if (found) {
      setSelected(found.demo || found.qaOnly ? { ...found, demo: true } : found);
      return;
    }
    if (feed.loading) return;
    let alive = true;
    void command(`/v1/services/${encodeURIComponent(id)}`, undefined, undefined, false)
      .then((r) => {
        if (alive && r?.item) setSelected(r.item.demo || r.item.qaOnly ? { ...r.item, demo: true } : r.item);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [feed.data, feed.loading, location.search]);
  const sourceItems = [...(feed.data?.items || []), ...extra].map(item =>
    item.demo || item.qaOnly ? { ...item, demo: true } : item,
  );
  const matching = sourceItems.filter(r => (!query || `${r.title} ${r.description} ${r.category} ${r.provider?.name} ${r.locality}`.toLowerCase().includes(query.toLowerCase())) && (!category || r.category===category) && (!county || r.county===county) && (!locality || r.locality===locality));
  // Without a search every service gets a fair turn; popular ones come up more often.
  const pageOf = pages.current(sourceItems.map(r => String(r.id)));
  const rows = query ? matching : popularity.order(matching, r => String(r.id), { kind: 'service_offerings', page: r => pageOf(String(r.id)) });
  useEffect(() => { if (selected?.id && !selected.demo) itemPopularity.opened('service_offerings', String(selected.id)); }, [selected?.id]);
  useEffect(() => setVisibleCount(24), [query, category, county, locality]);
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || pageError || paging) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      if (visibleCount < rows.length) {
        setVisibleCount((count) => Math.min(count + 24, rows.length));
      } else if (next && !pagingRef.current) {
        pagingRef.current = true; setPaging(true);
        void command(`/v1/services?after=${encodeURIComponent(next)}`, undefined, undefined, false)
          .then((page) => { setExtra((old) => [...old, ...(page.items || [])]); setNext(page.nextCursor ?? null); })
          .catch((e) => setPageError(friendly(e)))
          .finally(() => { pagingRef.current = false; setPaging(false); });
      }
    }, { rootMargin: '500px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [visibleCount, rows.length, next, paging, pageError]);
  const create = async () => {
    if (!(await requireLogin())) return;
    try {
      const result = await command('/v1/work-profile/me', undefined, undefined, false);
      if (result?.profile) setCompose(true);
      else setProfile(true);
    } catch { setProfile(true); }
  };
  const ownedServices = user ? myServices.data?.items || [] : [];
  // Nothing listed at all: the page is just the invitation card, without search, filters or chips.
  const nothingYet = !feed.loading && !feed.error && !(feed.data?.items||[]).length && !extra.length && !next;
  return <section className="a-page a-services-page">
    <div className="a-services-hero"><div className="a-row between"><span className="a-services-kicker"><Hammer size={15}/> AURA SERVICES</span>{!nothingYet&&<button className="a-create-plus" aria-label="Create a service" title="Create a service" onClick={()=>void create()}><Plus size={21} strokeWidth={2.7}/></button>}</div><h1>Good work, close by.</h1><p>Find trusted local people for the jobs that matter.</p>{!nothingYet&&county&&<button className="a-services-nearby" onClick={()=>setFilters(true)}><MapPin size={15}/>{locality ? `${locality}, ${county}` : county} · Change area</button>}{!nothingYet&&<><Button className="a-services-cta" onClick={()=>void create()}><Plus size={17}/> Offer a service</Button><div className="a-services-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search services or skills"/>{query&&<button type="button" className="a-search-clear" aria-label="Clear search" onClick={()=>setQuery('')}><X size={14}/></button>}<button aria-label="Filters" onClick={()=>setFilters(true)}><SlidersHorizontal/></button></div><div className="a-services-chips">{categories.slice(0,10).map(c=><button key={c} className={category===c?'active':''} onClick={()=>setCategory(category===c?'':c)}><CategoryIcon category={c}/>{c}</button>)}</div></>}</div>
    {ownedServices.length > 0 && <section className="a-my-services-strip" aria-label="Your services"><div className="a-services-heading a-my-services-head"><div><h2>Your services</h2><p>Tap a listing to edit</p></div></div><div className="a-my-services-row">{ownedServices.map(item=><button type="button" className="a-my-service-card" key={item.id} onClick={()=>setEditingService(item)}><div className="a-my-service-cover"><Photo src={item.image||item.images?.[0]||''} alt={item.title}/><span><CategoryIcon category={item.category} size={13}/>{item.category}</span>{item.published===false&&<b>Draft</b>}</div><div className="a-my-service-body"><h3>{item.title}</h3><div className="a-my-service-meta"><strong>{servicePrice(item)}</strong><span><Pencil size={13}/> Edit</span></div></div></button>)}</div></section>}
    {rows.length > 0 && <div className="a-services-heading"><div><h2>{rows.length} local services</h2><p>Skilled people and businesses around Liberia</p></div></div>}
    {feed.loading && <GridSkeleton count={6} />}{feed.error && <Notice error={feed.error} retry={feed.reload}/>}
    {!feed.loading && !feed.error && rows.length===0 && ((feed.data?.items||[]).length || next ? <div className="a-services-empty"><BriefcaseBusiness/><h3>No services match those filters.</h3><p>Try a different skill or county.</p><Button secondary onClick={()=>{setQuery('');setCategory('');setCounty('');setLocality('')}}>Reset filters</Button></div> : <GrowEmpty kind="service" onCreate={()=>void create()}/>)}
    <div className="a-services-grid">{rows.slice(0, visibleCount).map(item=><article className="a-service-card" key={item.id} role="button" tabIndex={0} onClick={()=>setSelected(item)} onKeyDown={(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(item);}}}><div className="a-service-cover"><Photo src={item.image||item.images?.[0]||''} alt={item.title}/><span><CategoryIcon category={item.category}/>{item.category}</span>{item.demo&&<b className="a-service-demo-badge">DEMO</b>}</div><div className="a-service-content"><h3>{item.title}</h3><p className="a-service-desc">{item.description}</p><div className="a-service-provider"><Photo src={item.provider?.photoUrl||''} alt=""/><strong>{item.provider?.name||'Local provider'}</strong><span>{Number(item.reviewsCount)>0?<><Star size={15} fill="#edae25"/> {(Number(item.rating)||0).toFixed(1)} ({item.reviewsCount})</>:'New · No reviews'}</span></div><div className="a-service-bottom"><span><MapPin size={15}/>{item.locality}, {item.county}</span><strong>{servicePrice(item)}</strong></div></div></article>)}</div>
    {(visibleCount < rows.length || next) && <div ref={loadMoreRef} className="a-load-more" aria-live="polite">{pageError ? <Button secondary onClick={()=>{if(!next||pagingRef.current)return;pagingRef.current=true;setPaging(true);setPageError(null);void command(`/v1/services?after=${encodeURIComponent(next)}`,undefined,undefined,false).then(page=>{setExtra(old=>[...old,...(page.items||[])]);setNext(page.nextCursor??null)}).catch(e=>setPageError(friendly(e))).finally(()=>{pagingRef.current=false;setPaging(false)})}}>Retry loading services</Button> : paging ? 'Loading services…' : visibleCount < rows.length ? 'Loading more services…' : next ? 'Scroll to load more' : null}</div>}
    {filters&&<Dialog title="Find the right help" onClose={()=>setFilters(false)}><div className="a-service-filter"><Select label="Service category" value={category} options={[{value:'',label:'All categories'},...categories.map(c=>({value:c,label:c}))]} onChange={setCategory}/><Select label="County" value={county} options={[{value:'',label:'All counties'},...counties.map(c=>({value:c,label:c}))]} onChange={v=>{setCounty(v);setLocality('')}}/>{county&&<Select label="Town or area" value={locality} options={[{value:'',label:'All places'},...(places[county]||[]).map(p=>({value:p,label:p}))]} onChange={setLocality}/>}<div className="a-row between"><Button secondary onClick={()=>{setCategory('');setCounty('');setLocality('')}}>Reset</Button><Button onClick={()=>setFilters(false)}>Show services</Button></div></div></Dialog>}
    {profile&&<WorkProfileEditor onClose={()=>setProfile(false)} onSaved={()=>{setProfile(false);setCompose(true)}}/>}
    {compose&&<ServiceEditor onClose={()=>setCompose(false)} onSaved={()=>{setCompose(false);feed.reload();myServices.reload()}}/>}
    {editingService&&<ServiceEditor item={editingService} onClose={()=>setEditingService(null)} onSaved={()=>{setEditingService(null);feed.reload();myServices.reload()}}/>}
    {selected&&<ServiceDetail item={selected} onClose={()=>{setSelected(null);if(new URLSearchParams(location.search).has('item')){const u=new URL(location.href);u.searchParams.delete('item');history.replaceState(null,'',u.pathname+u.search+u.hash);}}} onRate={async n=>{if(selected.demo){toast('Demo profiles cannot be rated.');return;}if(!(await requireLogin()))return;try{await command(`/v1/services/${selected.id}/rating`,{stars:n});setStars({...stars,[selected.id]:n});feed.reload();toast('Thanks for rating this provider.')}catch(e){toast(friendly(e))}}} onContact={()=>selected.demo?toast('Demo profiles cannot be contacted.'):void openChat('service',selected.id)}/>}
  </section>;
}
function WorkProfileEditor({onClose,onSaved}:{onClose:()=>void;onSaved:()=>void}) {
  const remote=useRemote('/v1/work-profile/me');
  const [name,setName]=useState(''),[description,setDescription]=useState(''),[selected,setSelected]=useState<string[]>([]),[hasBusiness,setHasBusiness]=useState(false),[businessName,setBusinessName]=useState(''),[county,setCounty]=useState(''),[locality,setLocality]=useState(''),[address,setAddress]=useState(''),[coords,setCoords]=useState<(LocationCoords & {area?:string;address?:string})|null>(null),[photo,setPhoto]=useState<Row>({images:[]}),[phone,setPhone]=useState(''),[whatsapp,setWhatsapp]=useState(''),[addressPicker,setAddressPicker]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const p=remote.data?.profile;if(!p){setPhone(auth.currentUser?.phoneNumber||'');return;}setName(p.name||'');setDescription(p.description||'');setSelected(p.categories||[]);setHasBusiness(!!p.hasBusiness);setBusinessName(p.businessName||'');setCounty(p.county||'');setLocality(p.locality||'');setAddress(p.businessAddress||'');setCoords(p.location||null);setPhone(p.phone||auth.currentUser?.phoneNumber||'');setWhatsapp(p.whatsapp||'');setPhoto({images:p.photoUrl?[p.photoUrl]:[]})},[remote.data]);
  const applyAddress=async(value:{area:string;address:string;coords:LocationCoords})=>{const generic=['pinned location','current location','saved place','your saved place'].includes(value.area.trim().toLowerCase());setCoords({...value.coords,...value});setAddress(generic?'Finding place…':value.area||value.address);setAddressPicker(false);try{const reverse=await command('/v1/maps/reverse',{lat:value.coords.lat,lng:value.coords.lng},undefined,false);const foundCounty=matchCounty(reverse.county);if(foundCounty){setCounty(foundCounty);setLocality(matchLocality(foundCounty,reverse.locality||reverse.area));}if(generic){const placeName=matchLocality(foundCounty,reverse.locality||reverse.area)||reverse.locality||reverse.area||value.address;setAddress(placeName);setCoords(old=>old?{...old,area:placeName,address:value.address}:old);}}catch{/* Keep the selected pin and let the person choose county and area. */}};
  const gps=()=>{if(!navigator.geolocation){setError('Location is unavailable in this browser.');return}navigator.geolocation.getCurrentPosition(async p=>{await applyAddress({area:'Current location',address:`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`,coords:{lat:p.coords.latitude,lng:p.coords.longitude}})},()=>setError('Allow location access or choose a place on the map.'),{enableHighAccuracy:true,timeout:15000,maximumAge:300000})};
  const save=async()=>{setBusy(true);setError('');try{await command('/v1/work-profile/me',{name,description,categories:selected,hasBusiness,businessName,county,locality,businessAddress:address,phone,whatsapp,location:coords});await command('/v1/work-profile/me/media',{images:photo.images||[],videoUrl:null,videoPosition:null});onSaved()}catch(e){setError(friendly(e))}finally{setBusy(false)}};
  return <><Dialog title="Create your work profile" onClose={onClose} wide><div className="a-service-form"><p>Help customers find the skills they need.</p><MediaEditor scope="/v1/services/profile" value={photo} onChange={setPhoto} imagesOnly/><Field label="Your name"><input value={name} onChange={e=>setName(e.target.value)} maxLength={80}/></Field><fieldset><legend>Your skills (select up to 8)</legend><div className="a-service-picks">{categories.map(c=><button type="button" className={selected.includes(c)?'selected':''} key={c} onClick={()=>setSelected(a=>a.includes(c)?a.filter(x=>x!==c):a.length<8?[...a,c]:a)}><CategoryIcon category={c}/>{c}</button>)}</div></fieldset><Field label="Short description"><textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500} rows={3}/></Field><Field label="Call number (optional)"><input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+231…"/></Field><Field label="WhatsApp number (optional)"><input type="tel" value={whatsapp} onChange={e=>setWhatsapp(e.target.value)} placeholder="Use your call number or another number"/></Field><p className="a-muted">These contact numbers appear on your service details.</p><label className="a-service-check"><input type="checkbox" checked={hasBusiness} onChange={e=>setHasBusiness(e.target.checked)}/> I have a business</label>{hasBusiness&&<><Field label="Business name"><input value={businessName} onChange={e=>setBusinessName(e.target.value)} maxLength={100}/></Field><Field label="Business address"><input readOnly onClick={()=>setAddressPicker(true)} value={address} maxLength={240} placeholder="Search Google Places or choose a map pin"/></Field><div className="a-row" style={{gap:10,flexWrap:'wrap'}}><Button secondary onClick={()=>setAddressPicker(true)}><MapPin size={16}/>Search with Google Maps</Button><Button secondary onClick={gps}><Navigation size={16}/>Use my location</Button></div>{coords&&<small className="a-muted">Selected place · {coords.area||address}</small>}</>}<Select label="County" value={county} options={[{value:'',label:'Choose county'},...counties.map(c=>({value:c,label:c}))]} onChange={v=>{setCounty(v);setLocality('')}}/>{county&&<Select label="Town or area" value={locality} options={[{value:'',label:'Choose a place'},...(places[county]||[]).map(x=>({value:x,label:x}))]} onChange={setLocality}/>}<Notice error={error}/><Button onClick={()=>void save()} disabled={busy}>{busy?'Saving…':'Save work profile'}</Button><p className="a-muted">Create your profile first, then add service listings.</p></div></Dialog>{addressPicker&&<LocationPickerModal isOpen onClose={()=>setAddressPicker(false)} title="Business address" confirmButtonText="Use this address" locationType="address" initialArea={coords?.area} initialAddress={address} initialCoords={coords} onConfirmLocation={value=>void applyAddress(value)}/>}</>;
}
function ServiceEditor({onClose,onSaved,item}:{onClose:()=>void;onSaved:()=>void;item?:Row}) {
  const profile=useRemote('/v1/work-profile/me');
  const [title,setTitle]=useState(item?.title||''),[description,setDescription]=useState(item?.description||''),[category,setCategory]=useState(item?.category||''),[pricingType,setPricingType]=useState(item?.pricingType||'hourly'),[rate,setRate]=useState(item?.rateUsd?String(item.rateUsd):''),[showPrice,setShowPrice]=useState(Number(item?.rateUsd)>0),[media,setMedia]=useState<Row>({images:item?.images||[],videoUrl:item?.videoUrl||null,videoPosition:item?.videoPosition??null}),[id,setId]=useState(item?.id||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const profileCategories: string[] = profile.data?.profile?.categories || [];
  const serviceCategories = [...new Set([...(profileCategories.length?profileCategories:categories), ...(item?.category?[item.category]:[])])];
  const payload=(published:boolean)=>({title,description,category,pricingType:showPrice?pricingType:null,rateUsd:showPrice?Number(rate):null,published});
  const create=async()=>{if(showPrice&&Number(rate)<=0){setError('Enter a price or turn off Add a price.');return}setBusy(true);setError('');try{const r=await command('/v1/services',payload(false));setId(r.item.id)}catch(e){setError(friendly(e))}finally{setBusy(false)}};
  const publish=async()=>{if(showPrice&&Number(rate)<=0){setError('Enter a price or turn off Add a price.');return}setBusy(true);setError('');try{await command(`/v1/services/${id}/media`,{...media});await command(`/v1/services/${id}`,payload(item?.published!==false));onSaved()}catch(e){setError(friendly(e))}finally{setBusy(false)}};
  return <Dialog title={item?'Edit service':'List a service'} onClose={onClose} wide><div className="a-service-form"><Field label="Service title"><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Home wiring and repairs" maxLength={100}/></Field><Select label="Category" value={category} options={[{value:'',label:'Choose your category'},...serviceCategories.map(c=>({value:c,label:c}))]} onChange={setCategory}/><Field label="What is included?"><textarea value={description} onChange={e=>setDescription(e.target.value)} rows={4} maxLength={800}/></Field><label className="a-service-check"><input type="checkbox" checked={showPrice} onChange={e=>setShowPrice(e.target.checked)}/> Add a price</label>{showPrice&&<><Select label="How do you charge?" value={pricingType} options={[{value:'hourly',label:'Per hour'},{value:'fixed',label:'Per job'}]} onChange={setPricingType}/><Field label={pricingType==='hourly'?'Hourly rate (USD)':'Price per job (USD)'}><input type="number" min="1" step="0.01" value={rate} onChange={e=>setRate(e.target.value)}/></Field></>}{!showPrice&&<p className="a-muted">Customers can ask you for a quote.</p>}{id&&<MediaEditor scope={`/v1/services/${id}`} value={media} onChange={setMedia} maxImages={4}/>}<Notice error={error}/><Button disabled={busy||profile.loading} onClick={()=>void(id?publish():create())}>{busy?'Saving…':profile.loading?'Loading profile…':item?'Save changes':id?'Publish service':'Continue to photos'}</Button></div></Dialog>;
}
function ServiceDetail({item,onClose,onRate,onContact}:{item:Row;onClose:()=>void;onRate:(n:number)=>void;onContact:()=>void}) {
  const { toast } = usePlatform();
  const profile=item.provider||{},[stars,setStars]=useState(0),[directionsOpen,setDirectionsOpen]=useState(false);
  const [contact,setContact]=useState<Row|null>(null);
  useEffect(()=>{let alive=true;if(item.demo)return;void command(`/v1/listings/service/${encodeURIComponent(item.id)}/contact`,undefined,undefined,false).then(value=>{if(alive)setContact(value)}).catch(()=>{});return()=>{alive=false}},[item.id,item.demo]);
  const serviceImage = imageOf(item) || profile.photoUrl || '';
  useSeo({
    title: item.title,
    description: item.description || `${item.title} — ${servicePrice(item)} on Aura Liberia.`,
    image: serviceImage || undefined,
    url: `${location.origin}/services?item=${encodeURIComponent(item.id)}`,
    type: 'product',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: item.title,
      description: item.description || item.title,
      serviceType: item.category,
      ...(serviceImage ? { image: serviceImage } : {}),
      ...(Number(item.rateUsd)>0 ? { offers: {
        '@type': 'Offer',
        priceCurrency: 'USD',
        price: Number(item.rateUsd),
      } } : {}),
    },
  });
  const shareService = async () => {
    const rawUrl = `${location.origin}/services?item=${encodeURIComponent(item.id)}`;
    const url = await auraShareUrl(rawUrl);
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.title,
          text: `${item.title} — ${servicePrice(item)} on Aura Liberia`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast('Service link copied.');
      }
    } catch (e) {
      if ((e as any)?.name !== 'AbortError') toast('Could not share this service.');
    }
  };
  const providerAddress = [profile.businessAddress, item.locality, item.county].filter(Boolean).join(', ');
  const canRoute = Boolean(profile.location || providerAddress);
  return <><Dialog title={item.title} onClose={onClose} wide><div className="a-service-detail"><div className="a-service-detail-media"><Gallery item={item} /></div><div className="a-service-detail-copy"><div className="a-row" style={{gap:8,flexWrap:'wrap'}}><span className="a-service-cat">{item.category}</span>{item.demo&&<span className="a-service-demo-badge a-service-detail-demo">DEMO PREVIEW</span>}</div><h2>{item.title}</h2><strong className="a-service-rate">{servicePrice(item)}</strong><p>{item.description}</p>{item.demo&&<p className="a-services-demo-note">Preview listing · Contact and ratings are disabled.</p>}<div className="a-detail-vendor"><Photo src={profile.photoUrl||''} alt={profile.name||'Provider'}/><div style={{flex:1,minWidth:0}}><small>YOUR SERVICE PROVIDER</small><strong>{profile.name||'Local provider'}</strong><small>{profile.hasBusiness?profile.businessName:''}</small><small>{item.locality}, {item.county}</small></div>{canRoute&&<button type="button" className="a-route-trigger" onClick={()=>setDirectionsOpen(true)}><Navigation size={14}/>Directions</button>}</div><div className="a-service-rating"><strong><Star size={17} fill="#edae25"/> {(Number(item.rating)||0).toFixed(1)} ({item.reviewsCount||0})</strong><span>{item.demo?'Demo ratings are disabled.':item.reviewsCount?'Rate this provider':'No reviews yet · Be the first to rate'}</span><div>{[1,2,3,4,5].map(n=><button disabled={item.demo} aria-label={`Rate ${n} stars`} key={n} className={stars>=n?'selected':''} onClick={()=>{setStars(n);onRate(n)}}><Star fill="currentColor"/></button>)}</div></div><div className="a-row a-service-contact-actions" style={{gap:10,flexWrap:'wrap'}}>{contact?.phone&&<a className="a-button" href={`tel:${contact.phone}`}><Phone size={17}/>Call</a>}{contact?.whatsapp&&<a className="a-button secondary" href={`https://wa.me/${String(contact.whatsapp).replace(/\D/g,'')}`} target="_blank" rel="noreferrer"><MessageCircle size={17}/>WhatsApp</a>}<Button disabled={item.demo} onClick={onContact}><MessageCircle size={17}/> {item.demo?'Demo preview only':'Message in Aura'}</Button><Button secondary onClick={shareService}><Share2 size={17}/> Share</Button></div></div></div></Dialog>{directionsOpen&&<RouteDirectionsDialog title="Provider directions" destinationName={profile.businessName||profile.name||item.title} destinationAddress={providerAddress} destinationCoords={profile.location||null} onClose={()=>setDirectionsOpen(false)}/>}</>;
}
