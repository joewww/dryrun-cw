// DXCC prefix geography, WPX prefix extraction, solar terminator & great-circle math,
// plus compact equirectangular coastline polygons for the N1MM+ Gray Line window.

const PREFIX_DB = [
    // Longest/specific prefixes first (matched via longest-prefix lookup)
    ['KH6', { lat: 21.3, lon: -157.8, entity: 'Hawaii', cont: 'OC' }],
    ['KL7', { lat: 61.2, lon: -149.9, entity: 'Alaska', cont: 'NA' }],
    ['KP4', { lat: 18.4, lon: -66.1, entity: 'Puerto Rico', cont: 'NA' }],
    ['KP2', { lat: 18.3, lon: -64.9, entity: 'US Virgin Is.', cont: 'NA' }],
    ['EA8', { lat: 28.1, lon: -15.4, entity: 'Canary Is.', cont: 'AF' }],
    ['EA9', { lat: 35.9, lon: -5.3, entity: 'Ceuta & Melilla', cont: 'AF' }],
    ['EA6', { lat: 39.6, lon: 2.7, entity: 'Balearic Is.', cont: 'EU' }],
    ['CT3', { lat: 32.6, lon: -16.9, entity: 'Madeira Is.', cont: 'AF' }],
    ['CU',  { lat: 38.5, lon: -28.0, entity: 'Azores', cont: 'EU' }],
    ['UA9', { lat: 55.0, lon: 73.4, entity: 'Asiatic Russia', cont: 'AS' }],
    ['UA0', { lat: 52.3, lon: 104.3, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RA9', { lat: 56.8, lon: 60.6, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RA0', { lat: 43.1, lon: 131.9, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RW9', { lat: 55.2, lon: 61.4, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RW0', { lat: 56.0, lon: 92.9, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RK9', { lat: 56.8, lon: 60.6, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RK0', { lat: 52.3, lon: 104.3, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RX9', { lat: 55.0, lon: 73.4, entity: 'Asiatic Russia', cont: 'AS' }],
    ['RZ9', { lat: 55.0, lon: 82.9, entity: 'Asiatic Russia', cont: 'AS' }],
    ['UA2', { lat: 54.7, lon: 20.5, entity: 'Kaliningrad', cont: 'EU' }],
    ['OH0', { lat: 60.1, lon: 19.9, entity: 'Aland Is.', cont: 'EU' }],
    ['SV9', { lat: 35.2, lon: 24.9, entity: 'Crete', cont: 'EU' }],
    ['IT9', { lat: 37.6, lon: 14.0, entity: 'Sicily', cont: 'EU' }],
    ['IS0', { lat: 40.1, lon: 9.0, entity: 'Sardinia', cont: 'EU' }],
    ['GM',  { lat: 56.5, lon: -4.2, entity: 'Scotland', cont: 'EU' }],
    ['GW',  { lat: 52.1, lon: -3.8, entity: 'Wales', cont: 'EU' }],
    ['GI',  { lat: 54.6, lon: -6.5, entity: 'N. Ireland', cont: 'EU' }],
    ['GD',  { lat: 54.2, lon: -4.5, entity: 'Isle of Man', cont: 'EU' }],
    ['GJ',  { lat: 49.2, lon: -2.1, entity: 'Jersey', cont: 'EU' }],
    ['GU',  { lat: 49.5, lon: -2.5, entity: 'Guernsey', cont: 'EU' }],
    ['MM',  { lat: 56.5, lon: -4.2, entity: 'Scotland', cont: 'EU' }],
    ['MW',  { lat: 52.1, lon: -3.8, entity: 'Wales', cont: 'EU' }],
    ['MI',  { lat: 54.6, lon: -6.5, entity: 'N. Ireland', cont: 'EU' }],
    ['2E',  { lat: 52.4, lon: -1.5, entity: 'England', cont: 'EU' }],
    ['2M',  { lat: 56.5, lon: -4.2, entity: 'Scotland', cont: 'EU' }],
    ['2W',  { lat: 52.1, lon: -3.8, entity: 'Wales', cont: 'EU' }],
    ['VP2', { lat: 17.1, lon: -61.8, entity: 'Caribbean', cont: 'NA' }],
    ['VP5', { lat: 21.8, lon: -72.2, entity: 'Turks & Caicos', cont: 'NA' }],
    ['VP9', { lat: 32.3, lon: -64.8, entity: 'Bermuda', cont: 'NA' }],
    ['ZF',  { lat: 19.3, lon: -81.3, entity: 'Cayman Is.', cont: 'NA' }],
    ['PJ2', { lat: 12.2, lon: -69.0, entity: 'Curacao', cont: 'SA' }],
    ['PJ4', { lat: 12.2, lon: -68.3, entity: 'Bonaire', cont: 'SA' }],
    ['P4',  { lat: 12.5, lon: -70.0, entity: 'Aruba', cont: 'SA' }],
    ['TI',  { lat: 9.9, lon: -84.1, entity: 'Costa Rica', cont: 'NA' }],
    ['HP',  { lat: 9.0, lon: -79.5, entity: 'Panama', cont: 'NA' }],
    ['YN',  { lat: 12.1, lon: -86.3, entity: 'Nicaragua', cont: 'NA' }],
    ['HI',  { lat: 18.5, lon: -69.9, entity: 'Dominican Rep.', cont: 'NA' }],
    ['CM',  { lat: 23.1, lon: -82.4, entity: 'Cuba', cont: 'NA' }],
    ['CO',  { lat: 23.1, lon: -82.4, entity: 'Cuba', cont: 'NA' }],
    ['FM',  { lat: 14.6, lon: -61.0, entity: 'Martinique', cont: 'NA' }],
    ['FG',  { lat: 16.2, lon: -61.5, entity: 'Guadeloupe', cont: 'NA' }],
    ['8P',  { lat: 13.2, lon: -59.5, entity: 'Barbados', cont: 'NA' }],
    ['6Y',  { lat: 18.1, lon: -77.3, entity: 'Jamaica', cont: 'NA' }],
    ['C6',  { lat: 25.0, lon: -77.3, entity: 'Bahamas', cont: 'NA' }],

    // US Call Areas
    ['W1', { lat: 42.4, lon: -71.1, entity: 'USA (NE)', cont: 'NA' }],
    ['K1', { lat: 42.4, lon: -71.1, entity: 'USA (NE)', cont: 'NA' }],
    ['N1', { lat: 42.4, lon: -71.1, entity: 'USA (NE)', cont: 'NA' }],
    ['W2', { lat: 40.7, lon: -74.0, entity: 'USA (NY/NJ)', cont: 'NA' }],
    ['K2', { lat: 40.7, lon: -74.0, entity: 'USA (NY/NJ)', cont: 'NA' }],
    ['N2', { lat: 40.7, lon: -74.0, entity: 'USA (NY/NJ)', cont: 'NA' }],
    ['W3', { lat: 39.3, lon: -76.6, entity: 'USA (Mid-Atl)', cont: 'NA' }],
    ['K3', { lat: 39.3, lon: -76.6, entity: 'USA (Mid-Atl)', cont: 'NA' }],
    ['N3', { lat: 39.3, lon: -76.6, entity: 'USA (Mid-Atl)', cont: 'NA' }],
    ['W4', { lat: 33.7, lon: -84.4, entity: 'USA (SE)', cont: 'NA' }],
    ['K4', { lat: 33.7, lon: -84.4, entity: 'USA (SE)', cont: 'NA' }],
    ['N4', { lat: 33.7, lon: -84.4, entity: 'USA (SE)', cont: 'NA' }],
    ['W5', { lat: 32.8, lon: -96.8, entity: 'USA (South)', cont: 'NA' }],
    ['K5', { lat: 32.8, lon: -96.8, entity: 'USA (South)', cont: 'NA' }],
    ['N5', { lat: 32.8, lon: -96.8, entity: 'USA (South)', cont: 'NA' }],
    ['W6', { lat: 36.7, lon: -119.4, entity: 'USA (CA)', cont: 'NA' }],
    ['K6', { lat: 36.7, lon: -119.4, entity: 'USA (CA)', cont: 'NA' }],
    ['N6', { lat: 36.7, lon: -119.4, entity: 'USA (CA)', cont: 'NA' }],
    ['W7', { lat: 45.5, lon: -122.7, entity: 'USA (NW)', cont: 'NA' }],
    ['K7', { lat: 45.5, lon: -122.7, entity: 'USA (NW)', cont: 'NA' }],
    ['N7', { lat: 45.5, lon: -122.7, entity: 'USA (NW)', cont: 'NA' }],
    ['W8', { lat: 40.0, lon: -83.0, entity: 'USA (OH/MI)', cont: 'NA' }],
    ['K8', { lat: 40.0, lon: -83.0, entity: 'USA (OH/MI)', cont: 'NA' }],
    ['N8', { lat: 40.0, lon: -83.0, entity: 'USA (OH/MI)', cont: 'NA' }],
    ['W9', { lat: 41.9, lon: -87.6, entity: 'USA (Midwest)', cont: 'NA' }],
    ['K9', { lat: 41.9, lon: -87.6, entity: 'USA (Midwest)', cont: 'NA' }],
    ['N9', { lat: 41.9, lon: -87.6, entity: 'USA (Midwest)', cont: 'NA' }],
    ['W0', { lat: 39.7, lon: -105.0, entity: 'USA (Central)', cont: 'NA' }],
    ['K0', { lat: 39.7, lon: -105.0, entity: 'USA (Central)', cont: 'NA' }],
    ['N0', { lat: 39.7, lon: -105.0, entity: 'USA (Central)', cont: 'NA' }],
    ['AA', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AB', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AC', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AD', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AE', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AF', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AG', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AI', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AJ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AK', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['AL', { lat: 61.2, lon: -149.9, entity: 'Alaska', cont: 'NA' }],
    ['WA', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WB', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WC', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WD', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WE', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WF', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WG', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WI', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WJ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WK', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WM', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WN', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WO', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WQ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WR', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WS', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WT', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WU', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WV', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WW', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WX', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WY', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['WZ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KA', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KB', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KC', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KD', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KE', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KF', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KG', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KI', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KJ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KK', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KM', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KN', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KO', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KQ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KR', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KS', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KT', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KU', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KV', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KW', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KX', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KY', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['KZ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NA', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NB', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NC', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['ND', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NE', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NF', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NG', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NH', { lat: 21.3, lon: -157.8, entity: 'Hawaii', cont: 'OC' }],
    ['NI', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NJ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NK', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NL', { lat: 61.2, lon: -149.9, entity: 'Alaska', cont: 'NA' }],
    ['NM', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NN', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NO', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NP', { lat: 18.4, lon: -66.1, entity: 'Puerto Rico', cont: 'NA' }],
    ['NQ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NR', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NS', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NT', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NU', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NV', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NW', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NX', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NY', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['NZ', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],

    // Canada & Mexico
    ['VE1', { lat: 44.6, lon: -63.6, entity: 'Canada (NS)', cont: 'NA' }],
    ['VE2', { lat: 45.5, lon: -73.6, entity: 'Canada (QC)', cont: 'NA' }],
    ['VE3', { lat: 43.7, lon: -79.4, entity: 'Canada (ON)', cont: 'NA' }],
    ['VE4', { lat: 49.9, lon: -97.1, entity: 'Canada (MB)', cont: 'NA' }],
    ['VE5', { lat: 52.1, lon: -106.6, entity: 'Canada (SK)', cont: 'NA' }],
    ['VE6', { lat: 51.0, lon: -114.1, entity: 'Canada (AB)', cont: 'NA' }],
    ['VE7', { lat: 49.3, lon: -123.1, entity: 'Canada (BC)', cont: 'NA' }],
    ['VE',  { lat: 45.4, lon: -75.7, entity: 'Canada', cont: 'NA' }],
    ['VA',  { lat: 45.4, lon: -75.7, entity: 'Canada', cont: 'NA' }],
    ['VO',  { lat: 47.6, lon: -52.7, entity: 'Canada (NL)', cont: 'NA' }],
    ['VY',  { lat: 46.2, lon: -63.1, entity: 'Canada', cont: 'NA' }],
    ['XE',  { lat: 19.4, lon: -99.1, entity: 'Mexico', cont: 'NA' }],
    ['XF',  { lat: 19.4, lon: -99.1, entity: 'Mexico', cont: 'NA' }],
    ['OX',  { lat: 64.2, lon: -51.7, entity: 'Greenland', cont: 'NA' }],

    // Europe
    ['DL', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DA', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DB', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DC', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DD', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DF', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DG', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DH', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DJ', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DK', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DM', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DO', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DP', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DQ', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['DR', { lat: 51.2, lon: 10.4, entity: 'Germany', cont: 'EU' }],
    ['EA', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['EB', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['EC', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['ED', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['EE', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['EF', { lat: 40.4, lon: -3.7, entity: 'Spain', cont: 'EU' }],
    ['CT', { lat: 38.7, lon: -9.1, entity: 'Portugal', cont: 'EU' }],
    ['CR', { lat: 38.7, lon: -9.1, entity: 'Portugal', cont: 'EU' }],
    ['CS', { lat: 38.7, lon: -9.1, entity: 'Portugal', cont: 'EU' }],
    ['EI', { lat: 53.3, lon: -6.3, entity: 'Ireland', cont: 'EU' }],
    ['EJ', { lat: 53.3, lon: -6.3, entity: 'Ireland', cont: 'EU' }],
    ['TM', { lat: 46.6, lon: 2.2, entity: 'France', cont: 'EU' }],
    ['PA', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PB', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PC', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PD', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PE', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PF', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PG', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PH', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['PI', { lat: 52.1, lon: 5.3, entity: 'Netherlands', cont: 'EU' }],
    ['ON', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OO', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OP', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OQ', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OR', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OS', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['OT', { lat: 50.8, lon: 4.4, entity: 'Belgium', cont: 'EU' }],
    ['LX', { lat: 49.6, lon: 6.1, entity: 'Luxembourg', cont: 'EU' }],
    ['HB', { lat: 46.9, lon: 7.4, entity: 'Switzerland', cont: 'EU' }],
    ['HE', { lat: 46.9, lon: 7.4, entity: 'Switzerland', cont: 'EU' }],
    ['OE', { lat: 48.2, lon: 16.4, entity: 'Austria', cont: 'EU' }],
    ['OK', { lat: 50.1, lon: 14.4, entity: 'Czech Rep.', cont: 'EU' }],
    ['OL', { lat: 50.1, lon: 14.4, entity: 'Czech Rep.', cont: 'EU' }],
    ['OM', { lat: 48.1, lon: 17.1, entity: 'Slovakia', cont: 'EU' }],
    ['SP', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['SQ', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['SN', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['SO', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['3Z', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['HF', { lat: 52.2, lon: 21.0, entity: 'Poland', cont: 'EU' }],
    ['HA', { lat: 47.5, lon: 19.0, entity: 'Hungary', cont: 'EU' }],
    ['HG', { lat: 47.5, lon: 19.0, entity: 'Hungary', cont: 'EU' }],
    ['OZ', { lat: 55.7, lon: 12.6, entity: 'Denmark', cont: 'EU' }],
    ['OU', { lat: 55.7, lon: 12.6, entity: 'Denmark', cont: 'EU' }],
    ['OV', { lat: 55.7, lon: 12.6, entity: 'Denmark', cont: 'EU' }],
    ['5P', { lat: 55.7, lon: 12.6, entity: 'Denmark', cont: 'EU' }],
    ['SM', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SA', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SB', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SC', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SD', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SE', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SF', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SI', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SJ', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SK', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['SL', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['7S', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['8S', { lat: 59.3, lon: 18.1, entity: 'Sweden', cont: 'EU' }],
    ['LA', { lat: 59.9, lon: 10.7, entity: 'Norway', cont: 'EU' }],
    ['LB', { lat: 59.9, lon: 10.7, entity: 'Norway', cont: 'EU' }],
    ['LC', { lat: 59.9, lon: 10.7, entity: 'Norway', cont: 'EU' }],
    ['LN', { lat: 59.9, lon: 10.7, entity: 'Norway', cont: 'EU' }],
    ['OH', { lat: 60.2, lon: 24.9, entity: 'Finland', cont: 'EU' }],
    ['OF', { lat: 60.2, lon: 24.9, entity: 'Finland', cont: 'EU' }],
    ['OG', { lat: 60.2, lon: 24.9, entity: 'Finland', cont: 'EU' }],
    ['OI', { lat: 60.2, lon: 24.9, entity: 'Finland', cont: 'EU' }],
    ['TF', { lat: 64.1, lon: -21.9, entity: 'Iceland', cont: 'EU' }],
    ['ES', { lat: 59.4, lon: 24.7, entity: 'Estonia', cont: 'EU' }],
    ['YL', { lat: 56.9, lon: 24.1, entity: 'Latvia', cont: 'EU' }],
    ['LY', { lat: 54.7, lon: 25.3, entity: 'Lithuania', cont: 'EU' }],
    ['EU', { lat: 53.9, lon: 27.6, entity: 'Belarus', cont: 'EU' }],
    ['EV', { lat: 53.9, lon: 27.6, entity: 'Belarus', cont: 'EU' }],
    ['EW', { lat: 53.9, lon: 27.6, entity: 'Belarus', cont: 'EU' }],
    ['UR', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['US', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UT', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UU', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UV', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UW', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UX', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UY', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UZ', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['EM', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['EN', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['EO', { lat: 50.4, lon: 30.5, entity: 'Ukraine', cont: 'EU' }],
    ['UA', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RA', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RD', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RK', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RL', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RM', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RN', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RO', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RT', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RU', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RV', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RW', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RX', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RY', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['RZ', { lat: 55.8, lon: 37.6, entity: 'European Russia', cont: 'EU' }],
    ['9A', { lat: 45.8, lon: 16.0, entity: 'Croatia', cont: 'EU' }],
    ['S5', { lat: 46.1, lon: 14.5, entity: 'Slovenia', cont: 'EU' }],
    ['YU', { lat: 44.8, lon: 20.5, entity: 'Serbia', cont: 'EU' }],
    ['YT', { lat: 44.8, lon: 20.5, entity: 'Serbia', cont: 'EU' }],
    ['E7', { lat: 43.9, lon: 18.4, entity: 'Bosnia-Herz.', cont: 'EU' }],
    ['Z3', { lat: 42.0, lon: 21.4, entity: 'N. Macedonia', cont: 'EU' }],
    ['4O', { lat: 42.4, lon: 19.3, entity: 'Montenegro', cont: 'EU' }],
    ['YO', { lat: 44.4, lon: 26.1, entity: 'Romania', cont: 'EU' }],
    ['YP', { lat: 44.4, lon: 26.1, entity: 'Romania', cont: 'EU' }],
    ['YQ', { lat: 44.4, lon: 26.1, entity: 'Romania', cont: 'EU' }],
    ['YR', { lat: 44.4, lon: 26.1, entity: 'Romania', cont: 'EU' }],
    ['LZ', { lat: 42.7, lon: 23.3, entity: 'Bulgaria', cont: 'EU' }],
    ['SV', { lat: 38.0, lon: 23.7, entity: 'Greece', cont: 'EU' }],
    ['SX', { lat: 38.0, lon: 23.7, entity: 'Greece', cont: 'EU' }],
    ['J4', { lat: 38.0, lon: 23.7, entity: 'Greece', cont: 'EU' }],
    ['9H', { lat: 35.9, lon: 14.5, entity: 'Malta', cont: 'EU' }],
    ['ER', { lat: 47.0, lon: 28.9, entity: 'Moldova', cont: 'EU' }],
    ['3A', { lat: 43.7, lon: 7.4, entity: 'Monaco', cont: 'EU' }],
    ['IK', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['IZ', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['IU', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['IW', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['IV', { lat: 46.0, lon: 13.2, entity: 'Italy', cont: 'EU' }],
    ['IO', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['IR', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['II', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],

    // Asia & Middle East
    ['JA', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JE', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JF', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JG', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JH', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JI', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JJ', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JK', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JL', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JM', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JN', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JO', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JP', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JQ', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JR', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['JS', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['7J', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['7K', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['7L', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['7M', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['7N', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['8J', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['8N', { lat: 35.7, lon: 139.7, entity: 'Japan', cont: 'AS' }],
    ['HL', { lat: 37.6, lon: 127.0, entity: 'South Korea', cont: 'AS' }],
    ['DS', { lat: 37.6, lon: 127.0, entity: 'South Korea', cont: 'AS' }],
    ['6K', { lat: 37.6, lon: 127.0, entity: 'South Korea', cont: 'AS' }],
    ['BV', { lat: 25.0, lon: 121.5, entity: 'Taiwan', cont: 'AS' }],
    ['BY', { lat: 39.9, lon: 116.4, entity: 'China', cont: 'AS' }],
    ['BA', { lat: 39.9, lon: 116.4, entity: 'China', cont: 'AS' }],
    ['BD', { lat: 31.2, lon: 121.5, entity: 'China', cont: 'AS' }],
    ['BG', { lat: 30.6, lon: 114.3, entity: 'China', cont: 'AS' }],
    ['BH', { lat: 31.2, lon: 121.5, entity: 'China', cont: 'AS' }],
    ['BI', { lat: 31.2, lon: 121.5, entity: 'China', cont: 'AS' }],
    ['VR', { lat: 22.3, lon: 114.2, entity: 'Hong Kong', cont: 'AS' }],
    ['VU', { lat: 28.6, lon: 77.2, entity: 'India', cont: 'AS' }],
    ['HS', { lat: 13.8, lon: 100.5, entity: 'Thailand', cont: 'AS' }],
    ['E2', { lat: 13.8, lon: 100.5, entity: 'Thailand', cont: 'AS' }],
    ['9V', { lat: 1.3, lon: 103.8, entity: 'Singapore', cont: 'AS' }],
    ['9M', { lat: 3.1, lon: 101.7, entity: 'Malaysia', cont: 'AS' }],
    ['UN', { lat: 51.2, lon: 71.4, entity: 'Kazakhstan', cont: 'AS' }],
    ['UP', { lat: 51.2, lon: 71.4, entity: 'Kazakhstan', cont: 'AS' }],
    ['4X', { lat: 32.1, lon: 34.8, entity: 'Israel', cont: 'AS' }],
    ['4Z', { lat: 32.1, lon: 34.8, entity: 'Israel', cont: 'AS' }],
    ['5B', { lat: 35.2, lon: 33.4, entity: 'Cyprus', cont: 'AS' }],
    ['P3', { lat: 35.2, lon: 33.4, entity: 'Cyprus', cont: 'AS' }],
    ['TA', { lat: 39.9, lon: 32.9, entity: 'Turkey', cont: 'AS' }],
    ['TC', { lat: 39.9, lon: 32.9, entity: 'Turkey', cont: 'AS' }],
    ['A6', { lat: 25.2, lon: 55.3, entity: 'UAE', cont: 'AS' }],
    ['A7', { lat: 25.3, lon: 51.5, entity: 'Qatar', cont: 'AS' }],
    ['A9', { lat: 26.2, lon: 50.6, entity: 'Bahrain', cont: 'AS' }],
    ['HZ', { lat: 24.7, lon: 46.7, entity: 'Saudi Arabia', cont: 'AS' }],
    ['JT', { lat: 47.9, lon: 106.9, entity: 'Mongolia', cont: 'AS' }],
    ['4L', { lat: 41.7, lon: 44.8, entity: 'Georgia', cont: 'AS' }],

    // Oceania
    ['VK', { lat: -33.9, lon: 151.2, entity: 'Australia', cont: 'OC' }],
    ['AX', { lat: -33.9, lon: 151.2, entity: 'Australia', cont: 'OC' }],
    ['ZL', { lat: -36.8, lon: 174.8, entity: 'New Zealand', cont: 'OC' }],
    ['ZM', { lat: -36.8, lon: 174.8, entity: 'New Zealand', cont: 'OC' }],
    ['YB', { lat: -6.2, lon: 106.8, entity: 'Indonesia', cont: 'OC' }],
    ['YC', { lat: -6.2, lon: 106.8, entity: 'Indonesia', cont: 'OC' }],
    ['YD', { lat: -6.2, lon: 106.8, entity: 'Indonesia', cont: 'OC' }],
    ['YE', { lat: -6.2, lon: 106.8, entity: 'Indonesia', cont: 'OC' }],
    ['DU', { lat: 14.6, lon: 121.0, entity: 'Philippines', cont: 'OC' }],
    ['3D2', { lat: -18.1, lon: 178.4, entity: 'Fiji', cont: 'OC' }],
    ['FK', { lat: -22.3, lon: 166.5, entity: 'New Caledonia', cont: 'OC' }],
    ['FO', { lat: -17.5, lon: -149.6, entity: 'French Polynesia', cont: 'OC' }],
    ['KH2', { lat: 13.4, lon: 144.8, entity: 'Guam', cont: 'OC' }],

    // South America
    ['PY', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PP', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PQ', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PR', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PS', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PT', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['PU', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['ZV', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['ZW', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['ZX', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['ZY', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['ZZ', { lat: -23.5, lon: -46.6, entity: 'Brazil', cont: 'SA' }],
    ['LU', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LO', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LP', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LQ', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LR', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LS', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LT', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LV', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['LW', { lat: -34.6, lon: -58.4, entity: 'Argentina', cont: 'SA' }],
    ['CE', { lat: -33.4, lon: -70.7, entity: 'Chile', cont: 'SA' }],
    ['CA', { lat: -33.4, lon: -70.7, entity: 'Chile', cont: 'SA' }],
    ['CB', { lat: -33.4, lon: -70.7, entity: 'Chile', cont: 'SA' }],
    ['XQ', { lat: -33.4, lon: -70.7, entity: 'Chile', cont: 'SA' }],
    ['3G', { lat: -33.4, lon: -70.7, entity: 'Chile', cont: 'SA' }],
    ['CX', { lat: -34.9, lon: -56.2, entity: 'Uruguay', cont: 'SA' }],
    ['HK', { lat: 4.7, lon: -74.1, entity: 'Colombia', cont: 'SA' }],
    ['YV', { lat: 10.5, lon: -66.9, entity: 'Venezuela', cont: 'SA' }],
    ['OA', { lat: -12.0, lon: -77.0, entity: 'Peru', cont: 'SA' }],
    ['HC', { lat: -0.2, lon: -78.5, entity: 'Ecuador', cont: 'SA' }],
    ['CP', { lat: -16.5, lon: -68.2, entity: 'Bolivia', cont: 'SA' }],
    ['ZP', { lat: -25.3, lon: -57.6, entity: 'Paraguay', cont: 'SA' }],
    ['FY', { lat: 4.9, lon: -52.3, entity: 'French Guiana', cont: 'SA' }],

    // Africa
    ['ZS', { lat: -26.2, lon: 28.0, entity: 'South Africa', cont: 'AF' }],
    ['ZR', { lat: -26.2, lon: 28.0, entity: 'South Africa', cont: 'AF' }],
    ['ZT', { lat: -26.2, lon: 28.0, entity: 'South Africa', cont: 'AF' }],
    ['CN', { lat: 33.6, lon: -7.6, entity: 'Morocco', cont: 'AF' }],
    ['3V', { lat: 36.8, lon: 10.2, entity: 'Tunisia', cont: 'AF' }],
    ['7X', { lat: 36.8, lon: 3.1, entity: 'Algeria', cont: 'AF' }],
    ['SU', { lat: 30.0, lon: 31.2, entity: 'Egypt', cont: 'AF' }],
    ['5Z', { lat: -1.3, lon: 36.8, entity: 'Kenya', cont: 'AF' }],
    ['5H', { lat: -6.8, lon: 39.3, entity: 'Tanzania', cont: 'AF' }],
    ['5N', { lat: 6.5, lon: 3.4, entity: 'Nigeria', cont: 'AF' }],
    ['9G', { lat: 5.6, lon: -0.2, entity: 'Ghana', cont: 'AF' }],
    ['6W', { lat: 14.7, lon: -17.4, entity: 'Senegal', cont: 'AF' }],
    ['D4', { lat: 15.1, lon: -23.6, entity: 'Cape Verde', cont: 'AF' }],
    ['3B8', { lat: -20.2, lon: 57.5, entity: 'Mauritius', cont: 'AF' }],
    ['3B9', { lat: -19.7, lon: 63.4, entity: 'Rodrigues Is.', cont: 'AF' }],
    ['FR', { lat: -21.1, lon: 55.5, entity: 'Reunion Is.', cont: 'AF' }],
    ['V5', { lat: -22.6, lon: 17.1, entity: 'Namibia', cont: 'AF' }],
    ['A2', { lat: -24.6, lon: 25.9, entity: 'Botswana', cont: 'AF' }],

    // Single-letter fallbacks
    ['G', { lat: 52.4, lon: -1.5, entity: 'England', cont: 'EU' }],
    ['M', { lat: 52.4, lon: -1.5, entity: 'England', cont: 'EU' }],
    ['F', { lat: 46.6, lon: 2.2, entity: 'France', cont: 'EU' }],
    ['I', { lat: 41.9, lon: 12.5, entity: 'Italy', cont: 'EU' }],
    ['W', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['K', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['N', { lat: 39.0, lon: -95.0, entity: 'USA', cont: 'NA' }],
    ['R', { lat: 55.8, lon: 37.6, entity: 'Russia', cont: 'EU' }],
    ['U', { lat: 55.8, lon: 37.6, entity: 'Russia', cont: 'EU' }],
]

// Build Map for fast longest-prefix lookup (3 -> 2 -> 1 chars)
const PREFIX_MAP = new Map(PREFIX_DB)

// Canonical CQ Zone (1..40) lookup by entity name + US/Canada call-area digit
const ENTITY_CQ_ZONE = {
    'Alaska': 1, 'Hawaii': 31, 'Puerto Rico': 8, 'US Virgin Is.': 8,
    'Canary Is.': 33, 'Ceuta & Melilla': 33, 'Balearic Is.': 14, 'Madeira Is.': 33, 'Azores': 14,
    'Asiatic Russia': 17, 'Kaliningrad': 15, 'Aland Is.': 15, 'Crete': 20, 'Sicily': 15, 'Sardinia': 15,
    'England': 14, 'Scotland': 14, 'Wales': 14, 'N. Ireland': 14, 'Isle of Man': 14, 'Jersey': 14, 'Guernsey': 14,
    'Caribbean': 8, 'Turks & Caicos': 8, 'Bermuda': 5, 'Cayman Is.': 8,
    'Curacao': 9, 'Bonaire': 9, 'Aruba': 9, 'Costa Rica': 7, 'Panama': 7, 'Nicaragua': 7,
    'Dominican Rep.': 8, 'Cuba': 8, 'Martinique': 8, 'Guadeloupe': 8, 'Barbados': 8, 'Jamaica': 8, 'Bahamas': 8,
    'USA (NE)': 5, 'USA (NY/NJ)': 5, 'USA (Mid-Atl)': 5, 'USA (SE)': 5,
    'USA (South)': 4, 'USA (OH/MI)': 4, 'USA (Midwest)': 4, 'USA (Central)': 4,
    'USA (CA)': 3, 'USA (NW)': 3, 'USA': 4,
    'Canada (NS)': 5, 'Canada (QC)': 5, 'Canada (ON)': 4, 'Canada (MB)': 4, 'Canada (SK)': 4, 'Canada (AB)': 4, 'Canada (BC)': 3, 'Canada (NL)': 5, 'Canada': 5,
    'Mexico': 6, 'Greenland': 40,
    'Germany': 14, 'Spain': 14, 'Portugal': 14, 'Ireland': 14, 'France': 14, 'Netherlands': 14, 'Belgium': 14, 'Luxembourg': 14, 'Switzerland': 14,
    'Austria': 15, 'Czech Rep.': 15, 'Slovakia': 15, 'Poland': 15, 'Hungary': 15, 'Denmark': 14,
    'Sweden': 14, 'Norway': 14, 'Finland': 15, 'Iceland': 40,
    'Estonia': 15, 'Latvia': 15, 'Lithuania': 15, 'Belarus': 16, 'Ukraine': 16, 'European Russia': 16, 'Russia': 16,
    'Croatia': 15, 'Slovenia': 15, 'Serbia': 15, 'Bosnia-Herz.': 15, 'N. Macedonia': 15, 'Montenegro': 15,
    'Romania': 20, 'Bulgaria': 20, 'Greece': 20, 'Malta': 15, 'Moldova': 16, 'Monaco': 14, 'Italy': 15,
    'Japan': 25, 'South Korea': 25, 'Taiwan': 24, 'China': 24, 'Hong Kong': 24,
    'India': 22, 'Thailand': 26, 'Singapore': 28, 'Malaysia': 28, 'Kazakhstan': 17,
    'Israel': 20, 'Cyprus': 20, 'Turkey': 20, 'UAE': 21, 'Qatar': 21, 'Bahrain': 21, 'Saudi Arabia': 21, 'Mongolia': 23, 'Georgia': 21,
    'Australia': 30, 'New Zealand': 32, 'Indonesia': 28, 'Philippines': 27, 'Fiji': 32, 'New Caledonia': 32, 'French Polynesia': 32, 'Guam': 27,
    'Brazil': 11, 'Argentina': 13, 'Chile': 12, 'Uruguay': 13, 'Colombia': 9, 'Venezuela': 9, 'Peru': 10, 'Ecuador': 10, 'Bolivia': 10, 'Paraguay': 11, 'French Guiana': 9,
    'South Africa': 38, 'Morocco': 33, 'Tunisia': 33, 'Algeria': 33, 'Egypt': 34, 'Kenya': 37, 'Tanzania': 37,
    'Nigeria': 35, 'Ghana': 35, 'Senegal': 35, 'Cape Verde': 35, 'Mauritius': 39, 'Rodrigues Is.': 39, 'Reunion Is.': 39, 'Namibia': 38, 'Botswana': 38,
}

function resolveZoneAndDxcc(cleanCall, hit) {
    let zone = ENTITY_CQ_ZONE[hit.entity] || 14
    let dxcc = hit.entity
    if (hit.entity.startsWith('USA')) {
        dxcc = 'United States'
        if (hit.entity === 'USA') {
            const m = cleanCall.match(/(\d)/)
            const d = m ? m[1] : '4'
            if (d === '6' || d === '7') zone = 3
            else if (d === '1' || d === '2' || d === '3' || d === '4') zone = 5
            else zone = 4
        }
    } else if (hit.entity.startsWith('Canada')) {
        dxcc = 'Canada'
        if (hit.entity === 'Canada') {
            const m = cleanCall.match(/(\d)/)
            const d = m ? m[1] : '3'
            if (d === '7') zone = 3
            else if (d === '1' || d === '2' || d === '9') zone = 5
            else zone = 4
        }
    } else if (hit.entity === 'Asiatic Russia') {
        const m = cleanCall.match(/(\d)/)
        if (m && m[1] === '0') zone = 19
    }
    return { ...hit, dxcc, zone }
}

export function lookupCallGeo(callsign) {
    if (!callsign) return null
    let clean = String(callsign).toUpperCase().trim()
    clean = clean.replace(/\/(QRP|MM|AM|M|P)$/, '')
    if (clean.includes('/')) {
        const parts = clean.split('/').filter(Boolean)
        if (parts.length >= 2) {
            clean = parts[0].length <= parts[1].length ? parts[0] : parts[1]
        }
    }
    for (let len = Math.min(3, clean.length); len >= 1; len--) {
        const hit = PREFIX_MAP.get(clean.slice(0, len))
        if (hit) return resolveZoneAndDxcc(clean, hit)
    }
    return { lat: 48.0, lon: 10.0, entity: 'Unknown DX', dxcc: 'Unknown DX', cont: 'EU', zone: 14 }
}

export function lookupCqZone(callsign) {
    const geo = lookupCallGeo(callsign)
    return geo ? geo.zone : 14
}

export function extractWpxPrefix(Call) {
    if (!Call) return ''
    let call = String(Call).toUpperCase().trim()
    let dig = ''
    call = call.replace(/\/QRP$/, '')
    call = call.replace(/\/MM$/, '')
    call = call.replace(/\/M$/, '')
    call = call.replace(/\/P$/, '')
    call = call.replace(/^\//, '')
    call = call.replace(/\/$/, '')

    if (call.length < 2) return ''
    const s1 = call.replace(/\/.*$/, '')
    const s2 = call.replace(/^.*\//, '')
    if (/^\d$/.test(s1)) {
        call = s2
        dig = s1
    } else if (/^\d$/.test(s2)) {
        call = s1
        dig = s2
    } else if (s1.length <= s2.length) {
        call = s1
    } else {
        call = s2
    }
    if (call.indexOf('/') >= 0) return ''

    call = call.replace(/([^\d]+)$/, (match, p1, offset) => {
        const keepLength = Math.max(2, offset)
        return call.substring(offset, keepLength)
    })

    if (!/\d$/.test(call)) {
        call += '0'
    }
    if (dig.length > 0) {
        call = call.slice(0, -1) + dig[0]
    }
    return call.slice(0, 5)
}

const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

export function calcGreatCircle(lat1, lon1, lat2, lon2, steps = 48) {
    const phi1 = lat1 * DEG2RAD
    const lam1 = lon1 * DEG2RAD
    const phi2 = lat2 * DEG2RAD
    const lam2 = lon2 * DEG2RAD

    const dPhi = phi2 - phi1
    const dLam = lam2 - lam1
    const a = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)))
    const distanceKm = Math.round(6371 * c)

    const y = Math.sin(dLam) * Math.cos(phi2)
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLam)
    const bearingDeg = Math.round(((Math.atan2(y, x) * RAD2DEG) + 360) % 360)

    const pathPoints = []
    if (c < 1e-5) {
        pathPoints.push({ lat: lat1, lon: lon1 }, { lat: lat2, lon: lon2 })
    } else {
        const sinC = Math.sin(c)
        for (let i = 0; i <= steps; i++) {
            const f = i / steps
            const A = Math.sin((1 - f) * c) / sinC
            const B = Math.sin(f * c) / sinC
            const px = A * Math.cos(phi1) * Math.cos(lam1) + B * Math.cos(phi2) * Math.cos(lam2)
            const py = A * Math.cos(phi1) * Math.sin(lam1) + B * Math.cos(phi2) * Math.sin(lam2)
            const pz = A * Math.sin(phi1) + B * Math.sin(phi2)
            const lat = Math.atan2(pz, Math.sqrt(px * px + py * py)) * RAD2DEG
            const lon = Math.atan2(py, px) * RAD2DEG
            pathPoints.push({ lat, lon })
        }
    }

    return { bearingDeg, distanceKm, pathPoints }
}

export function calcSolarPosition(date = new Date()) {
    // Accurate-enough solar declination and subsolar longitude for Gray Line map
    const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0)
    const dayOfYear = (date.getTime() - startOfYear) / 86400000
    const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (date.getUTCHours() - 12) / 24)

    // Declination (Spencer's formula)
    const declRad =
        0.006918
        - 0.399912 * Math.cos(gamma)
        + 0.070257 * Math.sin(gamma)
        - 0.006758 * Math.cos(2 * gamma)
        + 0.000907 * Math.sin(2 * gamma)
        - 0.002697 * Math.cos(3 * gamma)
        + 0.001480 * Math.sin(3 * gamma)

    // Equation of time (minutes)
    const eqTimeMin = 229.18 * (
        0.000075
        + 0.001868 * Math.cos(gamma)
        - 0.032077 * Math.sin(gamma)
        - 0.014615 * Math.cos(2 * gamma)
        - 0.040849 * Math.sin(2 * gamma)
    )

    const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60
    let subsolarLon = 180 - (utcMinutes + eqTimeMin) * 0.25
    while (subsolarLon > 180) subsolarLon -= 360
    while (subsolarLon < -180) subsolarLon += 360

    return {
        subsolarLat: declRad * RAD2DEG,
        subsolarLon,
        declRad,
        subsolarLonRad: subsolarLon * DEG2RAD,
    }
}

export function solarElevationDeg(latDeg, lonDeg, solar) {
    const phi = latDeg * DEG2RAD
    const hourAngle = (lonDeg * DEG2RAD) - solar.subsolarLonRad
    const sinElev = Math.sin(phi) * Math.sin(solar.declRad)
        + Math.cos(phi) * Math.cos(solar.declRad) * Math.cos(hourAngle)
    return Math.asin(Math.max(-1, Math.min(1, sinElev))) * RAD2DEG
}

// Compact equirectangular world landmass polygons [lon, lat]
export const WORLD_POLYGONS = [
    // North America
    [
        [-168, 66], [-162, 70], [-140, 70], [-125, 70], [-110, 68], [-95, 68], [-82, 63],
        [-78, 53], [-64, 60], [-55, 52], [-60, 46], [-67, 45], [-70, 42], [-75, 35],
        [-81, 31], [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-97, 19], [-88, 21],
        [-84, 10], [-78, 8], [-83, 9], [-92, 14], [-105, 20], [-110, 24], [-117, 32],
        [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-162, 55], [-166, 60], [-168, 66]
    ],
    // Greenland
    [
        [-52, 60], [-42, 60], [-32, 68], [-18, 76], [-22, 82], [-45, 83], [-68, 77], [-56, 68], [-52, 60]
    ],
    // Cuba
    [
        [-84, 22], [-75, 20], [-76, 21], [-83, 23], [-84, 22]
    ],
    // South America
    [
        [-78, 9], [-72, 12], [-62, 10], [-50, 1], [-35, -6], [-38, -14], [-41, -22],
        [-48, -26], [-54, -34], [-62, -39], [-66, -45], [-68, -54], [-73, -53],
        [-74, -42], [-71, -30], [-71, -18], [-81, -5], [-79, 2], [-78, 9]
    ],
    // Europe (Mainland)
    [
        [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [10, 57], [12, 56],
        [18, 55], [22, 56], [28, 60], [22, 64], [18, 69], [28, 71], [40, 67], [58, 69],
        [60, 56], [48, 46], [40, 44], [30, 46], [28, 41], [23, 38], [20, 40], [16, 44],
        [13, 45], [16, 40], [12, 42], [7, 44], [3, 42], [-5, 36], [-9, 37]
    ],
    // Scandinavia West (Norway/Sweden detail)
    [
        [5, 60], [10, 64], [18, 69], [28, 71], [24, 66], [20, 60], [16, 56], [12, 56], [10, 59], [5, 60]
    ],
    // UK & Ireland
    [
        [-5, 50], [1, 51], [1, 53], [-2, 56], [-3, 58], [-6, 58], [-5, 54], [-5, 50]
    ],
    [
        [-10, 52], [-6, 52], [-6, 55], [-9, 55], [-10, 52]
    ],
    // Iceland
    [
        [-24, 64], [-14, 64], [-14, 66], [-23, 66], [-24, 64]
    ],
    // Africa
    [
        [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [25, 32], [33, 31],
        [43, 12], [51, 11], [41, -2], [40, -15], [35, -24], [28, -33], [18, -34],
        [14, -22], [12, -12], [9, 4], [2, 6], [-8, 5], [-16, 11], [-17, 15]
    ],
    // Madagascar
    [
        [44, -25], [47, -25], [50, -13], [47, -15], [44, -25]
    ],
    // Asia
    [
        [27, 41], [42, 41], [48, 46], [60, 56], [60, 69], [75, 72], [105, 77],
        [135, 72], [170, 66], [162, 60], [156, 51], [141, 53], [135, 44], [129, 35],
        [126, 38], [122, 40], [120, 35], [122, 31], [118, 24], [108, 20], [109, 12],
        [103, 1], [98, 8], [96, 16], [89, 22], [80, 13], [77, 8], [72, 21],
        [67, 25], [56, 26], [59, 22], [53, 16], [44, 13], [35, 29], [36, 37], [27, 41]
    ],
    // Japan
    [
        [130, 31], [132, 33], [137, 35], [141, 36], [141, 41], [145, 44], [141, 45], [139, 40], [135, 35], [130, 33], [130, 31]
    ],
    // Philippines
    [
        [120, 18], [122, 18], [126, 7], [122, 7], [120, 14], [120, 18]
    ],
    // Indonesia (Sumatra, Java, Borneo, New Guinea)
    [
        [95, 5], [105, -6], [103, -6], [95, 3], [95, 5]
    ],
    [
        [106, -6], [114, -8], [114, -7], [106, -6]
    ],
    [
        [109, 2], [118, 6], [118, -3], [111, -3], [109, 2]
    ],
    [
        [132, -2], [141, -3], [150, -10], [142, -9], [135, -5], [132, -2]
    ],
    // Australia
    [
        [114, -22], [122, -17], [131, -12], [136, -12], [142, -11], [146, -18],
        [153, -27], [150, -37], [141, -38], [135, -34], [129, -32], [115, -34], [113, -26], [114, -22]
    ],
    // Tasmania
    [
        [145, -41], [148, -41], [147, -43], [145, -43], [145, -41]
    ],
    // New Zealand
    [
        [173, -35], [178, -38], [175, -41], [173, -38], [173, -35]
    ],
    [
        [167, -46], [171, -44], [174, -41], [171, -42], [167, -46]
    ],
    // Antarctica (edge)
    [
        [-180, -72], [-120, -73], [-60, -64], [-40, -72], [0, -70], [60, -67], [120, -66], [170, -71], [180, -72], [180, -89], [-180, -89], [-180, -72]
    ],
]
