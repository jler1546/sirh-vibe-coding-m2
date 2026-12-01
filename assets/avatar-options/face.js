// Traits, expressions et ornements du visage.
export const faceOptions = [];

{
  // Options de visage sur la grille 200 × 200 du studio avatar.
  const INK = '#2B2433';
  const fill = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') => fill(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const oval = (x, y, rx, ry, color) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
  const both = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  const faceVariety = [
    {
      id: 'reflets-nacres',

      slot: 'cheeks',
      draw({ shade }) {
        return both(line('M73 109Q76 105 82 106', shade, 3.8, 'opacity=".32"')
          + line('M74 108Q77 105 81.5 106', '#FFF1D0', 2.2, 'opacity=".78"')
          + line('M76.5 112Q78.5 111 80.5 111', '#F6CED4', 1.4, 'opacity=".74"'));
      },
    },
    {
      id: 'lunes-joues',

      slot: 'cheeks',
      draw() {
        return fill('M79 102C74 103 72 109 75 113C78 116 84 114 86 110C81 111 77 107 79 102Z', '#BEE2DC', 'stroke="#5B717E" stroke-width="1"')
          + dot(85, 104.5, 1.4, '#FFF1C8')
          + dot(115, 107, 1.3, '#FFF1C8')
          + fill('M120 105A4 4 0 0 1 124 109A4 4 0 0 1 120 113Z', '#BEE2DC', 'stroke="#5B717E" stroke-width=".8"')
          + dot(128, 110.8, 2.2, '#DAC9F1');
      },
    },
    {
      id: 'regard-en-coin',

      slot: 'eyes',
      draw({ eyes }) {
        const eye = x => oval(x, 94.4, 8.6, 6.8, '#FFFDF9')
          + dot(x + 3.5, 93.9, 4.7, eyes)
          + dot(x + 4.3, 93.9, 2.3, INK)
          + dot(x + 4.5, 92.4, 1.1, '#FFFDF9')
          + line(`M${x - 8.5} 93C${x - 6} 86.9 ${x + 5.3} 86.2 ${x + 8.8} 92.3`, INK, 2.25);
        return eye(84) + eye(116);
      },
    },
    {
      id: 'yeux-tourbillon',

      slot: 'eyes',
      draw({ eyes }) {
        return both(oval(84, 94.2, 8.9, 8.6, '#FFF9F2')
          + dot(84.3, 94.2, 6.2, '#D7C6EB')
          + line('M80 96.6C77.7 92 83.3 89.2 86.8 91.8C90.4 94.8 86.4 98.5 83.3 96.5C81.2 95.1 83.3 92.9 85 94.2', eyes, 1.85)
          + line('M75.8 92Q77.7 85.7 84 85.7Q90.3 85.7 92.4 92', INK, 2.15)
          + dot(88.5, 89.9, 1.2, '#FFF9F2'));
      },
    },
    {
      id: 'moue-de-cote',

      slot: 'mouth',
      draw({ lip, lipFill, shade }) {
        return fill('M92.6 116.9C96.4 112.6 100.6 113.1 103.5 115.1C106.3 116.5 108.1 116 110.2 115.3C108.8 119.5 104.8 120.9 100.7 119.4Z', lipFill, 'opacity=".75"')
          + line('M92.6 116.9C96.4 114.2 100 115.8 103 117.1C105.5 118.1 108.5 117.1 110.2 115.3', lip, 2.2)
          + line('M94 111.6Q91.9 112.1 91 113.5', shade, 1.35);
      },
    },
    {
      id: 'sourire-une-dent',

      slot: 'mouth',
      draw({ lip, lipFill }) {
        return fill('M88.7 114.7C94.6 117.6 103.9 117.5 111.7 113.7C110.4 123 106.3 126 100.2 126C94.8 126 90.7 123 88.7 114.7Z', '#6D3040')
          + fill('M96.4 116.7L100.4 117L100 120.5Q98 122 95.9 120.1Z', '#FFF9EB')
          + oval(103.8, 123.6, 3.2, 1.5, lipFill)
          + line('M88.7 114.7C94.6 117.6 103.9 117.5 111.7 113.7', lip, 1.75);
      },
    },
    {
      id: 'sourcil-leve',

      slot: 'brows',
      draw({ brow }) {
        return fill('M75.2 82.4C79.1 73.9 86.8 72.9 92.5 77.3L91.6 79.9C86.4 76.9 81.2 77.4 76.3 84.1Z', brow)
          + fill('M108 81.1C112.1 78.9 119.1 79 124.3 82.1L123.3 84.2Q115.7 81.9 108.2 84Z', brow);
      },
    },
    {
      id: 'favoris-retro',

      slot: 'beard',
      draw({ hair, hairShade }) {
        return both(fill('M66.8 98.4Q70.3 99.3 73.8 98.3L74.4 110.5C75 116.1 77.2 120.4 80.2 123.2C75.8 122.8 72.4 120.4 70.7 115.8C68.5 110.2 67.5 104 66.8 98.4Z', hair)
          + line('M70.5 103.2Q71.1 111.8 74.2 116.8', hairShade, 1.55));
      },
    },
  ];

  faceOptions.push(...faceVariety);
}

