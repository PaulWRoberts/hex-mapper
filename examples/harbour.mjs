// The island's harbour, drawn with fine detail: places at their own spots,
// routes that bend, lakes with their own shores and names along the way.
/** The kinds only this coast has. */
export const extend = {
  places: { lighthouse: { path: 'M-4,6L-2,-7H2L4,6ZM-3,-8V-12H3V-8Z', half: 5, styles: { 'fairytale-forest': { glow: { colour: '#ffe34d' } } } } },
  routes: { border: { colour: '#8a3030', width: 0.05, dash: [0.3, 0.1], overlay: true } },
};

export const harbour = {
  grid: { orientation: 'flat', shifted: 'even', cols: 7, rows: 5 },
  detail: 'fine',
  edge: 'bare',
  hexes: Object.entries({
    water: '0101 0201 0102', hills: '0601 0701 0702', hilly_forest: '0602', forest: '0401 0402 0502',
    dense_forest: '0403 0503', fields: '0303 0304 0203', clear: '0202 0301 0302 0501 0404 0405 0504',
    swamp: '0603 0703', craggy_forest: '0604 0704', grass: '0103 0104 0105 0204 0205 0305 0505 0605 0705',
  }).flatMap(([look, hexes]) => hexes.split(' ').map((hex) => ({ hex, look }))),
  routes: [
    { id: 'border', kind: 'border', name: 'SALT MARCH', hexes: ['0105', '0204', '0304', '0403', '0503', '0602', '0702'], off: 'both' },
    { id: 'river', kind: 'river', name: 'The Withy', hexes: ['0701', '0601', '0501', '0401', '0302', '0202'],
      bends: [[[40, -60], [-20, 10]], [[40, 30], [-50, 0]], [[30, 60], [-40, 40]], [[30, 0], [-60, 40]], [[20, -20], [-60, 20]], [[40, 0]]], off: 'start' },
    { id: 'road', kind: 'road', name: 'Saltway', hexes: ['0202', '0303', '0403', '0504', '0604', '0705'],
      bends: [[[40, 10], [60, 60]], [[-50, -30], [40, 20]], [[-40, 50], [50, 60]], [[-40, -10], [60, 20]], [[-30, 50], [60, 70]], [[-20, 10]]], off: 'end' },
    { id: 'track', kind: 'track', name: 'Pan Lane', hexes: ['0303', '0304', '0405'], bends: [[[-10, 0], [10, 60]], [[0, -10], [40, 60]], [[-20, 30]]] },
  ],
  places: [
    { id: 'port', hex: '0202', at: [40, 10], kind: 'city', name: 'Saltmouth' },
    { id: 'inn', hex: '0303', at: [-10, 0], kind: 'inn', name: 'The Bent Oar' },
    { id: 'pans', hex: '0405', at: [-20, 30], kind: 'hamlet', name: 'Pans' },
    { id: 'keep', hex: '0501', at: [-5, -20], kind: 'stronghold', name: 'North Keep' },
    { id: 'bridge', hex: '0302', at: [-20, 0], kind: 'bridge' },
    { id: 'falls', hex: '0601', at: [40, 30], kind: 'waterfall', name: 'Lady’s Leap' },
    { id: 'den', hex: '0503', at: [0, 0], kind: 'lair', name: 'The Anvil' },
    { id: 'light', hex: '0103', at: [20, -10], kind: 'lighthouse', name: 'Old Tom' },
    { id: 'chapel', hex: '0604', at: [-20, -40], kind: 'ruin', name: 'Drowned Chapel' },
    { id: 'green', hex: '0504', at: [-40, -10], kind: 'village', name: 'Hollin Green', side: 'below' },
  ],
  lakes: [{ id: 'mere', hex: '0603', name: 'Black Mere', points: [[-70, -10], [-40, -45], [10, -40], [60, -60], [95, -20], [60, 20], [70, 50], [10, 40], [-40, 50]] }],
  labels: [{ id: 'bay', hex: '0101', at: [40, 40], text: 'Salt Bay', what: 'water' }],
};
