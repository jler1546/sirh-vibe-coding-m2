// Lunettes, chapeaux, boucles d’oreilles et accessoires de cou.
export const accessoryOptions = [];

{
  // Illustrations indépendantes de la maquette, sur la grille d’avatar 200 × 200.
  const stroke = (path, color, width) =>
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const circle = (x, y, radius, color) =>
    `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;

  const popGlasses = ({ accent = '#7458C2' } = {}) => {
    const warm = '#E95E57';
    const cool = '#1C8C98';
    return stroke('M70 92L61 89M128 92L139 89M95 92Q100 88 104 92', accent, 3.2)
      + `<path d="M75 86C80 84 89 84 94 87Q97 89 95 94L88 103Q84 108 80 103L73 93Q70 88 75 86Z" fill="#FFF2DE" fill-opacity=".26" stroke="${warm}" stroke-width="3.6"/>`
      + `<circle cx="116" cy="94" r="11.5" fill="#C5F8F1" fill-opacity=".22" stroke="${cool}" stroke-width="3.6"/>`
      + stroke('M76 90L82 89M109 90L113 87', '#FFF7EB', 1.7)
      + circle(70, 91, 1.5, '#F7DA73')
      + circle(129, 91, 1.5, '#F7DA73');
  };

  const orbitHeadband = ({ accent = '#6550AB' } = {}) =>
    stroke('M62 65C77 43 123 43 138 65', '#352942', 5.4)
    + stroke('M62 64C77 42 123 42 138 64', accent, 3.2)
    + stroke('M77 50Q79 40 72 26M123 50Q120 40 126 27', '#483450', 3.2)
    + circle(71, 24, 8.6, '#EC9A8C')
    + '<path d="M61 29C56 29 62 24 68 21C75 17 83 16 84 18C87 22 70 30 61 29Z" fill="none" stroke="#F6D875" stroke-width="2.1"/>'
    + circle(69, 20, 1.5, '#FFD9BD')
    + '<path d="M130 16C124 21 128 30 136 29C132 35 121 34 119 27C116 20 123 14 130 16Z" fill="#F9D974" stroke="#A97147" stroke-width="1.2"/>'
    + '<path d="M142 18L143.6 21.8L147.2 23L143.7 24.4L142 28L140.6 24.3L137 23L140.7 21.5Z" fill="#95DDD0"/>';

  const cometClip = ({ accent = '#7262BD' } = {}) =>
    `<g transform="rotate(-16 124 67)">
      <path d="M108 66L128 64L126 73L108 71Q104 69 108 66Z" fill="${accent}" stroke="#322641" stroke-width="1.2"/>
      <path d="M106 68L125 66" fill="none" stroke="#BDF0E4" stroke-width="2" stroke-linecap="round"/>
      <path d="M109 73L122 70" fill="none" stroke="#EE9BBF" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M130 56L132.8 62.3L139.6 63L134.4 67.4L135.9 74L130 70.5L124.1 74L125.6 67.4L120.4 63L127.2 62.3Z" fill="#F9D675" stroke="#875B3F" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="129" cy="64.5" r="1.8" fill="#FFF5C9"/>
    </g>`;

  const cherryEarrings = () => {
    const bunch = (x) => circle(x, 105, 2.5, '#F7CA68')
      + stroke(`M${x} 107Q${x - 4} 111 ${x - 4} 118M${x} 107Q${x + 4} 111 ${x + 3} 117`, '#327D5B', 1.9)
      + `<path d="M${x} 109Q${x + 2} 103 ${x + 7} 106Q${x + 6} 111 ${x} 109Z" fill="#70B47F"/>`
      + circle(x - 4, 119, 4.3, '#C73C55')
      + circle(x + 3, 118, 4.3, '#EB6261')
      + circle(x - 5.3, 117.5, 1.15, '#FBB6AB')
      + circle(x + 1.9, 116.7, 1.15, '#FFD0BD');
    return bunch(62) + bunch(138);
  };

  const accessoryConcepts = [
    { id: 'lunettes-pop', slot: 'glasses', draw: popGlasses },
    { id: 'antennes-orbite', slot: 'hat', draw: orbitHeadband },
    { id: 'pince-comete', slot: 'clip', draw: cometClip },
    { id: 'boucles-cerises', slot: 'earrings', draw: cherryEarrings },
  ];

  accessoryOptions.push(...accessoryConcepts.map(option => ({ ...option, slot: option.slot === 'clip' ? 'hat' : option.slot })));
}

{
  // Accessoires du catalogue de maquette. Les coordonnées suivent le portrait 200 × 200.
  const INK = '#32263E';
  const path = (d, fill, rest = '') => `<path d="${d}" fill="${fill}" ${rest}/>`;
  const line = (d, stroke, width) => path(d, 'none', `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
  const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
  const mirror = svg => `<g transform="translate(200 0) scale(-1 1)">${svg}</g>`;

  const hexagonalGlasses = ({ frame = '#90664A' } = {}) => {
    const leftLens = 'M77 84H90L96 94L90 104H77L71 94Z';
    const rim = path(leftLens, '#D7F0EA', 'fill-opacity=".18"')
      + line(leftLens + 'M71 92L62 89', frame, 2.2)
      + line('M77 84H84', '#D6AF63', 1.65)
      + line('M76 90L79 87', '#FFF6E0', 1.5);
    return rim + mirror(rim) + line('M95 93Q100 88.5 105 93', frame, 2.15);
  };

  const flameGlasses = ({ frame = '#6C354F' } = {}) => {
    const leftLens = 'M69 94C69 89 73 87 76 86Q73 82 73 77Q76 82 81 83Q84 82 83 77Q86 82 90 84Q95 86 96 92C98 99 92 104 84 104C76 104 69 100 69 94Z';
    const flames = path(leftLens, '#F48664', 'stroke="#A34248" stroke-width="1.25"')
      + path('M82 103Q72 100 73 94Q74 91 79 87Q79 90 83 91Q88 88 88 86Q96 88 95 95Q93 102 82 103Z', '#FFD679')
      + path('M76 95Q79 89 86 90Q93 91 92 97Q87 105 79 101Q76 99 76 95Z', frame)
      + line('M79 94Q81 92 84 92', '#FCE1CF', 1.5);
    return line('M70 94L61 91M130 94L139 91M96 94Q100 91 104 94', frame, 2.6)
      + flames + mirror(flames);
  };

  const featherHat = ({ hat = '#3F5C68' } = {}) =>
    `<g transform="rotate(13 127 48)">
      ${path('M129 54C138 45 131 26 143 16C150 29 141 44 131 57Z', '#E69878')}
      ${path('M131 54C140 44 146 36 157 39C152 49 143 51 135 56Z', '#E8C06E')}
      ${line('M131 56Q141 42 143 28', '#9E5754', 1.55)}
      ${path('M110 57L112 47Q117 39 134 42Q142 45 140 57Z', hat, `stroke="${INK}" stroke-width="1.1"`)}
      ${path('M108 54Q123 56 142 52L142 57Q130 63 108 59Z', '#CF9F61')}
      ${path('M106 58Q122 62 142 54Q148 56 145 59Q122 67 106 61Z', hat, `stroke="${INK}" stroke-width="1.2"`)}
      ${circle(135, 56, 2.1, '#FFE0A4')}
    </g>`;

  const jellyfishHat = ({ hat = '#9F7BC8' } = {}) =>
    line('M62 65C52 79 67 89 53 102M66 70C64 81 68 87 60 92M138 65C148 79 132 89 147 102M134 70C136 81 132 87 140 92', '#8A5EAD', 3.2)
    + line('M56 77C55 85 60 93 51 108M144 77C145 85 140 93 149 108', '#AE73A4', 2)
    + path('M57 63C57 42 75 29 100 29C125 29 143 42 143 63Q141 72 132 67Q124 77 115 69Q107 78 100 71Q92 78 85 69Q76 77 68 67Q60 72 57 63Z', hat, `stroke="${INK}" stroke-opacity=".46" stroke-width="1.9"`)
    + line('M66 52Q76 36 95 36', '#FBE2E8', 3.2)
    + line('M70 63Q100 73 130 63', '#D7B5D9', 2.2)
    + circle(118, 45, 2.3, '#FFF0DE')
    + circle(128, 50, 1.6, '#FFF0DE');

  const craneEarrings = () => {
    const fold = circle(63, 105, 2.2, '#E7B758')
      + line('M63 107V114', '#A66F43', 1.3)
      + path('M63 114L60 108L66 118L73 113L69 120L61 124L54 116L60 119Z', '#FAE1AC', 'stroke="#8D654C" stroke-width=".8" stroke-linejoin="round"')
      + path('M60 119L63 114L66 118L62 122Z', '#E1AF62')
      + path('M62 122L66 118L73 113L69 120Z', '#BA785B');
    return fold + mirror(fold);
  };

  const cassetteEarrings = () => {
    const pendant = (x, angle, enamel) =>
      circle(x, 105, 2.15, '#E4BB7B')
      + line(`M${x} 107V113`, '#B88F60', 1.3)
      + `<g transform="rotate(${angle} ${x} 119)">
        <rect x="${x - 8}" y="112" width="16" height="12" rx="2.1" fill="${enamel}" stroke="${INK}" stroke-width="1.2"/>
        <rect x="${x - 5.5}" y="114" width="11" height="5" rx="1.1" fill="#F6DBC4"/>
        ${circle(x - 2.7, 116.4, 1.3, INK)}
        ${circle(x + 2.7, 116.4, 1.3, INK)}
        ${line(`M${x - 3} 122H${x + 3}`, INK, .9)}
      </g>`;
    return pendant(63, 11, '#DD718F') + pendant(137, -11, '#66B9BB');
  };

  const boloTie = ({ neck = '#B45F4D' } = {}) =>
    line('M86 147Q97 154 100 163Q96 174 95 187M114 147Q103 154 100 163Q104 174 105 187', '#433043', 2.2)
    + line('M95 186L94 190M105 186L106 190', '#E4B66F', 2.2)
    + path('M100 155L107 162L100 170L93 162Z', '#E2B77B', `stroke="${INK}" stroke-width="1.25" stroke-linejoin="round"`)
    + path('M100 158L104 162L100 167L96 162Z', neck)
    + circle(99.1, 161, 1.1, '#FFE4B0');

  const neckHeadphones = ({ neck = '#44858A' } = {}) => {
    const leftPad = `<g transform="rotate(-20 75 167)">
      <rect x="68" y="156" width="14" height="23" rx="5.6" fill="${neck}" stroke="${INK}" stroke-width="1.7"/>
      <rect x="76.5" y="158" width="6" height="19" rx="2.7" fill="#473B50"/>
      ${line('M71 163V169', '#BEE2D7', 1.65)}
    </g>`;
    return line('M67 154Q62 174 81 182Q100 190 119 182Q138 174 133 154', INK, 5)
      + line('M68 154Q64 172 82 180Q100 188 118 180Q136 172 132 154', neck, 2.4)
      + leftPad + mirror(leftPad);
  };

  const accessoryVariety = [
    { id: 'hexagonales', slot: 'glasses', draw: hexagonalGlasses },
    { id: 'flammes', slot: 'glasses', draw: flameGlasses },
    { id: 'bibi-plume', slot: 'hat', draw: featherHat },
    { id: 'chapeau-meduse', slot: 'hat', covers: true, draw: jellyfishHat },
    { id: 'boucles-origami', slot: 'earrings', draw: craneEarrings },
    { id: 'boucles-cassettes', slot: 'earrings', draw: cassetteEarrings },
    { id: 'bolo-argile', slot: 'neck', draw: boloTie },
    { id: 'casque-au-cou', slot: 'neck', draw: neckHeadphones },
  ];

  accessoryOptions.push(...accessoryVariety);
}