{
  // Options de visage dessinées sur la grille 200 × 200 du studio avatar.
  const INK = '#2B2433';
  const fill = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') => fill(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, r, color, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`;
  const oval = (x, y, rx, ry, color, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" ${extra}/>`;
  const both = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  const faceSeriesThree = [
    {
      id: 'cicatrice-en-arc',

      slot: 'cheeks',
      draw({ shade }) {
        return line('M124.4 103.4Q118.2 107.2 117.1 115.3', shade, 3.2, 'opacity=".68"')
          + line('M123.6 103.2Q117.5 106.9 116.9 114.5', '#642D45', 1.35, 'opacity=".47"')
          + line('M121.4 105.5Q119.2 108.1 118.4 111.2', '#FFF0D7', .8, 'opacity=".54"');
      },
    },
    {
      id: 'regard-serein',

      slot: 'eyes',
      draw({ eyes, shade }) {
        return both(fill('M75 94.2C79.4 90 89.2 90.2 93 94.4C88.8 100.6 79.4 100.4 75 94.2Z', '#FFF9EF')
          + oval(84.2, 94.3, 4.65, 3.9, eyes)
          + dot(84.2, 94.5, 2.15, INK) + dot(85.7, 93.2, 1, '#FFF9EF')
          + line('M75 94.3C79.9 90 89.1 90.4 93 94.6', INK, 2.15)
          + line('M78 99.3Q84 102.2 90 99.4', shade, 1.3, 'opacity=".66"'));
      },
    },
    {
      id: 'sourcils-fendus',

      slot: 'brows',
      draw({ brow }) {
        return fill('M74.8 82.4Q76.6 79.6 80.4 78.9L79.3 82.8Q76.7 83.3 75.5 84.9Z', brow)
          + fill('M82.1 78.6Q87.6 77.1 92.4 78.8L92 82.4Q86.5 81.5 81.3 82.5Z', brow)
          + fill('M107.6 78.8Q117.8 76.6 125.2 82.4L124.5 84.9Q118.6 81.1 108 82.4Z', brow);
      },
    },
    {
      id: 'sourire-diasteme',

      slot: 'mouth',
      draw({ lip, lipFill }) {
        return fill('M88.5 113.8Q100 117.4 111.5 113.8Q110 124.3 100 125.1Q90 124.3 88.5 113.8Z', '#602C3D')
          + fill('M90.8 114.7Q94.6 115.7 99 115.8L98.8 119.9Q96.4 121.1 94.5 119.5Q92.3 119.4 90.8 117.1Z', '#FFF8EA')
          + fill('M109.2 114.7Q105.4 115.7 101 115.8L101.2 119.9Q103.6 121.1 105.5 119.5Q107.7 119.4 109.2 117.1Z', '#FFF8EA')
          + oval(100, 122.6, 4.2, 1.15, lipFill)
          + line('M88.5 113.8Q100 117.4 111.5 113.8', lip, 1.55);
      },
    },
    {
      id: 'plis-du-sourire',

      slot: 'cheeks',
      draw({ shade }) {
        return both(line('M90.8 108.2Q87.6 111.2 87.6 115.3', shade, 1.65, 'opacity=".87"')
          + line('M77.6 101.2Q75.6 101.6 74.4 103.1M78.2 103.4L76.5 104.8', shade, 1.2, 'opacity=".72"')
          + line('M87 116.9L86.7 118', shade, 1.1, 'opacity=".62"'));
      },
    },
    {
      id: 'barbe-trois-jours',

      slot: 'beard',
      draw({ hair, hairShade }) {
        const points = [
          [68, 105], [70, 109], [73, 113], [72, 117], [76, 118], [76, 122], [80, 120],
          [81, 124], [84, 125], [85, 128], [88, 130], [91, 128], [93, 132], [96, 129],
          [97, 134], [89, 113], [92, 111], [95, 111],
        ];
        const stubble = points.map(([x, y], i) => dot(x, y, 0.63 + (i % 3) * .22, i % 4 === 0 ? hairShade : hair)).join('');
        return `<g opacity=".62">${both(stubble)}${dot(100.3, 131.5, .82, hair)}${dot(100, 128.4, .65, hairShade)}</g>`;
      },
    },
  ];

  faceOptions.push(...faceSeriesThree);
}

{
  // Variantes dessinées sur la grille native du studio avatar.
  const INK = '#2B2433';
  const WHITE = '#FFF9EE';
  const fill = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') => fill(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, r, color, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" ${extra}/>`;
  const oval = (x, y, rx, ry, color, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" ${extra}/>`;
  const both = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  const faceSeriesFour = [
    {
      id: 'taches-asymetriques',

      slot: 'cheeks',
      draw({ lip }) {
        const points = [
          [72, 106, 1.15], [74, 109, .9], [76, 105, 1.3], [77, 111.5, 1.2], [79.7, 107.5, 1.45],
          [82.2, 110.6, .95], [84.1, 106.3, .92], [86.8, 109.2, .7], [90, 105.5, .82], [93.7, 101.2, .65],
          [97.2, 100.1, .6], [101.4, 101, .6], [112.5, 106.9, .68], [115.6, 109.8, 1.25], [120, 107.7, .85],
        ];
        return points.map(([x, y, r], i) => dot(x, y, r, lip, `opacity="${.56 + (i % 3) * .12}"`)).join('');
      },
    },
    {
      id: 'maquillage-de-scene',

      slot: 'cheeks',
      draw() {
        return fill('M69 99C75 104 81 105 88 104C84 112 74 115 69 108Z', '#855BC2')
          + line('M70.7 103.4Q75.8 108.7 83.8 106.7', '#F6BDCC', 2)
          + dot(79.4, 111, 1, '#F5DD91')
          + fill('M111 104C120 106 126.4 103.6 131 98.9L130.2 107.5C125.8 114.2 115.1 112 111 104Z', '#6A99AE')
          + line('M115.6 106.4Q123 108.3 129.5 102.2', '#D6EBE0', 2)
          + dot(122.5, 110.8, 1, '#F5DD91');
      },
    },
    {
      id: 'coquillage-nacre',

      slot: 'cheeks',
      draw() {
        return fill('M121 105C120 102.7 117.7 102.9 117.1 104.9C114.7 104 113.6 106.2 114.7 107.6C112.7 109.3 117.9 112.3 121 113C124 112.3 129 109.4 127.4 107.7C128.4 105.8 126.4 104.1 124.8 104.8C124.4 102.7 122.2 102.8 121 105Z', '#F8DAD6', 'stroke="#A3687B" stroke-width=".92"')
          + line('M121 111.1V105.8M119.8 110.8L117.5 106.8M122.2 110.8L124.4 106.8', '#BE829B', .92)
          + dot(115.3, 102.9, 1, '#FFF5C9') + dot(127.5, 112.2, 1, '#C0E8DE');
      },
    },
    {
      id: 'regard-vers-le-haut',

      slot: 'eyes',
      draw({ eyes, shade }) {
        return both(oval(84, 94.2, 8.7, 8, WHITE)
          + dot(84.8, 90.9, 4.65, eyes)
          + dot(84.8, 89.8, 2.45, INK)
          + dot(86.7, 89.2, 1.06, WHITE)
          + line('M75.4 92.4C76.4 85.1 90.3 84.7 92.7 92', INK, 2.25)
          + line('M78 100.4Q83 102.6 89.6 100.2', shade, 1.45, 'opacity=".75"'));
      },
    },
    {
      id: 'pupilles-losanges',

      slot: 'eyes',
      draw({ eyes }) {
        return both(fill('M75.2 94.5Q78.2 86.8 84 86.8Q90 86.8 92.6 94.5Q90 101 84 101Q78.2 101 75.2 94.5Z', WHITE)
          + dot(84, 94.4, 5.85, eyes)
          + fill('M84 89.4L87.9 94.1L84 99.3L80.2 94.1Z', INK)
          + fill('M84.1 90.5L86.7 93.7L84.6 93.3L83.3 94.2Z', '#FFF1B9')
          + dot(81.2, 94.9, .77, WHITE)
          + line('M75.1 93.8C77.7 85.3 90.3 85.3 92.7 93.8', INK, 2.25));
      },
    },
    {
      id: 'regard-cils-bas',

      slot: 'eyes',
      draw({ eyes, shade }) {
        return both(fill('M75.5 94Q84 89.6 92.6 93.8Q89.8 101.7 83.9 101.7Q78.3 101.7 75.5 94Z', WHITE)
          + oval(84.1, 97.3, 4.3, 3.8, eyes)
          + dot(84.2, 98, 1.85, INK)
          + dot(82.9, 96.2, .83, WHITE)
          + line('M74.9 93.9Q83.4 89.7 92.7 93.8', INK, 2.3)
          + line('M77.6 97.8L75.4 99.7M79.9 99.7L78.6 101.9', INK, 1.15)
          + line('M77.8 90.3Q84 86.7 90 89.6', shade, 1.3, 'opacity=".78"'));
      },
    },
    {
      id: 'sourcils-plume',

      slot: 'brows',
      draw({ brow, hairLight }) {
        return both(fill('M75 82.4C77.2 79 82.4 77.3 87 77.5L89.1 76.6L88.6 78.1L91.8 78.2L91 79.4L92.8 80.4L90 81.7Q80.8 80.7 75 84Z', brow)
          + line('M77.8 82.1L80.1 79.7M81.1 81.1L83.5 78.6M84.5 80.5L87.1 78.5M88.1 80.4L90.1 79.4', hairLight, .82, 'opacity=".85"'));
      },
    },
    {
      id: 'sourcils-droits',

      slot: 'brows',
      draw({ brow }) {
        return both(fill('M75.3 81.8L78.1 78.9L90.5 78.4Q92.4 79.4 92.4 81.9L77.5 82.8Z', brow));
      },
    },
    {
      id: 'sourire-bague',

      slot: 'mouth',
      draw({ lip }) {
        return fill('M88.7 114.8Q100 116.9 111.3 114.8C109.5 122.3 105.3 125.1 100 125.1C94.7 125.1 90.5 122.3 88.7 114.8Z', '#694154')
          + fill('M89.6 115Q100 116.8 110.4 115L108.5 119.9Q100 122.1 91.5 119.9Z', WHITE)
          + line('M91.8 117.8Q100 120.3 108.2 117.8', '#74839B', .95)
          + [93, 97.5, 102.5, 107].map((x, i) => {
            const y = i === 0 || i === 3 ? 117.6 : 118.25;
            return `<rect x="${x - 1.1}" y="${y - .43}" width="2.2" height="1.85" rx=".38" fill="#8095AA"/>`
              + dot(x, y + .47, .55, '#C8D6E4');
          }).join('')
          + line('M88.7 114.8Q100 116.9 111.3 114.8', lip, 1.55);
      },
    },
    {
      id: 'bouche-entrouverte',

      slot: 'mouth',
      draw({ lip, lipFill }) {
        return fill('M91.8 117.1C95.9 114.4 98.3 114.5 100 115.3C101.6 114.5 104.2 114.3 108.2 117.1Q101 123.6 91.8 117.1Z', lipFill, 'opacity=".84"')
          + fill('M92.5 117Q100 116.1 107.5 117Q100 119.9 92.5 117Z', '#6C3546')
          + line('M96.7 117.3Q100 117.55 103.2 117.3', WHITE, .98, 'opacity=".91"')
          + line('M96.8 120.2Q100 121.05 103.5 120.1', lip, 1.08, 'opacity=".68"');
      },
    },
    {
      id: 'barbe-en-pointe',

      slot: 'beard',
      draw({ hair, hairShade, hairLight }) {
        return fill('M88.9 126.6Q94.1 127.5 100 126.1Q105.9 127.5 111.1 126.6C110.4 137.4 106.8 145.4 100 149.7C93.2 145.4 89.6 137.4 88.9 126.6Z', hair)
          + line('M93.2 130.3Q94.6 138 97.3 142.8M104.1 132.1Q103.9 137.4 102.1 143.5', hairShade, 1.6)
          + line('M98.2 132.8L99.6 137.7', hairLight, 1, 'opacity=".55"');
      },
    },
    {
      id: 'moustache-crayon',

      slot: 'beard',
      draw({ hair }) {
        return both(fill('M89.2 113.5Q92.6 110.4 97.8 110.55Q99.3 110.7 99 112.7Q94.1 111.84 89.8 114.3Z', hair));
      },
    },
  ];

  faceOptions.push(...faceSeriesFour);
}

{
  // Références de style originales sur la grille native du studio avatar.
  const INK = '#2B2433';
  const fill = (d, color, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`;
  const line = (d, color, width, extra = '') => fill(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
  const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const both = fragment => fragment + `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;

  const faceReferences = [
    {
      id: 'goth-larmes-encre',

      slot: 'cheeks',
      draw() {
        return fill('M76.8 102.1C75.8 106 71.9 109.9 72.3 113.1C72.7 116 74.4 117.1 76.9 117.1C79.4 117.1 81.1 115.1 81 112.6C80.8 110.1 77.8 106.3 76.8 102.1Z', '#30243D')
          + line('M74.9 111.5Q74 113.6 75.8 114.2', '#A28DB4', 1.4)
          + fill('M124.1 103.2Q121.1 107.9 121.1 109.9A3 3 0 0 0 127.1 109.9Q127.1 107.9 124.1 103.2Z', '#30243D')
          + dot(123.3, 110.1, .73, '#A28DB4') + dot(125.1, 115, .95, '#30243D');
      },
    },
    {
      id: 'disco-miroirs',

      slot: 'cheeks',
      draw() {
        const tile = (x, y, size, color) => fill(`M${x} ${y - size}L${x + size} ${y}L${x} ${y + size}L${x - size} ${y}Z`, color, 'stroke="#594B85" stroke-width=".58"');
        return both(tile(72, 108.5, 2.8, '#B3D4EF')
          + tile(77.9, 109, 3.3, '#EEE4F5') + tile(84, 107.5, 2.65, '#D7B5EB')
          + tile(78.1, 114, 2.15, '#98C2DC') + line('M76.8 108.8L78.7 107.6', '#fff', .85));
      },
    },
    {
      id: 'bd-bulle',

      slot: 'cheeks',
      draw() {
        return fill('M68.3 108C68.3 105.3 72 103.3 76.4 103.3C82.2 103.3 86 105.1 86 108.2C86 111 82.4 112.5 77.7 112.5L72.5 115.6L73.1 112C70.3 111.6 68.3 110 68.3 108Z', '#FFF2C8', 'stroke="#332B42" stroke-width="1.15"')
          + [73.3, 77.2, 81.1].map(x => dot(x, 108, .9, INK)).join('')
          + line('M118.3 103.7L122.5 105.5M119.7 108.5L127.3 108.6M118.6 112.3L123.9 114', '#A14F63', 1.85);
      },
    },
    {
      id: 'vies-pixel',

      slot: 'cheeks',
      draw() {
        return fill('M72 104H76V106H78V104H82V106H84V111H82V113H80V115H78V117H76V115H74V113H72V111H70V106H72Z', '#DB5D84', 'stroke="#51273E" stroke-width=".8"')
          + fill('M72 106H74V108H72ZM74 108H76V110H74Z', '#FFDAD8')
          + fill('M120 104H123V107H126V110H123V113H120V110H117V107H120Z', '#FFF2A2', 'stroke="#A56B48" stroke-width=".8"')
          + fill('M128 113H130V115H128ZM114 103H116V105H114Z', '#C7EBD9');
      },
    },
    {
      id: 'dj-equaliseur',

      slot: 'cheeks',
      draw() {
        const equalizer = (side, heights, colors) => heights.map((height, i) => line(
          `M${side + i * 3.4} 114V${114 - height}`, colors[i], 2.3,
        )).join('');
        return line('M69 114H86M113 114H130', '#373249', 3.1)
          + equalizer(71, [4.1, 8.3, 12, 6.8, 3.6], ['#8FE9D7', '#71BAD3', '#C6B3F0', '#F6A2C0', '#FFE18A'])
          + equalizer(115, [3, 7.6, 9.5, 6.1, 3.6], ['#FFE18A', '#F6A2C0', '#C6B3F0', '#71BAD3', '#8FE9D7']);
      },
    },
    {
      id: 'cosplay-ecailles',

      slot: 'cheeks',
      draw() {
        const scale = (x, y, color) => fill(`M${x - 3.4} ${y}Q${x} ${y - 4.7} ${x + 3.4} ${y}Q${x + 2.7} ${y + 3.9} ${x} ${y + 4.8}Q${x - 2.7} ${y + 3.9} ${x - 3.4} ${y}Z`, color, 'stroke="#40696A" stroke-width=".85"');
        return scale(74.6, 104.7, '#C7E4B7') + scale(81.3, 107, '#9BD7C9')
          + scale(76.4, 112.5, '#8FC5CA') + dot(74.8, 104, .9, '#FFF3C1')
          + scale(122.5, 105, '#9BD7C9') + scale(128, 109.5, '#C7E4B7')
          + scale(120.9, 112.8, '#8FC5CA') + dot(122.5, 104.3, .9, '#FFF3C1');
      },
    },
    {
      id: 'punk-arcade',

      slot: 'brows',
      draw({ brow }) {
        return both(fill('M74.9 82.6Q80.8 76.8 92.4 78.9L92 82.5Q82.7 80.4 75.7 85Z', brow))
          + line('M120 77.1C123.4 76.7 124.1 82.4 121.9 84.9M124.2 77.3C127.6 77.4 128.1 83.1 125.8 86.1', '#53616C', 2.35)
          + line('M120.4 77.1C123.1 77.9 123 82.8 121.8 84.5M124.1 77.6C126.9 78.3 127.2 83.4 125.8 85.7', '#D6EBF0', 1.35)
          + dot(121.6, 84.45, 1.31, '#C5DBE6') + dot(125.65, 85.7, 1.25, '#C5DBE6');
      },
    },
    {
      id: 'cabaret-trait-double',

      slot: 'brows',
      draw({ brow }) {
        return both(fill('M74.3 82.7C78.2 76.8 85.7 75.8 92.1 79.1L91.2 81.7Q83.4 77.9 74.3 82.7Z', brow)
          + line('M74.7 84.8Q80.5 80.3 88.3 81.5', '#B25579', 1.48)
          + line('M73.6 85.7L76.4 84.3', '#F2D78E', 1.03)
          + dot(72.5, 86.3, .95, '#F2D78E'));
      },
    },
  ];

  faceOptions.push(...faceReferences);
}
