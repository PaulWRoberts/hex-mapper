// The map both examples draw: an island of most kinds of ground.
export const island = {
  grid: { orientation: 'flat', shifted: 'even', cols: 12, rows: 8 },
  hexes: Object.entries({
    water: '0101 0201 0301 0401 0501 0601 0701 0801 0901 1001 1101 1201 0102 0202 1102 1202 0103 1203 0104 1204 0105 1205 0106 0206 1206 0107 0207 1107 1207 0108 0208 0308 0408 0508 0608 0708 0808 0908 1008 1108 1208 0604 0704',
    mountains: '0302 0402 0502 0403', hills: '0303 0503 0602 0603', volcano: '0902',
    pine_forest: '0203 0204 0304', forest: '0404 0504 0405 0505', dense_forest: '0305 0306', fungal_forest: '0205',
    grass: '0702 0703 0802 0803 0605', fields: '0705 0805 0706 0806', clear: '0804 0904 0606 0506',
    swamp: '0406 0307 0407', jungle: '1002 1003 1103', desert: '1004 1104 1105 1005', broken: '0903 0905',
    city: '0906', bog: '0507 0607', open_forest: '0707 0807 0907', ice: '1006 1007 1106',
  }).flatMap(([look, hexes]) => hexes.split(' ').map((hex) => ({ hex, look }))),
  routes: [
    { id: 'river', kind: 'river', hexes: ['0403', '0503', '0603', '0604'] },
    { id: 'road', kind: 'road', hexes: ['0906', '0805', '0804', '0803', '0702'] },
    { id: 'track', kind: 'track', hexes: ['0805', '0705', '0605', '0504', '0404'] },
  ],
  places: [
    { id: 'port', hex: '0906', kind: 'town', name: 'Saltmouth' },
    { id: 'keep', hex: '0702', kind: 'stronghold', name: 'North Keep' },
    { id: 'lair', hex: '0404', kind: 'lair', name: 'Old Hollow' },
  ],
  labels: [{ id: 'peaks', hex: '0402', text: 'The Teeth' }],
  here: '0605',
};
