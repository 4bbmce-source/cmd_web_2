export const ORGANIZATIONS = [
  { id: 'org_1', name: '1ªCia/4ºBBM', city: 'Iguatu', battalion: '4º BBM' },
  { id: 'org_2', name: '3ªCia/4ºBBM', city: 'Tauá', battalion: '4º BBM' },
  { id: 'org_3', name: '1ªCia/6ºBBM', city: 'Limoeiro do Norte', battalion: '6º BBM' },
  { id: 'org_4', name: '2ªCia/6ºBBM', city: 'Quixeramobim', battalion: '6º BBM' },
  { id: 'org_5', name: '3ªCia/6ºBBM', city: 'Baturité', battalion: '6º BBM' },
  { id: 'org_6', name: '1ªCIF/6ºBBM', city: 'Quixadá', battalion: '6º BBM' },
  { id: 'org_7', name: '5ªCia/2ºBBM', city: 'Aracati', battalion: '6º BBM' },
];

export const VEHICLES = [
  { id: 'v_1', prefix: 'ABTS-01', organization_id: 'org_1' },
  { id: 'v_2', prefix: 'ABT-02', organization_id: 'org_1' },
  { id: 'v_3', prefix: 'ABTF-01', organization_id: 'org_1' },
  { id: 'v_4', prefix: 'AS-01', organization_id: 'org_2' },
  { id: 'v_5', prefix: 'ABT-03', organization_id: 'org_2' },
  { id: 'v_6', prefix: 'ABTS-02', organization_id: 'org_3' },
  { id: 'v_7', prefix: 'ABT-04', organization_id: 'org_4' },
  { id: 'v_8', prefix: 'AS-02', organization_id: 'org_5' },
  { id: 'v_9', prefix: 'ABT-05', organization_id: 'org_6' },
  { id: 'v_10', prefix: 'ABTS-03', organization_id: 'org_7' },
];

export const MATERIALS_CATALOG = [
  { id: 'm_1', name: 'Desencarcerador', category: 'Salvamento' },
  { id: 'm_2', name: 'Motosserra', category: 'Salvamento' },
  { id: 'm_3', name: 'EPRA', category: 'EPI' },
  { id: 'm_4', name: 'Cilindros Extras EPRA', category: 'EPI' },
  { id: 'm_5', name: 'Motosoprador', category: 'Combate a Incêndio Florestal' },
  { id: 'm_6', name: 'Bomba Costal', category: 'Combate a Incêndio Florestal' },
  { id: 'm_7', name: 'Mangueira 1.1/2"', category: 'Incêndio' },
  { id: 'm_8', name: 'Esguicho Regulável', category: 'Incêndio' },
];

export const PERSONNEL = [
  { id: 'p_1', matricula: '111111', full_name: 'João Silva', rank: '1º Sgt', organization_id: 'org_1' },
  { id: 'p_2', matricula: '222222', full_name: 'Maria Souza', rank: 'Cb', organization_id: 'org_1' },
  { id: 'p_3', matricula: '333333', full_name: 'Pedro Alves', rank: 'Sd', organization_id: 'org_1' },
  { id: 'p_4', matricula: '444444', full_name: 'Lucas Mendes', rank: '2º Ten', organization_id: 'org_1' },
];