{
  // Illustrations de maquette sur la grille native du Studio avatar.
  const P = (d, fill, options = '') => `<path d="${d}" fill="${fill}" ${options}/>`;
  const S = (d, stroke, width, options = '') =>
    P(d, 'none', `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${options}`);
  const C = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
  const mirrored = svg => svg + `<g transform="translate(200 0) scale(-1 1)">${svg}</g>`;

  const amberLenses = ({ frame = '#8D614E' } = {}) => {
    const leftLens = 'M73 87Q85 83 96 88L94 99Q92 106 84 106Q75 105 74 99Z';
    return S('M73 91L62 88M127 91L138 88M95 92Q100 88.5 105 92', frame, 2)
      + mirrored(P(leftLens, '#E2A46B', 'fill-opacity=".26"')
        + S(leftLens, '#965E45', 1.2, 'opacity=".85"')
        + S('M77 91L83 88.8M77.4 94.2L82.1 92.4', '#FFF1CE', 1.5, 'opacity=".9"')
        + C(73.5, 91.2, 1.55, '#DAB07D'));
  };

  const dottedVeil = ({ hat = '#3F3047' } = {}) => {
    const fabric = 'M124 44Q144 41 156 66Q157 79 151 87Q133 81 110 75Q112 53 124 44Z';
    const dots = [[120, 60], [131, 56], [142, 59], [126, 67], [136, 65], [147, 68], [120, 72], [133, 74], [143, 77], [151, 77]];
    return P(fabric, hat, 'fill-opacity=".23"')
      + S(fabric, hat, 1.2, 'opacity=".72"')
      + S('M118 52Q131 69 151 87M126 45Q137 65 156 71M140 47Q137 62 126 78M150 56Q145 72 140 82', hat, .7, 'opacity=".42"')
      + dots.map(([x, y]) => C(x, y, .95, '#34283E')).join('')
      + P('M123 49Q114 36 123 31Q128 30 134 39Q139 31 147 36Q152 43 139 49Z', hat, 'stroke="#35283F" stroke-width="1.25"')
      + S('M122 37Q128 40 132 45M144 38Q140 40 136 45', '#DCB4B1', 1.2)
      + C(134, 45, 2.45, '#E7B486');
  };

  const cloudEarmuffs = ({ hat = '#69648E' } = {}) => {
    const cloud = P('M52 105Q44 104 45 97Q43 90 50 87Q51 78 59 81Q66 79 69 87Q75 90 71 96Q70 104 64 105Z', '#EAF0F8', 'stroke="#77708F" stroke-width="1.55"')
      + P('M47 98Q53 100 59 97Q66 100 70 95Q70 103 64 105H52Q47 103 47 98Z', '#C9D4EB')
      + S('M50 92Q51 88 55 88M58 84Q62 83 64 88', '#FFFFFF', 1.65)
      + C(66, 94, 1.45, '#E6A7BD');
    return S('M55 90C55 53 75 29 100 29C125 29 145 53 145 90', '#392C49', 6.2)
      + S('M55 90C55 53 75 29 100 29C125 29 145 53 145 90', hat, 4)
      + S('M83 33Q100 25 116 33', '#EDCDE2', 1.35)
      + mirrored(cloud);
  };

  const ceramicEarrings = () => {
    const left = C(63, 105, 2.15, '#E7B579')
      + S('M63 107Q59 108 59 114', '#A16C55', 1.3)
      + P('M59 111Q66 111 67 118Q67 125 61 127Q54 128 53 121Q52 115 59 111Z', '#D6EBE3', 'stroke="#37787B" stroke-width="1.1"')
      + S('M55.2 121Q57 115 64.5 115M57.6 125Q63 122 65.2 118', '#3E8D8E', 1.15)
      + C(62, 120, 1.4, '#EB997F');
    const right = C(137, 105, 2.15, '#E7B579')
      + S('M137 107Q142 109 141 116', '#A16C55', 1.3)
      + P('M142 112Q149 113 149 120Q147 126 141 127Q135 127 134 121Q134 115 142 112Z', '#F3B292', 'stroke="#9A5A57" stroke-width="1.1"')
      + S('M135.5 120Q142 114 147.1 118M138 124Q144 124 147 121', '#FFF1D6', 1.3)
      + C(143, 120.5, 1.25, '#40888A');
    return left + right;
  };

  const lightningStuds = () => mirrored(
    P('M64 99L58 107H62L60 114L68 105H64L67 99Z', '#F1C46A', 'stroke="#865B49" stroke-width="1.05" stroke-linejoin="round"')
    + S('M63 102L61 105', '#FFF3C8', 1.04)
  );

  const herbariumLocket = ({ neck = '#586B60' } = {}) =>
    S('M86 147Q96 156 100 160Q104 156 114 147', neck, 2.4)
    + S('M100 158.5V162', '#956949', 2)
    + `<ellipse cx="100" cy="173" rx="8.5" ry="11" fill="#F8D38F" stroke="#68514D" stroke-width="1.2"/>
    <ellipse cx="100" cy="173" rx="6.6" ry="9.15" fill="#E0EAC5"/>`
    + S('M101.5 179Q100 171 97.4 167.3', '#3E725D', 1.12)
    + P('M99 171.4Q95.5 171.3 95.1 167Q99 167.1 99 171.4ZM100 173.6Q99.4 169 103.5 167.3Q104.3 171.6 100 173.6ZM101 176.5Q98.6 177.1 96.6 173.9Q99.8 173.4 101 176.5Z', '#60966C')
    + C(103.7, 173.5, 1.3, '#D88D7D')
    + S('M95.4 169Q96.4 165.8 98.4 165.3', '#FFF5D4', 1);

  const accessorySeriesThree = [
    { id: 'verres-ambre', slot: 'glasses', draw: amberLenses },
    { id: 'voilette-pois', slot: 'hat', draw: dottedVeil },
    { id: 'cache-oreilles-nuage', slot: 'hat', draw: cloudEarmuffs },
    { id: 'boucles-ceramique', slot: 'earrings', draw: ceramicEarrings },
    { id: 'puces-eclairs', slot: 'earrings', draw: lightningStuds },
    { id: 'medaillon-herbier', slot: 'neck', draw: herbariumLocket },
  ];

  accessoryOptions.push(...accessorySeriesThree);
}

