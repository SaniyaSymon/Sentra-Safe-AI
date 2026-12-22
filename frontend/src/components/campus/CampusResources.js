import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { Card } from '../ui/card';
import { Button } from '../ui/button';
import { LifeBuoy, Utensils, Home, Stethoscope, Siren, Phone } from 'lucide-react';

// No food endpoint exists yet, so these rows are placeholders and never claim availability.
const FOOD_ITEMS = ['cr_water', 'cr_meals', 'cr_rations'];

// National helplines, shown even when the backend is unreachable.
const HELPLINES = [
  { id: 'h112', labelKey: 'cr_emergency', phone: '112' },
  { id: 'h108', labelKey: 'cr_ambulance', phone: '108' },
  { id: 'h101', labelKey: 'cr_fire', phone: '101' },
];

const readCache = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};

// Returns the list from a settled request, or null if it failed or was not a list.
const listOf = (result) => (result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : null);

function Section({ icon: Icon, title, children }) {
  return (
    <div className="p-3 border border-slate-200 rounded-lg">
      <div className="flex items-center gap-2 mb-2"><Icon className="w-4 h-4 text-orange-600" /><h4 className="font-semibold text-sm text-slate-900">{title}</h4></div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ title, detail, phone, callLabel }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <div className="min-w-0">
        <div className="text-slate-800">{title}</div>
        {detail && <div className="text-xs text-slate-500">{detail}</div>}
      </div>
      {phone && (
        <Button asChild size="sm" variant="outline">
          <a href={`tel:${phone.replace(/\s+/g, '')}`} aria-label={`${callLabel} ${title}`}><Phone className="w-3.5 h-3.5 mr-1" />{callLabel}</a>
        </Button>
      )}
    </div>
  );
}

export default function CampusResources({ collegeId, college, state, district }) {
  const { t, isOnline } = useApp();
  const [data, setData] = useState({ shelters: [], hospitals: [], contacts: [] });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const key = `ss_campus_res_${collegeId || 'none'}_${state}_${district}`;
    const results = await Promise.allSettled([
      api.listShelters({ state, district }),
      api.listHospitals({ state, district }),
      collegeId ? api.listCampusContacts({ college_id: collegeId }) : Promise.resolve([]),
    ]);
    const [shelters, hospitals, contacts] = results.map(listOf);
    const cached = readCache(key);
    const next = {
      shelters: shelters || cached.shelters || [],
      hospitals: hospitals || cached.hospitals || [],
      contacts: contacts || cached.contacts || [],
    };
    setData(next);
    setFailed(!shelters || !hospitals || !contacts);
    setLoading(false);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch (_) { void 0; }
  }, [collegeId, state, district]);

  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load, isOnline]);

  const { shelters, hospitals, contacts } = data;
  const medical = contacts.filter(c => c.role_type === 'medical');
  const wardens = contacts.filter(c => c.role_type === 'warden');
  const security = contacts.filter(c => c.role_type === 'security');
  const call = t('call');

  return (
    <Card className="p-5 border-slate-200 bg-white" data-testid="campus-resources">
      <div className="flex items-center gap-2 mb-3"><LifeBuoy className="w-5 h-5 text-orange-600" /><h3 className="font-display font-bold text-lg">{t('cr_title')}</h3></div>
      {loading && <div className="text-sm text-slate-500 p-3 bg-slate-50 rounded-lg mb-3" role="status">{t('cr_loading')}</div>}
      {!loading && failed && <div className="text-sm text-amber-900 p-3 bg-amber-50 border border-amber-200 rounded-lg mb-3" role="alert">{t('cr_error')}</div>}
      <div className="grid md:grid-cols-2 gap-3">
        <Section icon={Utensils} title={t('cr_food')}>
          {FOOD_ITEMS.map(k => <Row key={k} title={t(k)} detail={`${t('cr_unconfirmed')} • ${t('cr_updated')}: ${t('cr_not_reported')}`} />)}
        </Section>

        <Section icon={Home} title={t('cr_shelters')}>
          {college?.can_be_relief_center && <Row title={college.college_name} detail={college.address} phone={college.contact_phone} callLabel={call} />}
          {shelters.map(s => (
            <Row key={s.id} title={s.shelter_name} detail={`${s.address} • ${Math.max(s.max_capacity - s.occupied_spots, 0)} ${t('cr_spots_free')}`} phone={s.contact_phone} callLabel={call} />
          ))}
          {!loading && shelters.length === 0 && !college?.can_be_relief_center && <div className="text-sm text-slate-500">{t('cr_no_shelters')}</div>}
        </Section>

        <Section icon={Stethoscope} title={t('cr_medical')}>
          {medical.map(c => <Row key={c.id} title={c.contact_name} detail={c.phone} phone={c.phone} callLabel={call} />)}
          {hospitals.map(h => <Row key={h.id} title={h.hospital_name} detail={h.address} phone={h.contact_phone} callLabel={call} />)}
          {!loading && medical.length + hospitals.length === 0 && <div className="text-sm text-slate-500">{t('cr_no_medical')}</div>}
        </Section>

        <Section icon={Siren} title={t('cr_contacts')}>
          {wardens.map(c => <Row key={c.id} title={`${t('cr_warden')}: ${c.contact_name}`} detail={c.phone} phone={c.phone} callLabel={call} />)}
          {wardens.length === 0 && <Row title={t('cr_warden')} detail={t('cr_not_configured')} />}
          {security.map(c => <Row key={c.id} title={`${t('cr_security')}: ${c.contact_name}`} detail={c.phone} phone={c.phone} callLabel={call} />)}
          {security.length === 0 && <Row title={t('cr_security')} detail={t('cr_not_configured')} />}
          {HELPLINES.map(h => <Row key={h.id} title={t(h.labelKey)} detail={h.phone} phone={h.phone} callLabel={call} />)}
        </Section>
      </div>
    </Card>
  );
}
