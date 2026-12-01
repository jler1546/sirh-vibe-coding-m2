// Compagnons, objets et motifs de fond.
export function sceneOptions(archived) {
  const options = [];

  {
    // Illustrations de maquette dessinées sur la grille native de 200 × 200.
    const ink = '#342C47';
    const cream = '#FFF3D6';
    const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
    const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
    const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const eye = (x, y) => dot(x, y, 1.65, ink) + dot(x + .4, y - .55, .55, '#FFF');

    function tint(base, color, amount) {
      const channel = index => Math.round(
        parseInt(base.slice(index, index + 2), 16) * (1 - amount)
          + parseInt(color.slice(index, index + 2), 16) * amount,
      ).toString(16).padStart(2, '0');
      return '#' + [1, 3, 5].map(channel).join('');
    }

    function dragon() {
      const violet = '#8073C8';
      const plum = '#4F487E';
      const gold = '#F9CE76';
      return line('M155 181C164 193 181 188 179 177C178 174 175 174 172 175', plum, 6)
        + path('M159 179Q165 161 180 153Q178 158 181 165Q175 163 174 170Q169 169 168 177Z', '#B985B6', `stroke="${plum}" stroke-width="1.8" stroke-linejoin="round"`)
        + line('M166 174L178 157M170 169L179 164', plum, .85)
        + oval(153, 182, 13, 11, violet)
        + oval(151, 181, 7.5, 8, '#DBC9EE')
        + path('M142 158Q137 152 140 144Q146 146 147 153ZM155 152Q156 145 163 143Q165 151 161 156Z', gold)
        + path('M139 162Q138 154 148 152Q163 150 167 162Q170 174 153 176Q139 176 135 171Q130 165 139 162Z', violet)
        + oval(145, 169, 10, 5.3, '#B6A4DF')
        + eye(144, 161) + eye(155, 162)
        + dot(138, 167, 1, plum) + dot(143, 166.7, 1, plum)
        + line('M146 171Q150 173 154 170M147 190L145 193M156 191L156 194', plum, 1.25)
        + path('M173 175Q173 170 178 170Q179 175 175 177Z', gold);
    }

    function ceramicSnail() {
      const glaze = '#F29B9E';
      const celadon = '#90CBBB';
      const teal = '#366D70';
      return path('M132 183Q144 184 150 181L165 174Q168 163 174 163Q183 163 182 173Q181 182 178 186Q168 191 145 189Q136 189 132 183Z', celadon, `stroke="${teal}" stroke-width="1.5"`)
        + line('M171 164L168 155M178 164L182 156', teal, 1.65)
        + dot(168, 155, 1.8, celadon) + dot(182, 156, 1.8, celadon)
        + oval(151, 173, 15, 15, glaze)
        + line('M143 178C135 167 147 158 157 164C165 170 158 182 149 179C143 177 144 168 151 167C157 166 159 174 154 175Q151 176 150 172', '#A86283', 1.82)
        + line('M141 169Q144 163 150 163M140 173L140 174.5', '#FFE7CD', 1.55)
        + eye(174, 170) + eye(179, 171)
        + line('M172 174Q175 177 178 175M145 186Q154 188 165 185', teal, .85)
        + dot(169, 174, 1.25, '#F5A3AA');
    }

    function ghost() {
      const mist = '#B2C7E4';
      const sheet = '#F7F1DE';
      return oval(153, 188, 12, 3, '#62678A')
        + path('M134 174Q140 169 139 160Q138 146 152 143Q168 141 170 156L173 162Q180 160 183 165Q181 170 171 170Q171 178 176 182Q170 187 162 181Q158 186 151 182Q145 185 142 179Q138 180 134 174Z', sheet, `stroke="${mist}" stroke-width="2.1" stroke-linejoin="round"`)
        + path('M165 157Q166 167 165 173Q168 180 173 182Q167 184 162 181Q159 183 156 182Q162 176 161 165Z', '#D6DDF1')
        + eye(148, 159) + eye(157, 159)
        + oval(145, 165, 2.6, 1.35, '#E7A8AD') + oval(160, 165, 2.6, 1.35, '#E7A8AD')
        + line('M151 164Q152.5 166 154 164M143 172Q145 174 145 177', '#787CA0', 1.1)
        + line('M174 143V149M171 146H177M131 157V161M129 159H133', '#E9B968', 1.6);
    }

    function stainedGlass({ bg = '#E1E9F8', bgTone = '#BBC8DC' } = {}) {
      const jade = tint(bg, '#3F9B8A', .44);
      const rose = tint(bg, '#C5778E', .42);
      const amber = tint(bg, '#DFAB56', .46);
      const blue = tint(bg, '#6F7FBA', .53);
      return path('M-16 196V57L17 32L37 53L64 17L100 35L136 17L163 53L183 32L216 57V196Z', bgTone)
        + path('M-14 145V48L18 22L37 53L64 17L100 35L58 76L36 114Z', amber)
        + path('M214 145V48L182 22L163 53L136 17L100 35L142 76L164 114Z', rose)
        + path('M-14 145L36 114L58 76L75 94L72 140L38 171L-14 187Z', jade)
        + path('M214 145L164 114L142 76L125 94L128 140L162 171L214 187Z', jade)
        + path('M-14 187L38 171L72 140L100 169L128 140L162 171L214 187V218H-14Z', blue)
        + line('M-14 48L18 22L37 53L64 17L100 35L136 17L163 53L182 22L214 48M-14 145L36 114L58 76L100 35L142 76L164 114L214 145M-14 187L38 171L72 140L75 94L58 76M214 187L162 171L128 140L125 94L142 76M38 171L47 207M162 171L153 207', tint(bg, ink, .42), 1.65)
        + line('M22 51L25 61L35 64L25 67L22 77L19 67L9 64L19 61ZM176 86L179 95L188 98L179 101L176 110L173 101L164 98L173 95Z', tint(bg, cream, .78), 1.15);
    }

    function pressedLavender({ bg = '#F5EEE6' } = {}) {
      const stem = tint(bg, '#4F735F', .59);
      const leaf = tint(bg, '#71865F', .54);
      const violet = tint(bg, '#755596', .66);
      const lilac = tint(bg, '#BB91CE', .66);
      const sprig = (x, y, angle, scale) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">`
        + line('M0 0Q-1-35 2-60', stem, 1.2)
        + path('M0-11Q-14-13-15-30Q-3-24 0-11ZM0-16Q14-23 13-38Q4-31 0-16ZM0-30Q-11-34-10-43Q-3-38 0-30Z', leaf)
        + [[-3, -44, -30], [5, -46, 28], [-2, -51, -29], [5, -53, 28], [-1, -56, -19], [4, -59, 15], [2, -64, 10]]
          .map(([px, py, tilt], index) => `<ellipse cx="${px}" cy="${py}" rx="2.7" ry="4.25" fill="${index % 2 ? lilac : violet}" transform="rotate(${tilt} ${px} ${py})"/>`).join('')
        + '</g>';
      return sprig(38, 125, -19, 1.04) + sprig(36, 124, 15, .81)
        + sprig(166, 157, 18, 1.06) + sprig(164, 155, -15, .78)
        + sprig(67, 45, -41, .47) + sprig(146, 53, 24, .45)
        + [[24, 136], [48, 62], [44, 150], [161, 67], [181, 82], [161, 163], [53, 31]].map(([x, y]) => dot(x, y, 1.5, lilac)).join('');
    }

    function cutPaper({ bg = '#F8E2D8' } = {}) {
      const umber = tint(bg, '#A87664', .49);
      const clay = tint(bg, '#D98C71', .59);
      const sand = tint(bg, '#E9BC84', .59);
      const slate = tint(bg, '#6E88A3', .54);
      const edge = tint(bg, cream, .74);
      return path('M-20 134L29 90L61 105L94 72L126 89L156 49L180 61L222 30V220H-20Z', sand)
        + path('M-20 160L16 141L48 109L86 132L121 102L142 112L175 83L222 67V220H-20Z', clay)
        + line('M-20 160L16 141L48 109L86 132L121 102L142 112L175 83L222 67', edge, 2.3)
        + path('M-20 187L23 171L50 144L84 167L118 145L147 137L179 117L222 111V221H-20Z', umber)
        + path('M-20 201L17 193L48 178L72 190L101 182L141 166L173 168L225 143V221H-20Z', slate)
        + line('M-20 201L17 193L48 178L72 190L101 182L141 166L173 168L225 143', edge, 2.3)
        + path('M112 23Q126 26 124 40Q122 51 108 49Q100 43 102 34Q103 27 112 23Z', tint(bg, '#F7D994', .8), `stroke="${edge}" stroke-width="1.65"`);
    }

    const sceneVariety = [
      { id: 'dragon-poche', slot: 'pet', draw: dragon },
      { id: 'escargot-ceramique', slot: 'pet', draw: ceramicSnail },
      { id: 'petit-fantome', slot: 'pet', draw: ghost },
      { id: 'vitrail-art-deco', slot: 'bgPattern', draw: stainedGlass },
      { id: 'lavande-pressee', slot: 'bgPattern', draw: pressedLavender },
      { id: 'relief-papier', slot: 'bgPattern', draw: cutPaper },
    ];

    options.push(...sceneVariety);
  }

  {
    // Illustrations de maquette dessinées sur la grille native de 200 × 200.
    const ink = '#302840';
    const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
    const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
    const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const eye = (x, y) => dot(x, y, 1.55, ink) + dot(x + .45, y - .5, .55, '#FFF');

    function tint(base, color, amount) {
      const channel = index => Math.round(
        parseInt(base.slice(index, index + 2), 16) * (1 - amount)
          + parseInt(color.slice(index, index + 2), 16) * amount,
      ).toString(16).padStart(2, '0');
      return '#' + [1, 3, 5].map(channel).join('');
    }

    function jellyfish() {
      return line('M144 168Q139 173 144 178T143 189M153 171Q159 177 155 182T154 188M162 169Q166 174 163 178T168 185', '#7F73BA', 3)
        + line('M148 167Q153 175 149 180T152 186M158 168Q162 172 160 178T164 188', '#F3A6B8', 2.25)
        + path('M135 165C135 146 146 142 154 142C168 141 177 150 178 164Q174 172 167 167Q160 174 153 169Q146 173 141 168Q136 169 135 165Z', '#ABCDE9', 'stroke="#6F84B3" stroke-width="1.7" stroke-linejoin="round"')
        + path('M137 164Q152 153 177 161Q180 167 172 170Q168 170 167 167Q160 174 153 169Q146 173 141 168Q136 169 137 164Z', '#DFC6F0')
        + line('M141 155Q145 148 152 147M155 146L159 146', '#ECFBFF', 1.8)
        + eye(150, 160) + eye(162, 159)
        + oval(145, 163, 2.7, 1.35, '#E99FB8') + oval(167, 162, 2.7, 1.4, '#E99FB8')
        + line('M154 163Q157 166 160 162', ink, 1.1)
        + dot(178, 147, 2, '#A6F0F5') + dot(182, 152, 1, '#A6F0F5');
    }

    function mosaicGecko() {
      const moss = '#3A8C75';
      const mint = '#85C889';
      const dark = '#2B655F';
      return line('M152 180C143 192 127 193 129 184C131 178 139 180 140 184', dark, 6)
        + line('M151 180C143 190 130 192 131 185C132 182 136 182 138 184', '#63B981', 4)
        + oval(151, 174, 9.5, 14, moss)
        + line('M145 170L139 166L134 168M146 176L139 181L134 181M158 173L166 175L169 172M156 180L161 185L166 184', dark, 2.7)
        + line('M134 167L133 164M134 168L130 169M134 169L133 171M169 172L169 169M169 173L172 172M169 173L172 175', mint, 1.35)
        + path('M148 160Q147 151 155 148Q164 143 174 150Q181 154 177 161Q171 169 158 167Q150 169 148 160Z', mint)
        + dot(157, 151, 4.4, '#F5CE6B') + dot(171, 152, 4.4, '#F5CE6B')
        + oval(157, 151, 1.15, 2.7, ink) + oval(171, 152, 1.15, 2.7, ink)
        + dot(157.45, 150.25, .6, '#FFF') + dot(171.45, 151.25, .6, '#FFF')
        + line('M158 161Q163 165 171 160', dark, 1.25)
        + [[149, 171, '#F1BF6C'], [154, 174, '#C7E499'], [150, 178, '#F1BF6C'], [147, 183, '#C7E499'], [143, 187, '#F1BF6C'], [163, 155, '#F1BF6C']].map(([x, y, color]) => dot(x, y, 1.4, color)).join('');
    }

    function walkingTeapot() {
      const glaze = '#F2DAD0';
      const bloom = '#D98C97';
      const cobalt = '#566AA5';
      return line('M166 162Q181 154 181 166Q180 174 166 173', cobalt, 5.4)
        + line('M167 161Q179 156 179 165', '#BDCDE8', 1.7)
        + path('M143 163Q137 163 135 156L128 156Q132 171 143 173Z', '#B4C4EA', `stroke="${cobalt}" stroke-width="1.65" stroke-linejoin="round"`)
        + path('M136 167Q136 157 146 154H160Q172 156 173 167Q175 181 161 183H149Q135 182 136 167Z', glaze, `stroke="${cobalt}" stroke-width="1.6"`)
        + path('M139 176Q154 180 170 175Q168 181 160 182H147Q141 182 139 176Z', '#A9B7DE')
        + path('M140 156Q142 150 152 149Q164 148 169 156Q158 160 140 156Z', '#A9B7DE', `stroke="${cobalt}" stroke-width="1.5"`)
        + dot(153, 148, 3, bloom)
        + line('M149 184L146 189M159 184L161 189', cobalt, 2.2)
        + eye(149, 166) + eye(160, 166)
        + dot(145, 170, 1.8, bloom) + dot(163.5, 170, 1.8, bloom)
        + line('M151 170Q154 173 157 170', cobalt, 1.1)
        + line('M146 143Q141 140 148 136M158 143Q164 139 160 134', '#B7A1D4', 1.4);
    }

    function poolLight({ bg = '#DAECF4' } = {}) {
      const turquoise = tint(bg, '#2B9BA8', .65);
      const mint = tint(bg, '#8FF0DB', .62);
      const aqua = tint(bg, '#65C9E2', .73);
      const shine = tint(bg, '#F0FFF4', .87);
      return path('M-20 34Q30 28 46 58Q67 70 102 53Q135 38 135 19L153-20H220V220H-20Z', turquoise)
        + path('M-20 35Q21 39 39 62L29 90Q4 89-20 114ZM47 61Q65 78 99 57Q112 57 131 71Q138 96 120 117Q111 124 90 121Q61 107 34 95ZM220 52Q168 50 135 68Q145 48 146 28Q153 11 174-20H220ZM-20 154Q22 139 26 116Q36 104 48 109Q68 114 82 128L64 153L57 176Q10 179-20 200ZM124 120Q147 93 176 98Q195 99 220 124V158Q196 170 172 156Q158 148 148 133Z', aqua)
        + path('M-20 104Q12 82 32 91Q45 57 52 54Q31 54 14 35Q-5 24-20 19ZM123 118Q152 104 170 91Q178 83 178 62Q199 46 220 54V79Q185 82 178 102Q160 113 149 136ZM38 105Q33 129 22 136Q5 146-20 160V148Q19 131 24 118L24 105Z', mint)
        + line('M-20 104Q7 89 32 91Q42 77 44 59M36 97Q69 109 88 122M130 68Q160 52 179 60Q199 50 220 54M178 66Q178 84 168 90Q150 103 142 109M25 121Q17 134-20 149M164 151Q192 172 220 153', shine, 2.1, 'opacity=".68"');
    }

    function sashiko({ bg = '#36579A' } = {}) {
      const fabric = tint(bg, '#24385E', .52);
      const thread = tint(fabric, '#F4E4C0', .75);
      const accent = tint(fabric, '#EDAB8D', .79);
      const stitch = (x, y, color) => `<g transform="translate(${x} ${y})">`
        + line('M0-24L20.8-12V12L0 24-20.8 12V-12ZM0 0V-24M0 0L20.8-12M0 0L20.8 12M0 0V24M0 0L-20.8 12M0 0L-20.8-12M0-24L10.4-6L20.8 12L0 12L-20.8 12L-10.4-6Z', color, 1.45, 'stroke-dasharray="2.4 2.3"')
        + '</g>';
      const sampler = [[14, 14], [56, 14], [98, 14], [140, 14], [182, 14], [35, 50], [77, 50], [119, 50], [161, 50], [14, 86], [56, 86], [98, 86], [140, 86], [182, 86], [35, 122], [77, 122], [119, 122], [161, 122], [14, 158], [56, 158], [98, 158], [140, 158], [182, 158], [35, 194], [77, 194], [119, 194], [161, 194]];
      return path('M-20-20H220V220H-20Z', fabric)
        + sampler.map(([x, y], i) => stitch(x, y, i === 9 || i === 17 ? accent : thread)).join('');
    }

    function arcade({ bg = '#252D3B' } = {}) {
      const night = tint(bg, '#2C2954', .65);
      const screen = tint(night, '#69568F', .59);
      const coral = tint(night, '#F38F92', .8);
      const aqua = tint(night, '#8DDACE', .8);
      const gold = tint(night, '#F7DB83', .86);
      const pixelStar = (x, y, color) => path('M-2-7H2V-2H7V2H2V7H-2V2H-7V-2H-2Z', color, `transform="translate(${x} ${y})"`);
      const scanlines = [14, 24, 34, 44, 54, 64, 74, 84, 94, 104, 114, 124]
        .map(y => line(`M-20 ${y}H220`, screen, .58, 'opacity=".52"')).join('');
      return path('M-20-20H220V220H-20Z', night) + scanlines
        + path('M-20 146H12V139H28V128H49V116H75V128H95V133H129V119H148V109H172V121H189V129H220V220H-20Z', screen)
        + line('M-20 146H12V139H28V128H49V116H75V128H95V133H129V119H148V109H172V121H189V129H220', coral, 1.6)
        + line('M-20 162H220M-20 188H220M5 220L60 146M56 220L84 146M100 220V146M144 220L118 146M195 220L140 146', night, 1.6)
        + pixelStar(35, 48, aqua) + pixelStar(159, 41, gold) + pixelStar(175, 83, aqua)
        + [[27, 73], [61, 31], [40, 102], [161, 65], [176, 55], [147, 88]].map(([x, y]) => path(`M${x} ${y}h2v2h-2Z`, coral)).join('')
        + path('M21 115H25V111H29V115H33V123H29V127H25V123H21ZM166 26H168V24H172V26H176V30H172V34H168V32H166Z', gold);
    }

    const sceneSeriesThree = [
      { id: 'meduse-poche', slot: 'pet', draw: jellyfish },
      { id: 'gecko-mosaique', slot: 'pet', draw: mosaicGecko },
      { id: 'theiere-voyageuse', slot: 'pet', draw: walkingTeapot },
      { id: 'reflets-piscine', slot: 'bgPattern', draw: poolLight },
      { id: 'broderie-sashiko', slot: 'bgPattern', draw: sashiko },
      { id: 'arcade-retro', slot: 'bgPattern', draw: arcade },
    ];

    options.push(...sceneSeriesThree);
  }

  options.push(...archived);

  {
    // Illustrations de maquette dessinées sur la grille native de 200 × 200.
    const ink = '#342C40';
    const cream = '#FFF1D1';
    const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
    const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
    const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const rect = (x, y, width, height, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;
    const eye = (x, y) => dot(x, y, 1.65, ink) + dot(x + .42, y - .57, .56, '#FFF');

    function tint(base, color, amount) {
      const channel = index => Math.round(
        parseInt(base.slice(index, index + 2), 16) * (1 - amount)
          + parseInt(color.slice(index, index + 2), 16) * amount,
      ).toString(16).padStart(2, '0');
      return '#' + [1, 3, 5].map(channel).join('');
    }

    function hedgehog() {
      return path('M142 166L144 157L150 159L153 151L159 155L165 150L166 157L173 156L173 163L180 166L176 172L181 178L175 181L176 186Q153 196 142 184Z', '#784F57')
        + path('M145 169Q145 160 154 160Q164 161 166 171Q170 187 154 189Q142 190 135 183L130 178Q130 175 139 174Z', '#EAC2A1')
        + line('M151 160L154 155M163 164L168 159M170 171L176 170M170 180L176 180', '#B87B69', 1.75)
        + oval(148, 183, 2.8, 1.4, '#EB9B91')
        + eye(147, 174) + eye(156, 173) + oval(132, 177, 2.65, 1.8, ink)
        + line('M137 181Q141 184 144 181M148 188L146 191M158 188L160 191', '#895D5D', 1.5)
        + path('M158 154Q156 148 161 145Q164 151 158 154ZM163 155Q164 149 170 150Q169 155 163 155Z', '#9DBF77');
    }

    function shoreCrab() {
      const coral = '#D96D61';
      return line('M148 174L139 170L134 163M164 174L173 171L178 164M147 178L138 179L134 184M150 181L143 183L141 188M163 178L171 179L176 185M160 182L167 185L168 190', '#A04D58', 2.4)
        + path('M137 163Q130 167 127 162Q123 154 130 151L134 156L136 149Q143 151 141 157Z', coral)
        + path('M176 163Q183 167 186 162Q190 154 183 151L179 156L177 149Q170 151 172 157Z', coral)
        + oval(156, 176, 14.8, 9.2, coral)
        + oval(156, 178, 8.7, 5.1, '#F1A489')
        + line('M150 170L149 165M162 169L163 164', '#A04D58', 2.6)
        + dot(149, 165, 3.35, '#F5AE93') + dot(163, 164, 3.35, '#F5AE93')
        + eye(149, 164.5) + eye(163, 163.5) + line('M153 176Q156 179 159 175', ink, 1.12)
        + dot(145, 175, 1.3, cream) + dot(166, 174, 1.3, cream);
    }

    function timidMushroom() {
      return oval(154, 189, 14, 3.5, '#567E68')
        + path('M147 168H163L165 183Q162 191 152 188Q146 188 146 182Z', '#ECE2B6', 'stroke="#B8937C" stroke-width="1.5"')
        + path('M132 167Q132 148 150 144Q171 140 178 165Q169 173 154 171Q140 174 132 167Z', '#C45A67', 'stroke="#8E4964" stroke-width="1.5"')
        + path('M135 167Q144 164 152 167Q160 164 176 164Q166 173 154 171Q140 174 135 167Z', '#E2928B')
        + oval(145, 155, 4.1, 2.9, cream) + oval(158, 150, 3.4, 2.25, cream) + oval(167, 158, 4.25, 2.8, cream)
        + eye(151.5, 177) + eye(158.5, 177)
        + dot(149.1, 180.4, 1.25, '#E4A1A0') + dot(161.2, 180.4, 1.25, '#E4A1A0')
        + line('M154 182Q155 183 156 182M139 188L137 184M167 187L170 183', '#72525E', .95);
    }

    function sloth() {
      return line('M133 187Q155 183 176 186', '#725F5C', 4.7)
        + path('M141 184Q138 170 149 164L163 167Q173 175 167 185Q154 193 141 184Z', '#B09071')
        + oval(153, 165, 17.6, 14.1, '#A87B66')
        + path('M138 169Q137 157 147 156L153 160L159 156Q170 156 169 169Q166 177 154 178Q141 177 138 169Z', '#E5C5A1')
        + path('M140 166Q142 160 149 162Q151 165 147 170Q144 171 140 166ZM167 166Q164 160 158 162Q155 165 160 170Q164 171 167 166Z', '#AB7764')
        + eye(146, 165) + eye(161, 165) + oval(154, 169, 2, 1.35, ink)
        + line('M151 172Q154 174 157 171', '#795367', 1.18)
        + line('M144 177Q144 187 151 185M165 177Q165 187 159 185', '#AD846C', 5)
        + line('M149 184L150 187M152 183L153 186M157 183L157 186M160 183L160 186', cream, 1.25);
    }

    function talkingBook() {
      return path('M129 154Q141 151 155 157Q165 148 179 154L181 177Q168 176 157 184Q142 176 130 177Z', '#7055A0', 'stroke="#4F4279" stroke-width="1.8" stroke-linejoin="round"')
        + path('M133 151Q146 151 155 157Q164 149 175 152L177 173Q165 173 156 181Q144 174 134 173Z', cream)
        + line('M155 157L156 179M135 155Q140 154 145 156M162 155Q168 152 173 154M164 173L171 171M138 169L144 171', '#D4A59B', 1.43)
        + eye(145, 163) + eye(164, 162)
        + line('M151 169Q156 174 160 168', '#854773', 1.5)
        + dot(140.5, 165, 1.45, '#E7A09D') + dot(168.5, 163.8, 1.45, '#E7A09D')
        + path('M163 177L163 187L166 184L169 186L168 174Z', '#D96385')
        + line('M146 183L144 188M158 184L159 188M126 152L123 148M131 147L130 143', '#6C5693', 1.8);
    }

    function nightMoth() {
      return path('M153 173Q141 179 133 173Q130 169 134 163Q124 151 128 147Q141 143 154 158Q166 144 180 147Q185 151 175 162Q179 171 174 174Q166 179 154 173Z', '#78AFA2', 'stroke="#3E7175" stroke-width="1.7" stroke-linejoin="round"')
        + path('M151 164Q140 158 133 152Q134 158 140 163Q144 166 151 166ZM157 164Q167 157 177 151Q172 160 168 163Q164 166 157 166Z', '#BBDBC3')
        + oval(142, 169, 5.1, 2.7, '#C1C98C') + oval(167, 169, 5.1, 2.7, '#C1C98C')
        + dot(141, 168.5, 1.2, '#4D8A85') + dot(168, 168.5, 1.2, '#4D8A85')
        + oval(154, 168, 4.4, 10.1, '#806998') + dot(154, 158, 5.2, '#88749F')
        + eye(151.8, 158) + eye(156.4, 158)
        + line('M151 154Q147 145 143 145M157 154Q160 145 165 145', '#706384', 1.35)
        + dot(143, 145, 1.45, '#E4B875') + dot(165, 145, 1.45, '#E4B875');
    }

    function desertDunes({ bg = '#FAEDCF' } = {}) {
      const sky = tint(bg, '#D7A6B0', .49);
      const haze = tint(bg, '#E9B37F', .75);
      const sand = tint(bg, '#C77867', .62);
      const shadow = tint(bg, '#815C70', .64);
      const palm = tint(bg, '#4B675E', .83);
      const silhouette = 'M0 0Q5-5 5-28M5-28Q-4-36-16-30Q-5-30 4-27Q-7-29-12-19Q-2-26 5-27Q11-33 20-30Q12-28 7-26Q15-25 16-20Q11-24 6-26';
      return rect(-20, -20, 240, 240, sky)
        + dot(152, 49, 18, tint(bg, '#FBE2A6', .84))
        + path('M-20 128Q40 73 97 111Q142 140 220 84V220H-20Z', haze)
        + path('M-20 140Q54 111 122 149Q164 157 220 120V220H-20Z', sand)
        + path('M-20 174Q50 144 113 172Q167 201 220 154V220H-20Z', shadow)
        + line(silhouette, palm, 2.1, 'transform="translate(40 131)"')
        + line(silhouette, palm, 2.15, 'transform="translate(25 135) scale(.67)"')
        + line('M138 124Q168 129 187 119M144 131Q158 133 167 131M11 154Q29 148 42 150', tint(bg, '#F6D6AD', .69), 1.1);
    }

    function rainWindow({ bg = '#DAECF4' } = {}) {
      const weather = tint(bg, '#5F819B', .58);
      const highlight = tint(bg, '#EBF8EE', .82);
      const frame = tint(bg, '#344C68', .66);
      const drops = [[37, 45, 1], [57, 82, .67], [22, 111, 1.18], [63, 24, .65], [44, 132, .82], [15, 73, .62], [156, 32, .83], [172, 65, 1], [146, 109, .64], [180, 119, .91], [171, 148, 1.22], [124, 26, .64]];
      return rect(-20, -20, 240, 240, weather)
        + path('M-20 120Q17 94 48 123Q67 139 97 127Q123 101 146 120Q168 131 220 99V220H-20Z', tint(bg, '#54717E', .68))
        + line('M-20 124Q18 99 45 122Q66 139 96 128Q113 107 141 117Q167 134 220 103', tint(bg, '#9CB8B8', .75), 2)
        + line('M101-20V220M-20 99H220', frame, 4.5, 'opacity=".60"')
        + line('M104-20V220M-20 96H220', highlight, 1.45, 'opacity=".48"')
        + drops.map(([x, y, size]) => `<g transform="translate(${x} ${y}) scale(${size})">`
          + path('M0-6Q5 0 3 3Q0 6-3 3Q-5 0 0-6Z', tint(bg, '#97C9D2', .67), `stroke="${highlight}" stroke-width="1" opacity=".8"`)
          + line('M1.5 9Q-1 16 1 23', highlight, 1.15, 'opacity=".58"') + '</g>').join('');
    }

    function azulejos({ bg = '#E1E9F8' } = {}) {
      const porcelain = tint(bg, '#F9EADF', .62);
      const blue = tint(bg, '#4778AF', .78);
      const pale = tint(bg, '#92B3CA', .62);
      const grout = tint(bg, '#6B829B', .41);
      const tile = (x, y) => `<g transform="translate(${x} ${y})">`
        + rect(0, 0, 50, 50, porcelain) + line('M0 0H50V50H0Z', grout, 1.24)
        + path('M25 25Q15 16 25 6Q35 16 25 25Q34 15 44 25Q34 35 25 25Q35 34 25 44Q15 34 25 25Q16 35 6 25Q16 15 25 25Z', blue)
        + path('M0 0Q13 1 14 14Q1 13 0 0ZM50 0Q49 13 36 14Q37 1 50 0ZM50 50Q37 49 36 36Q49 37 50 50ZM0 50Q1 37 14 36Q13 49 0 50Z', pale)
        + line('M25 11V19M31 25H39M25 31V39M11 25H19', porcelain, 1.5)
        + dot(25, 25, 3.4, tint(bg, '#E8B980', .78)) + '</g>';
      return Array.from({ length: 25 }, (_, i) => tile((i % 5) * 50 - 25, Math.floor(i / 5) * 50 - 25)).join('');
    }

    function inkMarble({ bg = '#EBE1F6' } = {}) {
      const dusk = tint(bg, '#615181', .53);
      const blue = tint(bg, '#508DA3', .54);
      const blush = tint(bg, '#CE8397', .41);
      const metallic = tint(bg, '#F5C879', .78);
      return path('M-20 32C32-18 83 11 69 60C55 107-1 99 26 151C46 186 120 159 143 170Q176 182 166 220H220V-20H-20Z', dusk, 'opacity=".56"')
        + path('M-20 50C26-1 73 18 58 59C41 103-16 98 11 160C35 211 135 164 142 212L220 220V175C204 152 170 128 133 136C80 150 50 162 47 133C40 108 111 96 111 42Q111 1 75-20H220V220H-20Z', blue, 'opacity=".69"')
        + path('M220 20C158 11 119 50 142 94C162 128 193 122 220 153V139C185 111 169 107 159 88C133 37 185 40 220 53Z', blush)
        + line('M-20 44C30-10 76 16 62 57C49 103-8 98 19 157C41 202 135 163 149 211M220 30C164 18 126 51 149 95C168 123 193 121 220 147', metallic, 2.15)
        + line('M-20 30C29-14 80-4 78 47C75 104 17 95 30 142M220 66C195 48 157 51 168 77C177 98 203 103 220 119', metallic, .95, 'opacity=".8"');
    }

    function popPoster({ bg = '#F8E2D8' } = {}) {
      const berry = tint(bg, '#B9477D', .79);
      const tangerine = tint(bg, '#F19454', .76);
      const marine = tint(bg, '#2B7E89', .76);
      const ivory = tint(bg, '#FFF5D1', .89);
      const dots = Array.from({ length: 70 }, (_, index) => {
        const x = 119 + (index % 10) * 9;
        const y = 18 + Math.floor(index / 10) * 9;
        return x + y < 218 ? dot(x, y, 1.35 + (index % 10) * .19, marine) : '';
      }).join('');
      return path('M-20 60L220-20V220H-20Z', ivory)
        + path('M-20 76L72 35L107 220H-20Z', berry)
        + path('M220 54L115 122L157 220H220Z', marine)
        + path('M-20 177L61 149L102 220H-20Z', tangerine)
        + dots + dot(34, 79, 20, tangerine) + dot(166, 112, 16, berry)
        + line('M13 122L45 108M24 128L48 117M155 153L194 128M164 158L200 133', ivory, 2.2);
    }

    function windowFrost({ bg = '#36579A' } = {}) {
      const winter = tint(bg, '#607EA4', .75);
      const shadow = tint(bg, '#324664', .63);
      const ice = tint(bg, '#E4F7F9', .83);
      const crystal = (x, y, size, angle) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${size})">`
        + Array.from({ length: 6 }, (_, index) => line('M0 0V-18M0-13L-4-16M0-13L4-16M0-7L-4-10M0-7L4-10', ice, 1.12, `transform="rotate(${index * 60})"`)).join('') + '</g>';
      return rect(-20, -20, 240, 240, winter)
        + path('M-20 151Q54 97 115 147Q167 177 220 111V220H-20Z', shadow, 'opacity=".51"')
        + line('M-20 179Q27 148 34 112Q41 79 25 62M25 134Q55 132 66 110M34 115Q12 112 6 92M37 99Q55 76 48 51M29 79Q10 59 20 34M220 147Q179 124 169 98Q159 63 178 45M171 104Q145 100 137 78M175 110Q197 94 196 74M172 58Q153 55 146 35', ice, 1.6, 'opacity=".83"')
        + crystal(38, 67, 1.38, 12) + crystal(26, 117, .68, 0) + crystal(61, 43, .5, 12)
        + crystal(174, 77, 1.18, 19) + crystal(152, 48, .81, 0) + crystal(170, 127, .63, 28)
        + [[51, 101], [46, 37], [147, 133], [37, 141], [164, 30], [65, 68], [181, 111]]
          .map(([x, y]) => dot(x, y, 1.2, ice)).join('');
    }

    const sceneSeriesFour = [
      { id: 'herisson-mousse', slot: 'pet', draw: hedgehog },
      { id: 'crabe-des-marees', slot: 'pet', draw: shoreCrab },
      { id: 'champignon-timide', slot: 'pet', draw: timidMushroom },
      { id: 'paresseux-calin', slot: 'pet', draw: sloth },
      { id: 'livre-bavard', slot: 'pet', draw: talkingBook },
      { id: 'papillon-de-nuit', slot: 'pet', draw: nightMoth },
      { id: 'dunes-du-soir', slot: 'bgPattern', draw: desertDunes },
      { id: 'pluie-sur-la-vitre', slot: 'bgPattern', draw: rainWindow },
      { id: 'azulejos', slot: 'bgPattern', draw: azulejos },
      { id: 'marbre-encre', slot: 'bgPattern', draw: inkMarble },
      { id: 'affiche-pop', slot: 'bgPattern', draw: popPoster },
      { id: 'givre-aux-fenetres', slot: 'bgPattern', draw: windowFrost },
    ];

    options.push(...sceneSeriesFour);
  }

  {
    // Compagnons de maquette dessinés sur la grille native de 200 × 200.
    const ink = '#342C40';
    const cream = '#FFF3D6';
    const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
    const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
    const dot = (x, y, radius, fill) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const box = (x, y, width, height, radius, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"/>`;
    const eye = (x, y) => dot(x, y, 1.65, ink) + dot(x + .44, y - .55, .55, '#FFF');
    const sparkle = (x, y, size, fill) => path(`M${x} ${y - size}Q${x + 1} ${y - 1} ${x + size} ${y}Q${x + 1} ${y + 1} ${x} ${y + size}Q${x - 1} ${y + 1} ${x - size} ${y}Q${x - 1} ${y - 1} ${x} ${y - size}Z`, fill);

    const reactions = {
      speech: () => dot(-4, 0, 1.05, ink) + dot(0, 0, 1.05, ink) + dot(4, 0, 1.05, ink),
      note: () => line('M-1.6 2.5V-4L3.7-5V1', '#675698', 1.2) + oval(-3, 2.5, 1.9, 1.25, '#675698') + oval(2.4, 1, 1.9, 1.25, '#675698'),
      sparkle: () => sparkle(0, 0, 4.7, '#C88041'),
      heart: () => path('M0 4Q-7-1-3.5-3.8Q-1.5-5 0-2.6Q2-5.3 4-3.7Q7-1.1 0 4Z', '#C45A78'),
      alert: () => line('M0-3.8V.5', '#C66B4E', 1.7) + dot(0, 3.2, 1.08, '#C66B4E'),
      target: () => '<circle cx="0" cy="0" r="3.9" fill="none" stroke="#996440" stroke-width="1"/>' + dot(0, 0, 1.6, '#996440'),
    };

    function bubble(x, y, reaction, fill = '#FFF3D6') {
      return `<g transform="translate(${x} ${y})">`
        + path('M-10-.5Q-10-6.7-2-7.3Q7-8 9-2.4Q12 4 5 6.4Q.4 8-3.3 5.5L-9 10L-7 4Q-10 2.6-10-.5Z', fill, 'stroke="#886777" stroke-width="1.15" stroke-linejoin="round"')
        + reactions[reaction]() + '</g>';
    }

    function twentySidedDie() {
      return path('M153 145L171 153L177 174L163 188L143 185L132 169L139 153Z', '#6588CE', 'stroke="#405784" stroke-width="1.7"')
        + path('M153 145L151 156L139 153ZM153 145L151 156L164 158L171 153Z', '#97C7E9')
        + path('M132 169L139 153L151 156L142 172L143 185ZM164 158L171 153L177 174L163 188L164 175Z', '#4E68BA')
        + path('M151 156L164 158L164 175L142 172Z', '#789EDD')
        + line('M139 153L151 156L153 145M151 156L164 158L171 153M151 156L142 172L143 185M142 172L164 175L163 188M164 158V175L177 174', '#D6EBF3', .85)
        + eye(150.4, 165) + eye(159.7, 165)
        + line('M152.5 169.5Q155 172 158 169', '#3C518A', 1.14)
        + line('M147.5 178Q150 176 150.8 178Q151 179 148.2 181H151.5M154.3 176.8Q156.5 176.8 156.5 178.9Q156.5 181 154.3 181Q152.5 181 152.5 179Q152.5 177 154.3 176.8Z', cream, 1.05)
        + bubble(176, 140, 'sparkle');
    }

    function tinySynth() {
      const keys = Array.from({ length: 7 }, (_, index) => box(138 + index * 4.7, 170.5, 4.05, 8.5, .65, cream)).join('');
      const sharps = [141, 146, 155.4, 160.1, 164.8].map(x => box(x, 170.4, 2.1, 4.5, .35, '#55456F')).join('');
      return box(132, 154, 43, 29, 6, '#51466F')
        + box(133.5, 153, 40, 27.5, 5, '#ECB777') + box(138, 157, 17, 7.3, 2, '#927BB4')
        + eye(142.7, 160.4) + eye(150.1, 160.4)
        + line('M145 162.8Q146.5 164.1 148 162.5', cream, .9)
        + dot(161, 160, 2.25, '#F1DEB4') + dot(168, 160, 2.25, '#A56088')
        + keys + sharps + line('M137 167.6H170M165 183L167 185M138 183L136 185', '#9D6780', 1.35)
        + bubble(177, 139, 'note', '#F3E2F3');
    }

    function pixelEgg() {
      const pixelHeart = 'M0 0H2V-2H5V0H8V4H6V6H4V8H3V6H1V4H0Z';
      return path('M154 148Q164 145 171 157Q178 172 169 184Q161 191 150 188Q136 186 136 174Q135 157 148 150Z', '#D883A8', 'stroke="#7A548B" stroke-width="1.55"')
        + path('M139 168Q153 167 167 156Q172 162 172 169Q156 181 138 178Z', '#EBABD0')
        + box(142.7, 157.7, 24.9, 16.3, 3.2, '#765A92') + box(144.7, 159.6, 20.8, 12.35, 1.65, '#C9E0B8')
        + path('M148 162H150V165H148ZM160 162H162V165H160ZM152 166H154V168H157V166H159V169H152Z', '#516F67')
        + dot(149, 179, 2.1, '#FAD49B') + dot(155, 181, 2.1, '#EFD2E3') + dot(161.2, 179, 2.1, '#FAD49B')
        + line('M150 151Q146 146 151 143Q156 142 157 148', '#F3D0C9', 1.7)
        + path(pixelHeart, '#CC79A5', 'transform="translate(173 149) scale(.8)"');
    }

    function lunarCard() {
      const starField = [[149, 149], [163, 152], [161, 172], [146, 172]];
      return '<g transform="rotate(-12 152 165)">'
        + box(140, 143, 28, 43, 3.1, '#5B5184') + box(142, 145, 24, 39, 2.2, '#E4ABC3') + box(143.5, 146.5, 21, 36, 1.7, '#6F64A5')
        + path('M156 151Q149 154 148.5 161Q148 166 152 169Q160 172 164 164Q158 166 155 160Q153 157 156 151Z', '#F7DB94')
        + line('M152 159L153 159M155 164Q157 165 159 163M148 177H161M151 179.5H158', '#FFECC0', .85)
        + starField.map(([x, y]) => sparkle(x, y, 1.8, cream)).join('')
        + '</g>'
        + bubble(176, 142, 'heart', '#F6DFEB');
    }

    function popCassette() {
      return '<g transform="rotate(-7 156 170)">'
        + box(133, 154, 43, 31, 5, '#557D87') + box(134, 154, 41, 28, 4.9, '#75B5AA')
        + path('M135 161H174V169H135Z', '#EFBC80') + path('M135 170H174V175H135Z', '#CD7F9B')
        + box(141.5, 160.6, 26, 10.1, 2, '#F5E3BC') + box(146, 163.2, 17, 4.6, 1.5, '#886F91')
        + dot(146, 165.6, 2.2, '#FBF3DB') + dot(163, 165.6, 2.2, '#FBF3DB') + eye(146, 165.8) + eye(163, 165.8)
        + path('M144 182L148 175H161L165 182Z', '#5B7486')
        + line('M153 176Q155 178.8 158 175.8', cream, 1.2)
        + dot(139, 158, 1.1, '#406775') + dot(171, 158, 1.1, '#406775')
        + '</g>'
        + bubble(176, 141, 'note', '#DBEDE5');
    }

    function cheekySkate() {
      return '<g transform="rotate(-15 155 171)">'
        + line('M142 176L142 182M167 176L167 182', '#435C68', 2.6)
        + dot(142, 183.4, 4.4, '#715992') + dot(167, 183.4, 4.4, '#715992')
        + dot(142, 183.4, 1.5, cream) + dot(167, 183.4, 1.5, cream)
        + path('M129 166Q132 170 141 168L164 166Q171 166 175 161Q179 161 178 165Q175 172 170 174Q157 179 139 177Q131 175 126 170Q125 167 129 166Z', '#C69A6B')
        + path('M129 163Q132 167 141 165L164 163Q171 163 175 158Q179 158 178 162Q175 169 170 171Q157 176 139 174Q131 172 126 167Q125 164 129 163Z', '#63AAAB')
        + line('M129 166Q133 170 143 169L168 166Q173 164 175 162', '#9DD5CB', 1.35)
        + eye(147, 168) + line('M159 167Q161 165 163 166M152 170Q155 172 158 169', ink, 1.24)
        + '</g>'
        + line('M126 156L134 152M123 162L128 160M174 151L182 147', '#E3A05B', 1.8)
        + bubble(177, 137, 'sparkle');
    }

    function bouncyBasketball() {
      return '<g transform="rotate(12 153 169)">'
        + dot(153, 168, 17.5, '#DB825B')
        + path('M137 167Q142 150 156 151Q167 153 170 162Q158 158 145 170Z', '#F0A46A')
        + line('M136 167Q153 163 170 166M154 151Q149 168 153 185M139 157Q153 167 139 177M166 156Q154 167 166 179', '#8F545A', 1.85)
        + oval(145, 169, 3.35, 2.55, '#F0A46A') + oval(161, 168.5, 3.35, 2.55, '#F0A46A')
        + eye(145, 168.5) + eye(161, 168)
        + line('M149 174Q154 178 159 173', ink, 1.3)
        + '</g>'
        + line('M146 189L144 193M154 190V194M161 188L165 191', '#B36D69', 1.5)
        + bubble(177, 142, 'target', '#FFE6C5');
    }

    function pocketPinball() {
      return path('M133 174L139 151H166L173 174L171 185H136Z', '#8E64A8', 'stroke="#655284" stroke-width="1.45"')
        + path('M140 154H164L169 174H135Z', '#DB9ABC') + path('M144 156H160L164 171H140Z', '#53486E')
        + path('M138 176H169V182H137Z', '#E2AF75')
        + dot(146, 161, 2.35, '#A6DBD4') + dot(158, 161, 2.35, '#A6DBD4')
        + dot(146.2, 161, .8, '#424163') + dot(158.2, 161, .8, '#424163')
        + sparkle(152, 165, 2.4, '#FBE2A1')
        + line('M145 169L149 171M159 170L155 172', '#EAA6B9', 1.6)
        + dot(168.5, 178.6, 1.35, '#C8797F')
        + line('M141 185L139 189M168 185L169 189M130 160L135 157', '#655284', 1.6)
        + bubble(176, 139, 'alert', '#F8E2CD');
    }

    function goldenTrophy() {
      return line('M142 153H135Q133 166 145 168M165 153H172Q175 166 162 168', '#BF7F54', 3.15)
        + path('M140 150H168L166 164Q164 174 156 176L157 181H163L165 185H143L145 181H151L152 176Q143 174 142 164Z', '#E6B25F', 'stroke="#AC7753" stroke-width="1.4"')
        + path('M144 154H163Q162 168 154 171Q146 169 144 154Z', '#F6D990')
        + eye(149, 159) + eye(159, 159)
        + line('M151 164Q154 167 157 164', '#9E6B5A', 1.12)
        + box(143, 183, 22, 4.7, 1, '#835D7E') + box(149, 183.6, 10, 2.1, .6, '#E6B25F')
        + sparkle(137, 148, 3.7, '#E4A84D') + bubble(176, 140, 'heart', '#F8E2D9');
    }

    function prankWalkie() {
      return '<g transform="rotate(-9 152 171)">'
        + line('M144 153L143 139', '#514764', 3.1)
        + dot(143, 139, 1.7, '#F4C581') + box(148, 150, 6, 5, 1, '#B87993')
        + box(137, 153, 29, 33, 5.4, '#5C7B93') + box(138.5, 153, 25.9, 30, 4.3, '#81A2AF')
        + box(142.5, 157, 18, 12, 2.2, '#CCE3BD')
        + eye(147, 161.5) + line('M154.5 162Q156 160.5 157.5 161.6M150 165Q152 167 154 164.5', '#5F6380', 1.05)
        + line('M144.5 173.5H158.5M144.5 176H158.5M144.5 178.5H158.5', '#586984', 1.3)
        + box(135.5, 159, 3, 8, 1, '#D28297') + dot(160, 181, 1.3, cream)
        + '</g>'
        + line('M151 143Q154 144 154 148M154 140Q159 142 159 147', '#B384AA', 1.27)
        + bubble(177, 142, 'speech', '#E6ECF0');
    }

    const sceneReferences = [
      { id: 'de-vingt-faces', slot: 'pet', draw: twentySidedDie },
      { id: 'mini-synthe', slot: 'pet', draw: tinySynth },
      { id: 'oeuf-a-pixels', slot: 'pet', draw: pixelEgg },
      { id: 'carte-lunaire', slot: 'pet', draw: lunarCard },
      { id: 'cassette-pop', slot: 'pet', draw: popCassette },
      { id: 'skate-malicieux', slot: 'pet', draw: cheekySkate },
      { id: 'ballon-basket', slot: 'pet', draw: bouncyBasketball },
      { id: 'flipper-de-poche', slot: 'pet', draw: pocketPinball },
      { id: 'trophee-enjoue', slot: 'pet', draw: goldenTrophy },
      { id: 'talkie-farceur', slot: 'pet', draw: prankWalkie },
    ];

    options.push(...sceneReferences);
  }

  {
    const ink = '#373248';
    const paper = '#FFF9EC';
    const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
    const line = (d, stroke = ink, width = 1.8) => path(d, 'none', `stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
    const dot = (x, y, radius, fill = ink) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`;
    const oval = (cx, cy, rx, ry, fill) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
    const rect = (x, y, width, height, rx, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}"/>`;
    const points = (x, y, spacing = 5) => dot(x - spacing, y, 1.8) + dot(x + spacing, y, 1.8);
    const sparkle = (x, y, color) => path(`M${x} ${y - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`, color);
    const bubble = (symbol, tint = paper) =>
      path('M159 130Q159 124 166 124H176Q183 124 183 131V134Q183 140 176 140H171L163 145L164 139Q159 138 159 132Z', tint)
      + line('M159 130Q159 124 166 124H176Q183 124 183 131V134Q183 140 176 140H171L163 145L164 139Q159 138 159 132Z', ink, 1.1)
      + symbol;

    const objetsExpressifs = [
      {
        id: 'crayon-a-idees', slot: 'pet',
        draw: () => oval(152, 187, 16, 3.5, '#40324E40')
          + '<g transform="rotate(19 151 167)">'
          + rect(144, 147, 15, 41, 5, '#FFBD55') + rect(144, 145, 15, 10, 4, '#EB819C')
          + rect(144, 151, 15, 5, 1, '#B1BAC4') + rect(146, 156, 3, 23, 1, '#FFE28E')
          + path('M144 181H159L151.5 193Z', '#F3D0A1')
          + path('M148.8 188H154.2L151.5 193Z', ink)
          + line('M146 166H157', ink, 1)
          + dot(148, 166, 2.3, '#FFF3D1') + dot(155, 166, 2.3, '#FFF3D1')
          + points(151.5, 166, 3.5) + line('M149 173Q151.5 176 154 173', ink, 1.2) + '</g>'
          + bubble(path('M167 130Q167 127 171 127Q175 127 175 130Q175 132 173 134V135H169V134Q167 132 167 130Z', '#F4BE38')
          + line('M170 137H172M165 130H164M177 130H178', ink, 1)),
      },
      {
        id: 'cactus-punk', slot: 'pet',
        draw: () => oval(150, 189, 19, 3.5, '#40324E40')
          + line('M144 167Q133 166 135 155M158 162Q169 163 168 153', '#6FA676', 6)
          + rect(141, 147, 19, 28, 8, '#5C9E71')
          + line('M145 153V164M151 150V158M155 154V165', '#BEE2A2', 1.4)
          + path('M142 149L144 143L149 147L152 140L155 147L161 143L159 151Z', '#EA7797')
          + points(151, 161, 4.6) + line('M149 166Q152 164 155 167', ink, 1.1)
          + path('M135 172H165L162 187Q161 191 157 191H143Q140 191 139 187Z', '#CD7352')
          + rect(134, 172, 32, 6, 2.5, '#E49B76')
          + line('M146 182L154 187M154 182L146 187', '#FFF0D7', 1.4)
          + bubble(line('M169 128L173 128L171 132L175 132L169 137L170 133L167 133Z', '#91477F', 1.1), '#F8E8F4'),
      },
      {
        id: 'roller-fanfaron', slot: 'pet',
        draw: () => oval(151, 187, 21, 3.5, '#40324E40')
          + path('M136 148H154V161L160 166Q171 166 173 174V178H133V172L136 161Z', '#B36AB6')
          + path('M137 149H148L146 158L142 162L139 169L134 172L137 159Z', '#E3A4CD')
          + rect(132, 175, 42, 5, 2.5, '#F1DEB4')
          + [139, 148, 159, 168].map(x => dot(x, 183, 3.5, '#EE9268') + dot(x, 183, 1, paper)).join('')
          + line('M145 155H154M145 159H155M147 163H157', '#FFEFC6', 1.6)
          + points(161, 170, 3.7) + line('M159 174Q161 176 164 174', ink, 1)
          + bubble(sparkle(171, 132, '#DB695C') + dot(177, 129, 1, '#B36AB6')),
      },
      {
        id: 'pelote-reveuse', slot: 'pet',
        draw: () => oval(153, 188, 21, 3, '#40324E40')
          + line('M166 182Q179 182 172 189Q167 192 164 188', '#A975A7', 2)
          + line('M143 165L163 143M160 163L148 143', '#A3704D', 2.2)
          + dot(163, 143, 1.7, '#C9906C') + dot(148, 143, 1.7, '#C9906C')
          + oval(153, 173, 18, 14, '#C791BC')
          + line('M138 171Q150 160 167 169M140 179Q152 169 170 175M145 184Q158 174 167 179M145 162L162 182', '#F2C6D9', 1.6)
          + line('M146 173Q148 170 150 173M156 173Q158 170 160 173M151 178Q153 179 155 178', ink, 1.4)
          + bubble(dot(167, 133, 1.2, '#A1689B') + dot(171, 133, 1.2, '#A1689B') + dot(175, 133, 1.2, '#A1689B')),
      },
      {
        id: 'projecteur-bavard', slot: 'pet',
        draw: () => oval(153, 188, 19, 3.7, '#40324E40')
          + dot(146, 151, 7.7, '#75738C') + dot(160, 149, 9.2, '#7C7892')
          + [[146, 151, 4.1], [160, 149, 5.2]].map(([x,y,r]) => dot(x, y, 1.4, '#E5CFBC')
            + [0, 120, 240].map(angle => dot(x + Math.cos(angle * Math.PI / 180) * r, y + Math.sin(angle * Math.PI / 180) * r, 1.5, paper)).join('')).join('')
          + rect(137, 156, 32, 23, 5, '#4D4F68')
          + rect(165, 162, 7, 9, 2, '#76758D') + dot(169, 166.5, 2.3, '#FBD971')
          + path('M172 164L182 157V176L172 169Z', '#F9DA7255')
          + points(149, 167, 4.8) + line('M146 172Q149 175 152 172', '#FFF5CB', 1.6)
          + line('M144 178L140 187M159 178L163 187', '#4D4F68', 2.6)
          + bubble(path('M168 127L176 132L168 137Z', '#DC7D60')),
      },
      {
        id: 'croissant-bougon', slot: 'pet',
        draw: () => oval(153, 185, 22, 3.8, '#40324E40')
          + path('M130 170Q132 152 149 151Q166 148 176 164Q179 171 174 178Q170 171 163 171Q157 184 144 177Q138 176 133 179Z', '#D98C45')
          + path('M133 168Q139 152 151 152Q164 151 173 162Q165 160 159 164Q155 177 144 172Q138 171 134 174Z', '#EDB969')
          + line('M143 155Q140 161 143 166M152 152Q148 159 151 165M161 154Q156 159 159 164', '#C07539', 1.65)
          + points(152, 170, 5) + line('M145 166L149 168M159 166L155 168M150 175Q152 173 154 175', ink, 1.35)
          + bubble(line('M165 133L168 130L171 133L174 130L177 133', '#8F5944', 1.4)),
      },
    ];

    options.push(...objetsExpressifs);
  }

  return options;
}