{
  // Accessoires de maquette dessinés sur les calques du portrait 200 × 200.
  const INK = '#32263A';
  const P = (d, fill, options = '') => `<path d="${d}" fill="${fill}" ${options}/>`;
  const S = (d, stroke, width, options = '') => P(d, 'none',
    `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${options}`);
  const C = (cx, cy, r, fill, options = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${options}/>`;
  const E = (cx, cy, rx, ry, fill, options = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${options}/>`;
  const R = (x, y, width, height, rx, fill, options = '') =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}" ${options}/>`;
  const both = svg => svg + `<g transform="translate(200 0) scale(-1 1)">${svg}</g>`;

  const monocle = ({ frame = '#B78850' } = {}) =>
    S('M128 94C144 100 149 124 136 136C132 139 126 140 123 143', '#A57C56', 1.6, 'stroke-dasharray="1.5 2.2"')
    + C(116.5, 94.5, 11.6, '#FAE4AF', 'fill-opacity=".13"')
    + C(116.5, 94.5, 11.6, 'none', `stroke="${frame}" stroke-width="2.6"`)
    + S('M108.7 92Q110 88 114 87M123 101L125.7 98.2', '#F6DFB7', 1.55)
    + C(128, 95, 2.1, '#CA9C61')
    + C(123, 143, 1.5, '#E2B779');

  const workshopGlasses = ({ frame = '#3A8183' } = {}) => {
    const leftLens = 'M67 87L76 83L94 84Q98 88 97 96Q96 105 85 107Q76 107 71 102Z';
    const sideShield = 'M67 87L62 89L63 97L70 101Z';
    return S('M96.5 92Q100 88.5 103.5 92', frame, 2.8)
      + both(P(sideShield, '#8CBDB1', 'stroke="#467A7E" stroke-width="1.1"')
        + P(leftLens, '#ADF3DF', 'fill-opacity=".27"')
        + S(leftLens, frame, 2.6)
        + S('M73 87L82 85.7M76 90L82 89', '#EAF4D9', 1.6)
        + C(68.9, 91, 1.7, '#CDE8D2'));
  };

  const butterflyMask = ({ frame = '#865B9A' } = {}) => {
    const wing = 'M97 93C95 86 82 78 67 74Q64 84 70 95Q66 102 73 107C82 112 89 105 97 96Z';
    const eye = 'M75 93Q81 85 91 93Q85 100 75 93Z';
    return S('M66 81L59 88M134 81L141 88', INK, 1.7)
      + both(P(wing + eye, frame, `fill-rule="evenodd" stroke="${INK}" stroke-width="1.35" stroke-linejoin="round"`)
        + S('M68 77Q76 85 84 87M71.8 100Q75 104 80.4 103', '#F6B27E', 1.45)
        + C(72.5, 83.8, 1.68, '#F5D99A')
        + C(77.8, 103.5, 1.25, '#F5D99A'))
      + P('M100 88L103 93L100 99L97 93Z', '#E9B76A', 'stroke="#62435B" stroke-width="1"');
  };

  const twistHeadband = ({ hat = '#477F76' } = {}) =>
    P('M59 66Q85 48 137 60L142 71Q102 61 60 78Z', hat, `stroke="${INK}" stroke-opacity=".62" stroke-width="1.5"`)
    + S('M63 69Q92 52 136 63M67 72Q110 58 137 67', '#C9DFB8', 1.35, 'opacity=".68"')
    + P('M121 61Q130 52 138 55Q144 59 141 66Q141 73 133 75Q127 73 123 69Z', hat, 'stroke="#3B4651" stroke-width="1.4"')
    + S('M126 61Q132 60 138 65M127 65Q130 69 136 70', '#DCDBB4', 1.55, 'opacity=".73"')
    + S('M142 62Q147 64 149 69', '#3B4651', 1.45);

  const pilotCap = ({ hat = '#98634B' } = {}) => {
    const visor = R(66, 50, 29, 17, 7, '#F2BE81', `stroke="${INK}" stroke-width="1.25"`)
      + R(69, 53, 23, 11, 5, '#506A79')
      + S('M73 57L80 55M73 60L77 59', '#D6EBDF', 1.3, 'opacity=".82"');
    return P('M58 67C57 45 76 31 100 31C124 31 143 45 142 67L138 91L129 100L125 80Q100 70 75 80L71 100L62 91Z', hat, `stroke="${INK}" stroke-width="2"`)
      + S('M64 69Q100 55 136 69M77 40Q72 44 69 50M123 40Q128 44 131 50', '#F0BA87', 1.4, 'opacity=".85"')
      + S('M61 58L66 59M134 59L139 58M95 57H105', INK, 3.2)
      + both(visor)
      + both(C(67, 87.6, 2.45, '#D7A266') + C(67, 87.5, .82, '#FFF1B6'));
  };

  const mushroomCap = ({ hat = '#B95358' } = {}) =>
    P('M51 67Q56 42 79 31Q102 20 124 34Q146 48 149 67Z', hat, `stroke="${INK}" stroke-width="1.9"`)
    + E(100, 67, 52, 11.5, '#F6D7AE', 'stroke="#82595A" stroke-width="1.6"')
    + P('M49 66Q97 55 151 66Q135 73 100 74Q65 74 49 66Z', '#EBC299')
    + E(76, 48, 7.3, 5.2, '#FFF2CF', 'transform="rotate(-27 76 48)"')
    + E(105, 37, 8.6, 4.7, '#FFF2CF')
    + E(126, 53, 6, 4, '#FFF2CF', 'transform="rotate(31 126 53)"')
    + E(99, 55, 4.1, 2.7, '#FFECC4')
    + S('M62 67L72 72M83 64L87 73M117 64L113 73M138 67L128 72', '#BC947C', 1.2);

  const discreetEarbuds = () => both(
    E(63, 97, 3.65, 4.2, '#FBF0DD', 'stroke="#8A747B" stroke-width="1.1"')
    + R(60.2, 98.9, 4, 9.9, 1.8, '#F5EBDD', 'stroke="#8A747B" stroke-width="1.02"')
    + S('M62.2 101.5V104.1', '#CABBD2', 1.15)
    + C(63.9, 95.8, .88, '#716374')
  );

  const metalEarCuffs = () =>
    S('M57 92Q61 89 65 93M56 96Q60 93 64 97M56.5 100Q60.5 97 64.5 101', '#655B79', 3.15)
    + S('M57 91.4Q61 88.4 65 92.4M56 95.4Q60 92.4 64 96.4M56.5 99.4Q60.5 96.4 64.5 100.4', '#CAEFF0', 1.5)
    + C(138, 104.5, 2.7, '#B1CBD2', 'stroke="#655B79" stroke-width="1.1"')
    + S('M138 107Q144 109 139 114Q135 115 135 111', '#B1CBD2', 1.7);

  const ginkgoEarrings = () => both(
    C(63, 105, 2.1, '#D8A75B')
    + S('M63 107Q59 110 61 115', '#996947', 1.3)
    + P('M61 114C57 114 53 116 52 120Q55 126 62 126Q69 125 71 119Q67 115 61 114Z', '#B5CE79', 'stroke="#637958" stroke-width="1.15"')
    + S('M61 115L56 121M61 115L60 124M61 115L65 123M61 115L68 120', '#66835F', .85)
  );

  const cameraPendant = ({ neck = '#775258' } = {}) =>
    S('M81 148Q92 159 99 169M118 146Q112 160 105 169', '#443747', 4.1)
    + S('M81 148Q92 159 99 169M118 146Q112 160 105 169', neck, 2.1)
    + R(89, 169, 23, 14, 3.3, '#4D4458', `stroke="${INK}" stroke-width="1.6"`)
    + R(91, 169.3, 19, 5.1, 1.7, '#CEA598')
    + R(93, 166.7, 7, 3.6, 1.35, '#685769')
    + C(101, 176.1, 4.6, '#AAC9C6', 'stroke="#2E3447" stroke-width="1.25"')
    + C(101, 176.1, 2.9, '#345870')
    + C(102.2, 175, 1.08, '#E0F5DE')
    + C(108, 172, 1, '#FFE1B2');

  const chunkyChain = ({ neck = '#C7906B' } = {}) => {
    const links = [[80, 148, 50], [85, 154, 38], [92, 159, 25], [100, 162, 0],
      [108, 159, -25], [115, 154, -38], [120, 148, -50]];
    return links.map(([x, y, angle], index) => {
      const color = index % 2 === 0 ? neck : '#DFAC83';
      const transform = `transform="rotate(${angle} ${x} ${y})"`;
      return E(x, y, 4.65, 3.3, 'none', `stroke="${INK}" stroke-width="3.15" ${transform}`)
        + E(x, y, 4.65, 3.3, 'none', `stroke="${color}" stroke-width="2.3" ${transform}`)
        + C(x + 1.7, y - 2.4, .58, '#FCE1BC');
    }).join('');
  };

  const swallowBrooch = ({ neck = '#53899B' } = {}) =>
    P('M72 165Q65 162 62 155Q68 155 73 159Q76 151 85 149Q84 157 78 161Q80 163 86 162L82 166L87 170Q81 171 76 167Q72 172 67 169Q66 166 72 165Z', neck, `stroke="${INK}" stroke-width="1.15" stroke-linejoin="round"`)
    + P('M77 161Q78 157 82 153Q80 160 77 161Z', '#F1CD9E')
    + S('M66 157Q69 158 71 160M71 168Q76 166 77 163', '#E5C49B', 1)
    + C(71, 165.8, .95, '#FFF0BA')
    + P('M68 166L64.8 167L68.3 168Z', '#E8B173');

  const accessorySeriesFour = [
    { id: 'monocle-laiton', slot: 'glasses', draw: monocle },
    { id: 'lunettes-atelier', slot: 'glasses', draw: workshopGlasses },
    { id: 'masque-papillon', slot: 'glasses', draw: butterflyMask },
    { id: 'bandeau-torsade', slot: 'hat', draw: twistHeadband },
    { id: 'casque-pilote', slot: 'hat', covers: true, draw: pilotCap },
    { id: 'chapeau-champignon', slot: 'hat', covers: true, draw: mushroomCap },
    { id: 'ecouteurs-compacts', slot: 'earrings', draw: discreetEarbuds },
    { id: 'manchettes-acier', slot: 'earrings', draw: metalEarCuffs },
    { id: 'boucles-ginkgo', slot: 'earrings', draw: ginkgoEarrings },
    { id: 'cordon-appareil-photo', slot: 'neck', draw: cameraPendant },
    { id: 'collier-maille', slot: 'neck', draw: chunkyChain },
    { id: 'broche-hirondelle', slot: 'neck', draw: swallowBrooch },
  ];

  accessoryOptions.push(...accessorySeriesFour);
}

