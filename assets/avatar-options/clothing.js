// Hauts et motifs de vêtements.
export const clothingOptions = [];

{
  const ink = '#30354C';
  const cream = '#FFF3D6';
  const gold = '#E9AD46';
  const mint = '#79D6B6';

  const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
  const mirror = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  function corolla({ accent = '#E17888' } = {}) {
    const outline = 'M80 146Q100 158 120 146C127 150 126 158 119 160C119 168 111 173 105 168C103 175 97 175 95 168C89 173 81 168 81 160C74 158 73 150 80 146Z';
    return path(outline, cream, 'stroke="#996B50" stroke-width="1.5" stroke-linejoin="round"')
      + line('M81 148Q100 161 119 148', '#F6BD88', 2)
      + line('M85 154L82 158M92 157L88 164M108 157L112 164M115 154L118 158', '#D6A587', 1.3)
      + dot(100, 163, 3.2, accent)
      + dot(99, 162, 0.8, cream);
  }

  function suspenders({ accent = '#F08294' } = {}) {
    return mirror(
      path('M61.5 157Q65 152 73.5 152.5Q80 171 84 200H71Q67 171 61.5 157Z', ink)
      + path('M63.6 157L66.6 155.2Q73 174 76.1 200H73.2Q69.2 173.5 63.6 157Z', accent)
      + path('M66.8 155.1L69.7 154.1Q76.1 173 79.1 200H76.2Q72.8 173.5 66.8 155.1Z', '#F5C45A')
      + path('M69.9 154.1L72.3 153.7Q78.8 172.5 82.1 200H79.2Q76.1 173.4 69.9 154.1Z', mint)
      + '<rect x="69" y="175" width="13" height="8" rx="2" fill="#F5DE9C" stroke="#675042" stroke-width="1.4" transform="rotate(-10 75.5 179)"/>'
      + line('M72 179.5l6-1', '#675042', 1.3)
    );
  }

  function rocket({ accent = '#F08294' } = {}) {
    return path('M82 160Q100 152 118 160L115 177Q112 183 100 188Q88 183 85 177Z', ink, 'stroke="#F7D9A0" stroke-width="1.8"')
      + path('M86 162Q100 156 114 162L111 176Q108 182 100 184Q92 181 89 176Z', '#6557A1')
      + line('M87 169h3m-1.5-1.5v3M109 164h3m-1.5-1.5v3', cream, 1)
      + '<g transform="rotate(32 100 171)">'
      + path('M98 176L96 178L94 174L97 170ZM102 176L104 178L106 174L103 170Z', accent)
      + path('M98 177Q97 181 100 182Q103 181 102 177Z', gold)
      + path('M97 176V169Q98 166 100 164Q102 166 103 169V176Z', cream)
      + dot(100, 171, 1.55, '#36557E')
      + '</g>';
  }

  function parade({ accent = '#E78194' } = {}) {
    const epaulettes = mirror(
      path('M57 159L74 154Q82 157 80 162L63 167Q56 167 57 159Z', gold, 'stroke="#694B45" stroke-width="1.3"')
      + line('M61 160l15-3', cream, 1.35)
      + line('M61 166l1 5m4-6v5m4-6v5m4-6v5m4-6v4', '#E3A34A', 1.8)
    );
    return epaulettes
      + path('M84 160Q100 168 116 160L114 191H86Z', '#434B70', 'opacity=".85"')
      + line('M86 169Q100 176 114 169M87 177Q100 184 113 177M88 185Q100 191 112 185', cream, 2.95)
      + line('M89 169.8Q100 173.7 111 169.8M90 177.8Q100 181.5 110 177.8M91 185.8Q100 189.4 109 185.8', mint, 1.15)
      + dot(100, 173, 2.75, accent)
      + dot(100, 181, 2.75, accent)
      + dot(100, 189, 2.75, accent);
  }

  const outfitConcepts = [
    { id: 'col-corolle', draw: corolla },
    { id: 'bretelles-arc-en-ciel', draw: suspenders },
    { id: 'ecusson-fusee', draw: rocket },
    { id: 'galons-fanfare', draw: parade },
  ];

  clothingOptions.push(...outfitConcepts.map(option => ({ ...option, slot: 'top' })));
}

{
  const cream = '#FFF0D7';
  const gold = '#E6B25F';
  const ink = '#30364E';

  const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const line = (d, stroke, width, extra = '') =>
    path(d, 'none', `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
  const mirror = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  function skateJersey({ clothShade = '#3E6564', accent = '#EE8A74' } = {}) {
    const stripe = 'M29 181C87 179 110 164 155 160L166 168C119 172 92 189 26 190Z';
    return path(stripe, cream)
      + path('M29 183C88 181 110 166 157 162L163 166C117 170 91 187 27 188Z', accent)
      + line('M79 149Q100 163 121 149', clothShade, 3.5)
      + line('M42 169L51 166M144 168L154 170M145 174L155 176', cream, 1.8)
      + '<g transform="rotate(-15 115 184)">'
      + line('M106 182Q107 184 110 184H120Q124 184 125 181', ink, 3)
      + dot(111, 187.4, 1.65, ink) + dot(121, 187.4, 1.65, ink)
      + '</g>';
  }

  function cableKnit({ clothShade = '#5A7063', patternColor = '#C5D8AC' } = {}) {
    const cable = 'M0 156C-10 161-10 168 0 174C10 180 10 187 0 193C-3 195-4 197-4 198M0 156C10 161 10 168 0 174C-10 180-10 187 0 193C3 195 4 197 4 198';
    return [78, 100, 122].map(x =>
      `<g transform="translate(${x} 0)">${line(cable, clothShade, 4)}${line(cable, patternColor, 1.75)}</g>`
    ).join('')
      + line('M86 147Q100 154 114 147M61 162V199M139 162V199', clothShade, 1.4)
      + line('M61 165v4m0 4v4m0 4v4m0 4v4M139 165v4m0 4v4m0 4v4m0 4v4', patternColor, 1.4);
  }

  function crossedVest({ cloth = '#6C536D', clothShade = '#50394E' } = {}) {
    return path('M80 149Q100 160 120 149L110 171L97 186L83 171Z', cream)
      + path('M82 147L100 161L93 170L74 154ZM118 147L100 161L107 170L126 154Z', '#FFFAEB', 'stroke="#D9C2AE" stroke-width="1" stroke-linejoin="round"')
      + path('M68 153L77 149L104 184L132 174L140 200H60Z', cloth)
      + path('M124 149L132 153L116 186L99 195L88 191Z', clothShade)
      + line('M75 154L98 185M125 154L109 183L98 189M71 179l12 4m34-1l12-5', '#B28C7E', 1.35)
      + dot(100, 190, 2, gold) + dot(111, 185, 2, gold);
  }

  function ruffleTop({ cloth = '#527C73', clothShade = '#315F5B', accent = '#E98B78' } = {}) {
    const sleeve = path('M65 155C56 147 50 150 45 158C37 158 34 166 35 171C40 172 46 171 50 169C50 175 56 179 61 176L68 168Z', cloth, `stroke="${clothShade}" stroke-width="1.5" stroke-linejoin="round"`)
      + line('M38 169Q46 164 54 165M51 168Q57 161 62 161M54 174Q60 170 65 166', accent, 1.7)
      + line('M46 159Q49 156 53 157', cream, 1.2);
    return mirror(sleeve)
      + line('M78 151Q100 172 122 151', cream, 2.45)
      + line('M79 157Q100 176 121 157', accent, 1.75, 'stroke-dasharray="1 3"')
      + dot(100, 170, 2.25, cream);
  }

  function citrus({ patternColor = '#FBD47E' } = {}) {
    const positions = [[39, 170, -18], [63, 180, 22], [83, 163, -19], [106, 181, 27], [129, 165, -12], [153, 182, 38], [88, 199, 31], [134, 200, -25]];
    return positions.map(([x, y, angle]) => `<g transform="translate(${x} ${y}) rotate(${angle})">`
      + path('M-7 0C-4-1-5-5 0-5C4-5 5-2 7 0C5 1 4 5 0 5C-4 5-5 2-7 0Z', '#F6BE58', 'stroke="#91602F" stroke-width=".8"')
      + path('M2-4Q5-10 10-7Q8-3 2-4Z', '#529467')
      + line('M-3-.8Q-2-2.2 0-2.5', cream, .95)
      + dot(-10, 4, 1.2, patternColor) + dot(9, 3, 1, patternColor)
      + '</g>').join('');
  }

  function embroideredWaves({ patternColor = '#91BDB2', accent = '#DE806C' } = {}) {
    const rows = [169, 184, 199];
    return rows.map((y, row) =>
      [-1, 0, 1, 2, 3, 4, 5].map(column => {
        const x = 25 * column + 34 + (row % 2) * 12.5;
        return line(`M${x - 12.5} ${y}a12.5 12.5 0 0 1 25 0M${x - 8} ${y}a8 8 0 0 1 16 0M${x - 3.5} ${y}a3.5 3.5 0 0 1 7 0`, patternColor, 1.75)
          + dot(x, y - 10, 1.2, accent);
      }).join('')
    ).join('');
  }

  const outfitVariety = [
    { id: 'maillot-skate', slot: 'top', base: 'tshirt', draw: skateJersey },
    { id: 'pull-torsade', slot: 'top', base: 'colroule', draw: cableKnit },
    { id: 'gilet-croise', slot: 'top', base: 'tshirt', draw: crossedVest },
    { id: 'haut-volants', slot: 'top', base: 'debardeur', draw: ruffleTop },
    { id: 'motif-agrumes', slot: 'pattern', draw: citrus },
    { id: 'motif-vagues-brodees', slot: 'pattern', draw: embroideredWaves },
  ];

  clothingOptions.push(...outfitVariety);
}

{
  const cream = '#FFF1D6';
  const gold = '#E5B252';
  const ink = '#30364E';
  const coral = '#D97770';
  const mint = '#91D6BB';

  const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const line = (d, stroke, width, extra = '') =>
    path(d, 'none', `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
  const mirror = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  function trackJacket({ clothShade = '#486963', accent = coral } = {}) {
    const sleeve = line('M70 154Q47 159 36 178', cream, 4)
      + line('M72 159Q50 164 39 181', accent, 2.8)
      + line('M61 181l15 7', clothShade, 2);
    return mirror(sleeve)
      + path('M82 142L84 150Q100 154 116 150L118 142L117 155Q100 162 83 155Z', clothShade)
      + line('M100 149V198', cream, 2.8)
      + line('M100 153v43', clothShade, .85, 'stroke-dasharray="1 2.5"')
      + '<rect x="97.5" y="156" width="5" height="8" rx="1.5" fill="#E5B252" stroke="#805D40" stroke-width="1"/>';
  }

  function paintingApron({ accent = coral } = {}) {
    return path('M73 151L83 150L90 167H110L117 150L127 151L120 173L126 200H74L80 173Z', '#B87B56', 'stroke="#7D563F" stroke-width="1.5" stroke-linejoin="round"')
      + line('M76 153L85 168M124 153L115 168M82 174l-4 24m40-24l4 24', '#EAC196', 1.3, 'stroke-dasharray="2 2.5"')
      + dot(85, 171, 2, cream) + dot(115, 171, 2, cream)
      + line('M87 176l6 5m15-3l10 5m-31 6l8 3', accent, 4.1)
      + line('M99 181l7 3m4 10l5 2', '#4E9D96', 4.3)
      + path('M104 188L109 172L111 172L108 189Z', '#675278')
      + path('M109 173Q108 168 113 165Q115 169 111 173Z', cream)
      + path('M96 187H115L113 198H98Z', '#CF966C', 'stroke="#8F624C" stroke-width="1.05"')
      + line('M99 189h13', '#F3C599', 1.15);
  }

  function mandarinShirt({ cloth = '#527F77', clothShade = '#395450', patternColor = '#A8D0BA' } = {}) {
    return path('M83 146Q92 151 98 151L102 151Q111 151 117 146L120 151L118 158Q110 163 102 161H98Q89 163 82 158L80 151Z', cloth, `stroke="${clothShade}" stroke-width="1.75" stroke-linejoin="round"`)
      + path('M96 158H104V200H96Z', cloth, `stroke="${clothShade}" stroke-width="1.15"`)
      + line('M84 153Q91 157 97 157M103 157Q111 157 116 153M98 161v38', patternColor, 1)
      + [159, 173, 186, 197].map(y => dot(101, y, 1.7, cream)).join('')
      + path('M116 170L129 172L128 182Q122 188 116 181Z', cloth, `stroke="${clothShade}" stroke-width="1.4" stroke-linejoin="round"`)
      + line('M117 173l11 1.7M122 171l2-3', patternColor, 1.4);
  }

  function stageJacket({ clothShade = '#4F3A5D', accent = coral } = {}) {
    const lapel = path('M82 146L69 158L82 166L77 173L96 196L93 175Z', accent, `stroke="${clothShade}" stroke-width="1.7" stroke-linejoin="round"`)
      + path('M78 151L77 157L86 165L83 171L92 183L95 193L88 174L89 166Z', cream, 'opacity=".67"');
    const sequins = [[48, 177], [55, 169], [55, 190], [63, 182], [65, 169], [70, 193], [75, 186], [81, 197]];
    return mirror(lapel + sequins.map(([x, y], i) => i % 3
      ? dot(x, y, 1.6, i % 2 ? mint : gold)
      : line(`M${x - 2.7} ${y}h5.4M${x} ${y - 2.7}v5.4`, cream, 1.35)
    ).join('')) + path('M94 159Q100 162 106 159L106 164Q100 162 94 164Z', ink)
      + dot(100, 161, 1.6, gold);
  }

  function cassettes({ patternColor = '#A8D0BA', accent = coral } = {}) {
    const positions = [[39, 169, -16], [62, 185, 13], [78, 162, -14], [99, 179, 17], [125, 163, -18], [150, 182, 16], [89, 198, -18], [126, 197, 15]];
    return positions.map(([x, y, rotation], index) => {
      const fill = index % 2 ? cream : accent;
      return `<g transform="translate(${x} ${y}) rotate(${rotation})">`
        + `<rect x="-7" y="-4.8" width="14" height="9.6" rx="1.9" fill="${fill}" stroke="${ink}" stroke-width="1.1"/>`
        + '<rect x="-4.6" y="-2.5" width="9.2" height="3.3" rx="1.3" fill="#414563"/>'
        + dot(-2.6, -.9, .85, cream) + dot(2.6, -.9, .85, cream)
        + line('M-3.5 2.65h7', ink, 1)
        + dot(10, -2.5, 1.2, patternColor)
        + '</g>';
    }).join('');
  }

  function houndstooth({ patternColor = '#A8D0BA' } = {}) {
    const tooth = 'M0 0H6V3L9 6V10L6 7V11L2 7H-1V4L-5 0H-1L-4 -3H0Z';
    return [158, 169, 180, 191, 202].map((y, row) =>
      Array.from({ length: 10 }, (_, col) => {
        const x = 26 + 16 * col + (row % 2) * 8;
        return path(tooth, patternColor, `transform="translate(${x} ${y})"`);
      }).join('')
    ).join('');
  }

  const outfitSeriesThree = [
    { id: 'veste-de-piste', slot: 'top', base: 'colroule', draw: trackJacket },
    { id: 'tablier-de-peintre', slot: 'top', base: 'tshirt', draw: paintingApron },
    { id: 'chemise-col-mao', slot: 'top', base: 'tshirt', draw: mandarinShirt },
    { id: 'veste-de-scene', slot: 'top', base: 'blazer', draw: stageJacket },
    { id: 'motif-cassettes', slot: 'pattern', draw: cassettes },
    { id: 'motif-pied-de-poule', slot: 'pattern', draw: houndstooth },
  ];

  clothingOptions.push(...outfitSeriesThree);
}

{
  const cream = '#FFF1D6';
  const gold = '#E5B252';
  const ink = '#30364E';
  const coral = '#D97770';
  const lilac = '#BC9CCF';

  const shape = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') =>
    shape(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, radius, color) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
  const mirror = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  function hikingPoncho({ cloth = '#5F826C', clothShade = '#426252', accent = coral } = {}) {
    const blanket = 'M30 176Q50 157 75 153L86 146Q100 154 114 146L125 153Q150 157 170 176L184 197H16Z';
    return shape(blanket, cloth, `stroke="${clothShade}" stroke-width="2" stroke-linejoin="round"`)
      + line('M27 182Q66 174 100 181T173 182', cream, 5)
      + line('M21 191Q64 184 100 192T179 191', accent, 4)
      + shape('M84 146Q100 157 116 146L112 157Q100 162 88 157Z', clothShade)
      + line('M98 158l-3 15m7-15l3 15', cream, 1.6)
      + line('M29 195v4m9-4v4m9-4v4m9-4v4m88-4v4m9-4v4m9-4v4m9-4v4', clothShade, 1.8);
  }

  function utilityVest({ cloth = '#4F6A70', clothShade = '#304854', patternColor = '#A8CABC', accent = coral } = {}) {
    const pocket = shape('M58 166H84V181H58ZM58 184H84V198H58Z', cloth, `stroke="${clothShade}" stroke-width="1.8" stroke-linejoin="round"`)
      + line('M59 169H82M59 187H82M62 164v-6h15v6', patternColor, 1.4)
      + dot(71, 173, 2, accent) + dot(71, 191, 2, accent);
    return shape('M60 155L76 148L96 167H104L124 148L140 155L151 200H49Z', cloth, `stroke="${clothShade}" stroke-width="2" stroke-linejoin="round"`)
      + mirror(pocket) + line('M91 166V198M109 166V198', clothShade, 2)
      + '<rect x="94" y="176" width="12" height="6" rx="1.2" fill="#30364E"/>'
      + '<rect x="97" y="177.6" width="6" height="2.8" rx=".7" fill="#BBD2C7"/>';
  }

  function retroPolo({ clothShade = '#674A4E', accent = coral } = {}) {
    return shape('M80 146Q100 156 120 146L124 153L111 164L104 156H96L89 164L76 153Z', cream, `stroke="${clothShade}" stroke-width="1.6" stroke-linejoin="round"`)
      + shape('M95 155H105V177L100 180L95 177Z', clothShade)
      + line('M80 151l8 9m32-9l-8 9M40 172l15 5m105-5l-15 5', accent, 2)
      + line('M38 176l15 5m109-5l-15 5', cream, 2)
      + [159, 166, 173].map(y => dot(100, y, 1.5, cream)).join('')
      + line('M117 177h12', cream, 1.5);
  }

  function gothicJacket({ clothShade = '#43364D', accent = lilac } = {}) {
    const wing = shape('M79 146L68 157L74 166L54 164L57 176L47 182L74 193L88 183L95 192L94 170Z', clothShade, 'stroke="#383047" stroke-width="1.55" stroke-linejoin="round"')
      + line('M78 151L79 164L87 171L87 181M61 168L65 178L57 181L75 188', accent, 1.65)
      + dot(69, 173, 1.45, gold) + dot(75, 181, 1.45, gold);
    return mirror(wing)
      + shape('M92 162L108 162L105 197H95Z', ink)
      + line('M95 165l10 5-10 5 10 5-9 5 8 5-8 4', lilac, 1.4)
      + dot(100, 158, 2.45, gold);
  }

  function ribbedTank({ clothShade = '#5B6E66', patternColor = '#BFD0B8' } = {}) {
    const ribs = [73, 79, 85, 91, 97, 103, 109, 115, 121, 127];
    return ribs.map((x, i) => line(`M${x} ${156 + Math.min(i, ribs.length - 1 - i) * 2.9}V198`, i % 2 ? patternColor : clothShade, 1.35)).join('')
      + line('M78 150Q100 170 122 150', clothShade, 3.2)
      + line('M67 158Q62 173 63 198M133 158Q138 173 137 198', clothShade, 2);
  }

  function oneShoulder({ cloth = '#756B99', clothShade = '#5C517C', skin = '#A97056', accent = coral } = {}) {
    return shape('M111 153L122 149Q139 152 139 163L141 182L126 165Z', skin)
      + shape('M72 155Q78 150 86 153L132 173L142 200H60L64 169Z', cloth, `stroke="${clothShade}" stroke-width="1.55" stroke-linejoin="round"`)
      + line('M68 165L132 191M74 160L136 185', cream, 2.1, 'opacity=".85"')
      + line('M71 172L128 196', accent, 2.45)
      + dot(78, 159, 2.3, gold);
  }

  function denimJacket({ cloth = '#4F6790', clothShade = '#3C5075', patternColor = '#B7C7DA' } = {}) {
    const chest = shape('M57 170L87 169L86 180Q74 189 61 182Z', cloth, `stroke="${clothShade}" stroke-width="1.6" stroke-linejoin="round"`)
      + line('M59 173L85 172M62 182Q73 187 84 179M53 163L83 157', patternColor, 1.3, 'stroke-dasharray="2 2"')
      + dot(73, 177, 2, gold);
    return shape('M78 148L100 165L122 148L126 152L112 169H105V200H95V169H88L74 152Z', clothShade)
      + mirror(chest) + line('M97 170V198M103 170V198', patternColor, 1.15, 'stroke-dasharray="1 2"')
      + [177, 186, 195].map(y => dot(100, y, 1.65, gold)).join('');
  }

  function tartan({ patternColor = '#B0C7BD', accent = coral, clothShade = '#3C5754' } = {}) {
    return [158, 178, 198].map(y => line(`M20 ${y}H180`, clothShade, 8, 'opacity=".78"') + line(`M20 ${y + 4}H180`, accent, 1.35)).join('')
      + [39, 64, 89, 114, 139, 164].map(x => line(`M${x} 144v58`, clothShade, 7, 'opacity=".75"') + line(`M${x + 3.5} 144v58`, patternColor, 1.35)).join('')
      + line('M20 171H180M20 191H180', patternColor, 1.2);
  }

  function contours({ patternColor = '#BADAC4', accent = coral } = {}) {
    return [0, 1, 2, 3, 4, 5, 6].map((step) => {
      const y = 124 + step * 12;
      return line(`M17 ${y + 12}Q43 ${y - 10} 68 ${y + 7}T109 ${y + 16}T141 ${y + 3}T183 ${y + 2}`, step === 4 ? accent : patternColor, 1.9);
    }).join('') + line('M85 169h7m-3.5-3.5v7m40 14h6m-3-3v6', accent, 1.65);
  }

  function geometricConfetti({ patternColor = '#CADEBB', accent = coral } = {}) {
    const pieces = [[38, 172], [53, 185], [68, 165], [84, 192], [94, 172], [109, 184], [120, 166], [133, 195], [148, 176], [165, 190], [62, 200], [108, 198]];
    return pieces.map(([x, y], i) => {
      const colors = [accent, patternColor, gold, lilac];
      const d = ['M-4 3L0-4L4 3Z', 'M-3.3-2.2h6.6v4.4h-6.6Z', 'M-4 3Q0-7 4 3Q0-2-4 3Z', 'M0-4L4 0L0 4L-4 0Z'][i % 4];
      return shape(d, colors[i % 4], `transform="translate(${x} ${y}) rotate(${(i * 43) % 70 - 35})"`);
    }).join('');
  }

  function tinyMountains({ patternColor = '#C4DDCE', accent = coral } = {}) {
    const points = [[45, 170], [78, 177], [111, 165], [143, 180], [53, 195], [99, 197], [152, 199]];
    return points.map(([x, y], i) => `<g transform="translate(${x} ${y})">`
      + shape('M-10 6L-1-6L4 0L7-3L14 6Z', patternColor)
      + shape('M-4-2L-1-6L2-2L-1-1Z', cream)
      + dot(7, -6.5, 2.2, i % 2 ? accent : gold) + '</g>').join('');
  }

  function embroideredPatches({ patternColor = '#B6CFC4', accent = coral } = {}) {
    const patches = [[40, 166, -18], [68, 182, 8], [91, 163, -10], [117, 184, 12], [143, 165, -12], [158, 192, 8], [83, 200, -16]];
    return patches.map(([x, y, angle], i) => {
      const fill = i % 3 === 0 ? accent : i % 3 === 1 ? patternColor : lilac;
      return `<g transform="translate(${x} ${y}) rotate(${angle})">`
        + shape('M-7-5H7V5H-7Z', fill)
        + line('M-5-3H5V3H-5Z', cream, .95, 'stroke-dasharray="1.5 2"')
        + line('M-2.2-1.6l4.4 3.2m0-3.2l-4.4 3.2', ink, 1)
        + '</g>';
    }).join('');
  }

  const outfitSeriesFour = [
    { id: 'poncho-rando', slot: 'top', base: 'tshirt', draw: hikingPoncho },
    { id: 'gilet-utilitaire', slot: 'top', base: 'tshirt', draw: utilityVest },
    { id: 'polo-retro', slot: 'top', base: 'tshirt', draw: retroPolo },
    { id: 'veste-gothique', slot: 'top', base: 'blazer', draw: gothicJacket },
    { id: 'debardeur-cotele', slot: 'top', base: 'debardeur', draw: ribbedTank },
    { id: 'haut-asymetrique', slot: 'top', base: 'debardeur', draw: oneShoulder },
    { id: 'veste-jean', slot: 'top', base: 'tshirt', draw: denimJacket },
    { id: 'motif-tartan', slot: 'pattern', draw: tartan },
    { id: 'motif-courbes-niveau', slot: 'pattern', draw: contours },
    { id: 'motif-confettis-geo', slot: 'pattern', draw: geometricConfetti },
    { id: 'motif-petites-montagnes', slot: 'pattern', draw: tinyMountains },
    { id: 'motif-pieces-brodees', slot: 'pattern', draw: embroideredPatches },
  ];

  clothingOptions.push(...outfitSeriesFour);
}

{
  const cream = '#FFF1D6';
  const gold = '#E5B252';
  const navy = '#323652';
  const coral = '#D97770';
  const mint = '#91D6BB';
  const lilac = '#BC9CCF';

  const shape = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') =>
    shape(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, radius, color) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
  const rotate = (x, y, angle, fragment) => `<g transform="translate(${x} ${y}) rotate(${angle})">${fragment}</g>`;

  function orbitalJacket({ clothShade = '#395450', accent = coral } = {}) {
    const stripe = line('M46 160L56 180M50 158L60 178M154 160L144 180M150 158L140 178', accent, 2.45);
    const badge = shape('M-16 0L-10-10H10L16 0L10 10H-10Z', navy, 'stroke="#FFDEA0" stroke-width="1.7"')
      + dot(0, 0, 5, lilac)
      + line('M-8 3Q-11 0-5-2L6-5Q11-4 9-1Q4 3-6 4', mint, 1.65)
      + dot(-10, -3, 1, cream) + dot(9, 4, 1.1, gold);
    return stripe + rotate(119, 170, -10, badge)
      + line('M69 163H85M69 167H81M72 171H85', clothShade, 1.65)
      + dot(72, 177, 2.2, gold) + dot(78, 177, 2.2, mint);
  }

  function pinJacket({ accent = coral, patternColor = '#BFCEC2' } = {}) {
    const pins = [[75, 162, accent], [84, 175, gold], [67, 175, mint], [123, 162, lilac], [115, 176, mint], [132, 177, accent]];
    return pins.map(([x, y, color], i) => {
      const r = i % 2 ? 4.65 : 3.7;
      const symbols = [
        shape('M0 2.2Q-4-.25-2.2-1.6Q-1.35-2.2 0-.9Q1.35-2.2 2.2-1.6Q4-.25 0 2.2Z', navy),
        line('M-1.3.85Q0 2 1.5.85', navy, 1) + dot(-1, -1, .53, navy) + dot(1, -1, .53, navy),
        shape('M-1.1-2H1.95L.45-.2H2L-1.15 2.6L-.7.65H-2Z', navy),
      ];
      return rotate(x, y, i * 19 - 45, dot(0, 0, r + .9, navy) + dot(0, 0, r, color) + symbols[i % 3]);
    }).join('') + line('M64 184l14 5m44 0l14-5M60 187l16 6m48 0l16-6', patternColor, 1.1, 'stroke-dasharray="2 2"');
  }

  function photographySweatshirt({ accent = coral, patternColor = '#BFD6C7' } = {}) {
    const instantPhoto = shape('M-13-10H13V12H-13Z', cream, 'stroke="#564E5D" stroke-width="1.45" stroke-linejoin="round"')
      + shape('M-10-7H10V6H-10Z', navy)
      + shape('M-10 5L-4-1L.5 2L5-3L10 2V6H-10Z', mint)
      + dot(1, -3, 2, gold)
      + line('M-6 9h12', accent, 1.45);
    const flash = shape('M0-5L1.7-1.4L5 0L1.7 1.4L0 5L-1.7 1.4L-5 0L-1.7-1.4Z', gold);
    return rotate(117, 174, 11, instantPhoto) + rotate(137, 161, 0, flash)
      + line('M68 165h12m-12 5h9m-8 5h6', patternColor, 1.55)
      + dot(130, 187, 1.65, mint) + dot(133, 186, 1.3, accent);
  }

  function fanzineShirt({ accent = coral } = {}) {
    const halftone = [[86, 185], [91, 187], [96, 188], [85, 189], [90, 192], [94, 194], [82, 192], [87, 195]];
    return shape('M73 174L95 158L121 159L130 168L120 188L101 192L91 197L77 188Z', cream, 'stroke="#47415A" stroke-width="1.7" stroke-linejoin="round"')
      + shape('M82 170L120 162L122 179L91 188Z', lilac, 'stroke="#47415A" stroke-width="1.4" stroke-linejoin="round"')
      + shape('M104 162L106 170L116 169L112 176L115 181L107 181L103 189L101 181L92 183L96 176L92 171L100 171Z', accent, 'stroke="#47415A" stroke-width="1.2" stroke-linejoin="round"')
      + line('M101 178Q104 174 108 176Q105 180 101 178Z', navy, 1.4)
      + dot(104.7, 177.25, 1.3, navy)
      + halftone.map(([x, y], i) => dot(x, y, i < 4 ? .8 : 1, navy)).join('')
      + line('M77 165l-4-4m53-2l3-4m5 21l5 2', cream, 1.65);
  }

  function miniSynths({ patternColor = '#AACBBC', accent = coral } = {}) {
    const placements = [[40, 173, -15], [72, 166, 12], [103, 180, -10], [133, 166, 14], [157, 184, 12], [68, 194, -15], [122, 200, -9]];
    return placements.map(([x, y, angle], i) => rotate(x, y, angle,
      shape('M-9-5H9V5H-9Z', i % 2 ? accent : mint, 'stroke="#36364D" stroke-width="1.1" stroke-linejoin="round"')
      + shape('M-7-1H7V4H-7Z', cream)
      + line('M-4.2-1v4.7m2.8-4.7v4.7m2.8-4.7v4.7m2.8-4.7v4.7', navy, .86)
      + dot(-6.5, -2.95, .95, navy) + dot(-3.8, -2.95, .76, gold)
      + dot(11, -1.7, 1, patternColor),
    )).join('');
  }

  function yarnBalls({ patternColor = '#B9D3CA', accent = coral } = {}) {
    const placements = [[47, 171, -18], [79, 181, 17], [107, 163, -8], [136, 179, 32], [64, 199, 24], [116, 199, -11], [162, 199, -6]];
    return placements.map(([x, y, angle], i) => rotate(x, y, angle,
      line('M3 4Q6 6 8 4T12 4', patternColor, 1.5)
      + dot(0, 0, 5.3, i % 2 ? gold : accent)
      + line('M-4-2Q0-3 3 2M-5 1Q-1 0 2 4M-2-4Q1-3 4 0M3-4l-2-5', cream, 1.2)
      + dot(1, -9, 1.15, cream),
    )).join('');
  }

  function roleplayRunes({ patternColor = '#C5DADA', accent = coral } = {}) {
    const seals = [
      'M-3-3L0-6L3-3L0 1ZM0 1V5M-2 2L0 3L2 2',
      'M-4 2Q-4-4 0-4Q4-4 4 2M-4 2L0 5L4 2M-2 0H2',
      'M-5 0Q0-7 5 0Q0 7-5 0ZM0-2V2',
      'M-4-3L4-3L0 4ZM0-1V5M-3 4H3',
    ];
    const placements = [[42, 170], [66, 163], [90, 171], [113, 163], [138, 172], [161, 174], [55, 190], [78, 193], [103, 190], [127, 196], [150, 191]];
    return placements.map(([x, y], i) => rotate(x, y, i % 2 ? -7 : 6,
      line(seals[i % seals.length], i % 3 ? patternColor : gold, 1.55)
      + dot(6, -5, .95, accent) + dot(-7, 4.5, .8, lilac),
    )).join('');
  }

  function pixelGarden({ patternColor = '#BBD5CA', accent = coral } = {}) {
    const flower = 'M-2-6H2V-4H5V0H2V2H-2V0H-5V-4H-2Z';
    const foliage = 'M-1 0H1V3H4V5H1V7H-1V5H-4V3H-1Z';
    const placements = [[44, 168], [68, 188], [94, 165], [118, 185], [143, 166], [157, 193], [98, 201]];
    return placements.map(([x, y], i) => rotate(x, y, 0,
      shape(foliage, patternColor) + shape(flower, i % 2 ? lilac : accent)
      + shape('M-1-3H1V-1H-1Z', gold)
      + shape('M6-3H8V-1H6ZM-8 4H-6V6H-8Z', cream),
    )).join('');
  }

  const outfitReferences = [
    { id: 'blouson-mission', slot: 'top', base: 'teddy', draw: orbitalJacket },
    { id: 'veste-pins', slot: 'top', base: 'blazer', draw: pinJacket },
    { id: 'sweat-club-photo', slot: 'top', base: 'sweat', draw: photographySweatshirt },
    { id: 'tshirt-fanzine', slot: 'top', base: 'tshirt', draw: fanzineShirt },
    { id: 'motif-mini-synthes', slot: 'pattern', draw: miniSynths },
    { id: 'motif-pelotes-laine', slot: 'pattern', draw: yarnBalls },
    { id: 'motif-runes-roliste', slot: 'pattern', draw: roleplayRunes },
    { id: 'motif-jardin-pixel', slot: 'pattern', draw: pixelGarden },
  ];

  clothingOptions.push(...outfitReferences);
}