{
  // Accessoires du Studio à essayer dans la maquette, sur sa grille de 200 × 200.
  const INK = '#32263A';
  const P = (d, fill, options = '') => `<path d="${d}" fill="${fill}" ${options}/>`;
  const S = (d, stroke, width, options = '') => P(d, 'none',
    `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${options}`);
  const C = (cx, cy, r, fill, options = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${options}/>`;
  const R = (x, y, width, height, rx, fill, options = '') =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}" ${options}/>`;
  const both = svg => svg + `<g transform="translate(200 0) scale(-1 1)">${svg}</g>`;

  const pixelGlasses = ({ frame = '#4F6386' } = {}) => {
    const left = 'M68 85H95V98H90V103H76V100H72V96H68Z';
    return S('M68 88L60 87M132 88L140 87M95 90H105', INK, 3.25)
      + both(P(left, frame, `stroke="${INK}" stroke-width="1.7"`)
        + P('M72 88H92V96H88V100H78V97H75V93H72Z', '#253347')
        + P('M75 89H83V92H80V95H77V92H75ZM84 89H88V92H84Z', '#86E2D6')
        + R(84, 94, 3, 3, 0, '#537FA4'));
  };

  const workshopGoggles = ({ frame = '#9F6649' } = {}) => {
    const rim = P('M64 87L71 85L76 101L66 104Z', '#88616B')
      + C(83.6, 94.2, 14.5, frame, `stroke="${INK}" stroke-width="1.9"`)
      + C(83.6, 94.2, 10.1, '#81B4A9', 'fill-opacity=".43" stroke="#362B42" stroke-width="1.95"')
      + S('M74 89Q76 86 79 85M89 102L92 99', '#EBD2A2', 1.65)
      + C(74.5, 101.8, 1.1, '#E7B77F')
      + C(93.7, 85.7, 1.1, '#E7B77F');
    return S('M97 94Q100 88 103 94', frame, 4)
      + both(rim)
      + R(67, 87.6, 2.8, 8.6, 1.15, '#E4A878');
  };

  const hudVisor = ({ frame = '#3F6183' } = {}) => {
    const shell = 'M65 85L128 83L137 91L134 101L73 104L64 98Z';
    return P(shell, '#7CDBC9', 'fill-opacity=".4"')
      + S(shell, frame, 2.3)
      + P('M65 89L72 87L71.5 103L63.5 100L61 94Z', frame, `stroke="${INK}" stroke-width="1"`)
      + P('M130 84L137 89L136.5 101L129 101Z', frame)
      + S('M76 90L82 89.7M105 88L126 87.6M110 100L124 99.3', '#D6FFF1', 1.25)
      + S('M110 90H107V97H110M122 90H125V97H122', '#2D7E83', 1.35)
      + S('M92 96H97L99 92L103 98L106 95', '#4E9D9B', 1.12)
      + C(67, 93, 1.75, '#F1BE72')
      + C(133, 92, 1.35, '#A6F1DF');
  };

  const streamingHeadset = ({ hat = '#425582' } = {}) => {
    const ear = R(51, 84, 16, 26, 6, '#2D293E', 'stroke="#211F33" stroke-width="1.3"')
      + R(53, 86.7, 10.8, 20.6, 4.2, hat)
      + S('M56 92L56 101', '#90E9D7', 1.8)
      + C(58.5, 94.5, .82, '#ECC092');
    return S('M56 89C57 51 77 30 100 30C123 30 143 51 144 89', '#302B41', 8)
      + S('M56 89C57 51 77 30 100 30C123 30 143 51 144 89', hat, 4.5)
      + S('M74 44Q101 20 124 43', '#E495BC', 2)
      + both(ear)
      + S('M61 103Q64 118 82 119L89 119', '#2D293E', 2.8)
      + R(80, 115.9, 12.5, 5.8, 2.9, '#44405D')
      + C(89, 118.75, 1.4, '#93DEC9');
  };

  const dragonHood = ({ hat = '#587E69' } = {}) =>
    both(P('M82 42Q74 37 78 35Q80 30 77 25Q89 28 90 40Z', '#F6D6A4', `stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"`))
    + P('M58 62L59 32Q71 36 79 44Q100 32 121 44Q129 36 141 32L142 62L138 93L131 80Q100 67 69 80L62 93Z', hat, `stroke="${INK}" stroke-width="1.95" stroke-linejoin="round"`)
    + both(P('M63 37L74 46L63 53Z', '#EDAE95')
      + P('M69 66L75 63L77 71L71 75Z', '#79A691')
      + P('M78 52Q85 51 89 56Q85 62 77 59Z', '#F6D180')
      + C(83, 56.9, 1.25, '#4D3D4F')
      + P('M66 76L74 74L69 81Z', '#F8E2BF'))
    + P('M100 48L95 57L100 61L105 57Z', '#93B593')
    + S('M94 61Q100 64 106 61', '#425B56', 1.65)
    + C(94.4, 57.8, 1.2, '#395653')
    + C(105.6, 57.8, 1.2, '#395653');

  const tennisVisor = ({ hat = '#548C87' } = {}) =>
    P('M60 66Q101 51 140 65L141 73Q101 61 59 75Z', '#F4E4C5', `stroke="${INK}" stroke-width="1.35"`)
    + S('M64 68Q101 54 136 67', hat, 2.6)
    + P('M71 69Q103 61 138 70L155 76Q158 79 151 82Q121 81 104 83Q84 82 71 76Z', hat, `stroke="${INK}" stroke-width="1.6"`)
    + S('M84 73Q113 68 141 74M104 79Q124 77 147 78', '#EDF2CE', 1.45)
    + P('M62 66Q58 67 56 70L58 74L61 73Z', '#D0B899');

  const d20Earrings = () => {
    const die = (x, color, side) =>
      C(x, 105, 2, '#E5B271')
      + S(`M${x} 107V112`, '#A67351', 1.4)
      + `<g transform="translate(${x} 118)">`
      + P('M0 -7L7 -3L7 4L0 8L-7 4L-7 -3Z', color, `stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`)
      + P('M0 -7L7 -3L0 5Z', side)
      + S('M0 -7L-4 3L7 -3M-4 3L0 8M-4 3L-7 4', '#ECD5AB', .85)
      + S('M-3 -1.8Q-3 -3 -1.9 -3Q-.8 -3 -.8 -2.1Q-.8 -1.3 -2.8 .5H-.6M.8 -1.25Q.8 -2.9 1.8 -2.9Q2.8 -2.9 2.8 -1.25Q2.8 .5 1.8 .5Q.8 .5 .8 -1.25Z', '#FFF1BB', .65)
      + '</g>';
    return die(63, '#7263AE', '#574776') + die(137, '#498E8A', '#306967');
  };

  const vinylEarrings = () => both(
    C(63, 105, 1.85, '#E9B575')
    + S('M63 107Q60 110 61 114', '#A27155', 1.3)
    + C(61, 119.5, 7.3, '#343149', 'stroke="#2E2638" stroke-width="1.1"')
    + C(61, 119.5, 5.65, 'none', 'stroke="#655673" stroke-width=".8"')
    + C(61, 119.5, 3.1, '#D57B90')
    + C(61, 119.5, .9, '#F6D2AB')
    + S('M55.5 120Q55.7 116 58.2 115M64 124Q66 123 67 120', '#9B83A3', 1)
  );

  const bubbleTeaEarrings = () => both(
    C(63, 105, 1.85, '#DCAA70')
    + S('M63 107Q60 109 60 113', '#A87651', 1.2)
    + P('M53 114H68L66 124Q66 126 63 126H58Q55 126 55 124Z', '#D8A783', 'stroke="#865B56" stroke-width="1.15"')
    + P('M55 116H67L66 118H55Z', '#EDCF94')
    + S('M62 113L64 109L67 108', '#80BCAF', 1.55)
    + R(52.5, 112.9, 16, 2.5, 1.1, '#F4DBAD', 'stroke="#946459" stroke-width=".65"')
    + C(58, 122, 1.15, '#6F4C5D')
    + C(61.5, 123.6, 1.13, '#6F4C5D')
    + C(64.4, 120.7, 1.02, '#6F4C5D')
  );

  const controllerPendant = ({ neck = '#796DB5' } = {}) =>
    S('M84 146Q93 153 100 161Q106 153 116 146', '#C9A06E', 1.7)
    + S('M100 158.7V161.7', '#E5B77E', 2.1)
    + P('M89 161Q98 159 111 161Q115 162 118 171Q118 175 114 176Q111 176 107 172H93Q90 176 86 176Q82 175 82 172Q85 163 89 161Z', neck, `stroke="${INK}" stroke-width="1.5"`)
    + S('M88 166H95M91.5 163V169', '#F0DFC0', 1.7)
    + C(108, 166, 1.4, '#B3E8D0')
    + C(112, 165, 1.35, '#FFC38D')
    + C(109.9, 169, 1.3, '#F5A7BE');

  const rollerPin = ({ neck = '#BF6B88' } = {}) =>
    `<g transform="translate(74 159) rotate(-13)">
      ${P('M-7 2V-10H1L3 -4L10 -1Q13 1 11 4H-7Z', neck, `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"`)}
      ${S('M-8 5H12', '#E5B77E', 2)}
      ${S('M-4 -5L1 -6M-3 -2L2 -3M-2 1L4 0', '#F6DBB6', .95)}
      ${C(-4.5, 7.4, 2.6, '#78AEAD', `stroke="${INK}" stroke-width="1.1"`)}
      ${C(7.5, 7.4, 2.6, '#78AEAD', `stroke="${INK}" stroke-width="1.1"`)}
      ${C(-4.5, 7.4, .75, '#ECDAA2')}
      ${C(7.5, 7.4, .75, '#ECDAA2')}
    </g>`;

  const tailorTape = ({ neck = '#D5A45F' } = {}) =>
    P('M83 146L88 144L98 161L95 167L90 165L85 177L79 175L86 161Z', neck, 'stroke="#79565A" stroke-width="1.2" stroke-linejoin="round"')
    + P('M117 146L113 143L104 160L107 168L113 186L119 182L113 158Z', neck, 'stroke="#79565A" stroke-width="1.2" stroke-linejoin="round"')
    + S('M85 148L88 147M87 152L90 151M88 156L91 155M87 165L84 164M86 169L82 168M84 173L81 172M113 149L116 150M111 153L114 154M109 157L112 158M110 166L113 165M111 170L115 169M113 175L116 174M114 179L117 178', '#4F3A4B', 1)
    + P('M79 175L85 177L83.7 180L77.8 178Z', '#B4B5AF', 'stroke="#65606F" stroke-width=".8"')
    + P('M113 186L119 182L120 185L114 189Z', '#B4B5AF', 'stroke="#65606F" stroke-width=".8"');

  const accessoryReferences = [
    { id: 'lunettes-pixel', slot: 'glasses', draw: pixelGlasses },
    { id: 'goggles-labo', slot: 'glasses', draw: workshopGoggles },
    { id: 'visiere-tete-haute', slot: 'glasses', draw: hudVisor },
    { id: 'casque-micro-stream', slot: 'hat', draw: streamingHeadset },
    { id: 'capuche-dragon', slot: 'hat', covers: true, draw: dragonHood },
    { id: 'visiere-tennis', slot: 'hat', draw: tennisVisor },
    { id: 'boucles-des-jdr', slot: 'earrings', draw: d20Earrings },
    { id: 'boucles-vinyles', slot: 'earrings', draw: vinylEarrings },
    { id: 'boucles-bubble-tea', slot: 'earrings', draw: bubbleTeaEarrings },
    { id: 'pendentif-manette', slot: 'neck', draw: controllerPendant },
    { id: 'badge-roller', slot: 'neck', draw: rollerPin },
    { id: 'metre-ruban', slot: 'neck', draw: tailorTape },
  ];

  accessoryOptions.push(...accessoryReferences);
}
