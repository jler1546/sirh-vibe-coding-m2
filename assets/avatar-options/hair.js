// Coiffures complémentaires du studio.
export const hairOptions = [];

{
  const accents = ['#F18276', '#8576CF', '#EC9CBE', '#97C9BA'];
  // Quatre propositions de coiffure pour la maquette. Repères du portrait : 200 × 200.
  const fill = (d, color) => `<path d="${d}" fill="${color}"/>`;
  const line = (d, color, width, opacity = 1) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  const dot = (x, y, radius, color) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"/>`;
  const hexColor = (color, fallback) => (typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback);

  function blend(hex, target, amount) {
    const color = parseInt(hex.slice(1), 16);
    return '#' + [16, 8, 0].map(shift => {
      const channel = (color >> shift) & 255;
      return Math.round(channel + (target - channel) * amount).toString(16).padStart(2, '0');
    }).join('');
  }

  function colors({ hairColor, accent } = {}) {
    const hair = hexColor(hairColor, '#543361');
    return {
      hair,
      shade: blend(hair, 14, 0.28),
      light: blend(hair, 255, 0.36),
      accent: hexColor(accent, '#EFA677'),
    };
  }

  const hairConcepts = [
    {
      id: 'meche-comete',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M59 96C54 70 62 51 84 42C106 33 132 42 152 19C156 42 147 55 133 63C141 70 142 83 140 95H135C133 83 128 74 119 67C101 78 86 76 71 71C66 78 64 87 64 96Z', hair)
          + fill('M64 71C82 51 112 57 132 46C143 40 148 31 152 19C154 32 148 47 138 54C115 72 88 61 64 79Z', accent)
          + line('M70 62C86 47 105 48 122 44', light, 2.5)
          + line('M72 71C89 73 107 72 117 67', shade, 2.1);
      },
    },
    {
      id: 'tresse-ruban',


      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M63 74C46 83 47 93 51 100C43 106 45 116 49 120C43 125 43 133 46 139C42 143 41 151 45 157C41 163 43 170 46 174C53 172 59 163 54 157C61 152 60 144 54 139C63 133 62 124 56 119C63 114 64 104 59 100C66 96 71 86 67 79Z', shade)
          + fill('M63 77C45 90 60 99 50 106C45 111 47 117 52 120C48 124 46 131 49 137C45 143 45 152 48 156C52 153 55 151 54 146L51 140C58 134 58 128 53 121C60 114 59 107 56 102C62 99 66 86 63 77Z', hair)
          + line('M52 93L60 99M48 113L55 120M47 132L53 139M46 147L53 154', light, 2)
          + fill('M60 92C56 60 74 42 100 42C126 42 143 60 140 93L135 96C132 81 126 71 114 67C103 69 95 63 91 56C82 65 73 70 67 77L64 95Z', hair)
          + line('M88 51C80 54 73 61 69 68M96 51C102 57 109 59 119 60', light, 2.1)
          + fill('M49 155C40 143 30 147 34 153C35 157 42 158 45 158C38 160 35 165 38 171L43 168L49 160C52 164 55 170 60 170L56 163L52 158C62 157 64 149 59 148C54 147 51 152 49 155Z', accent)
          + line('M42 154L48 157L57 152', '#FFFFFF', 1.2, 0.55)
          + dot(49, 157.5, 2.6, accent);
      },
    },
    {
      id: 'carre-damier',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M54 132L55 75C56 55 75 37 97 37H109C131 37 146 52 146 76L146 133L130 133L130 106C130 89 128 81 125 77L73 77C69 89 68 101 68 116V133Z', hair)
          + fill('M55 108H68V133H54Z', shade)
          + fill('M131 109H146V133H130Z', shade)
          + fill('M63 56C66 52 70 49 74 46H88V55H74V66H87V77H73L70 85H57V74C57 67 59 61 63 56Z', accent)
          + fill('M88 44H101V55H88ZM101 55H114V66H101ZM88 66H101V77H88ZM114 66H127V77H114Z', accent)
          + line('M90 41C108 39 122 43 131 51M140 112V127M60 114V127', light, 2.1, 0.8);
      },
    },
    {
      id: 'boucles-ressort',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M61 94C57 90 59 83 57 78C49 70 51 59 58 54C56 44 66 36 75 37C79 25 94 22 103 29C112 18 131 25 132 36C144 36 152 45 149 56C160 63 156 78 145 82C148 94 143 101 135 104C138 94 134 83 129 75C125 67 120 64 115 64C107 75 95 75 89 64C82 72 76 73 69 71C67 80 66 88 67 98Z', hair)
          + line('M71 68C62 70 60 61 65 57C74 54 76 64 70 76C64 86 62 90 62 100C62 115 50 121 43 113C38 107 43 99 49 102C53 104 52 108 49 110M140 58C149 58 153 67 147 73C140 80 135 87 137 95C139 103 145 109 150 103C154 98 152 93 148 94', shade, 7.5)
          + line('M71 68C62 70 60 61 65 57C74 54 76 64 70 76C64 86 62 90 62 100C62 115 50 121 43 113C38 107 43 99 49 102C53 104 52 108 49 110M140 58C149 58 153 67 147 73C140 80 135 87 137 95C139 103 145 109 150 103C154 98 152 93 148 94', hair, 4)
          + line('M78 53C64 49 72 37 83 40C95 44 91 55 85 55M101 52C91 42 100 31 111 34C122 38 117 48 111 48', light, 3.2)
          + line('M123 61C115 58 119 47 126 47C135 48 137 55 132 59', accent, 3.2);
      },
    },
  ];

  hairOptions.push(...hairConcepts.map((option, index) => ({
    ...option,
    slot: 'hair',
    accent: accents[index],
    vol: option.id === 'meche-comete' || option.id === 'boucles-ressort',
  })));
}

{
  // Coiffures de la maquette dessinées sur les mêmes repères 200 × 200 que le portrait.
  const fill = (path, color, opacity = 1) => `<path d="${path}" fill="${color}" opacity="${opacity}"/>`;
  const line = (path, color, width, opacity = 1) =>
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  const ellipse = (x, y, rx, ry, color, angle = 0) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" transform="rotate(${angle} ${x} ${y})"/>`;
  const hexColor = (color, fallback) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback;

  function colors({ hairColor, accent, hairShade, hairLight } = {}) {
    const hair = hexColor(hairColor, '#47301F');
    const rgb = parseInt(hair.slice(1), 16);
    const mix = (target, amount) => '#' + [16, 8, 0].map(shift => {
      const channel = (rgb >> shift) & 255;
      return Math.round(channel + (target - channel) * amount).toString(16).padStart(2, '0');
    }).join('');
    return {
      hair,
      shade: hexColor(hairShade, mix(22, .28)),
      light: hexColor(hairLight, mix(255, .33)),
      accent: hexColor(accent, '#E9B949'),
    };
  }

  const knotPlacement = [[60, 53, -33], [76, 35, -20], [100, 28, 4], [124, 35, 18], [141, 54, 34]];
  const knots = (hair, shade, light) => knotPlacement.map(([x, y, angle]) =>
    `<g transform="translate(${x} ${y}) rotate(${angle})">`
     + fill('M-8 9C-11 5 -10 1 -7 -1C-11 -7 -7 -11 -3 -12C1 -17 9 -14 10 -9C14 -6 13 -1 9 2C13 6 8 10 5 10Z', shade)
     + fill('M-8 6C-10 2 -7 0 -4 -2C-8 -7 -5 -11 -1 -11C2 -15 7 -12 8 -8C12 -5 11 -2 6 1C10 4 7 8 3 8Z', hair)
     + line('M-5 5Q2 6 6 2M-5 -3Q2 0 7 -4M-2 -9Q3 -7 6 -9', light, 1.7)
     + '</g>').join('');

  const crownBraid = [
    [65, 78, -70], [69, 68, -57], [75, 58, -45], [83, 51, -33], [94, 47, -15], [105, 47, 8],
    [116, 50, 23], [126, 57, 35], [133, 66, 54], [137, 77, 66],
  ];

  const hairVariety = [
    {
      id: 'noeuds-bantous',

      vol: 1,
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M61 94C57 64 77 41 100 41C124 41 144 64 139 94L135 96C131 85 130 72 120 67C112 70 104 65 100 60C96 65 88 70 80 67C70 73 67 83 65 96Z', hair)
          + line('M67 71L75 58M80 66L84 47M100 60V44M120 66L116 47M133 71L125 57', light, 1.7, .74)
          + line('M62 65L60 57M75 52L77 39M100 46V34M125 52L123 39M139 65L142 57', hair, 8)
          + knots(hair, shade, light)
          + line('M56 59L62 62M140 62L146 58', accent, 2.4);
      },
    },
    {
      id: 'degrade-graphique',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M60 99C55 77 62 54 78 46C94 37 108 39 128 47C140 56 143 72 140 94L136 94C132 77 126 68 114 66C92 69 83 69 74 68C68 76 66 86 65 98Z', hair)
          + fill('M60 99C58 89 60 75 66 68L81 62C72 73 69 84 67 98Z', light, .65)
          + fill('M60 92L68 88L66 98L60 99Z', shade, .55)
          + line('M62 88L68 81L65 79L72 72', accent, 2.25)
          + line('M82 55C94 47 108 48 123 55M78 63C92 57 108 57 116 60', light, 2.3);
      },
    },
    {
      id: 'ondes-retro',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M60 99C55 87 56 76 62 65C61 47 77 34 99 39C110 31 130 35 140 45C148 54 146 66 140 72C145 83 140 100 132 105C133 96 133 81 128 75C115 77 107 71 101 66C91 72 83 74 72 69C66 79 65 96 60 99Z', hair)
          + line('M66 62C80 45 93 47 100 50C111 55 124 44 135 51M63 74C76 58 86 57 97 60C114 65 123 53 138 60', shade, 5)
          + line('M66 60C78 47 90 45 100 48C113 53 125 43 135 49M64 72C75 59 87 55 98 58C114 62 125 52 137 57', light, 2.2, .88)
          + line('M133 73C139 81 138 91 135 94', accent, 2.4);
      },
    },
    {
      id: 'tresses-couronne',

      vol: 1,
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        const braid = crownBraid.map(([x, y, angle], index) =>
          `<g transform="translate(${x} ${y}) rotate(${angle}) scale(1 ${index % 2 ? -1 : 1})">`
          + fill('M-9 0C-8 -4 -2 -6 3 -5C10 -4 12 0 8 4C4 7 -4 6 -9 0Z', shade)
          + fill('M-8 -1C-5 -5 1 -5 5 -4C9 -3 10 0 7 3C3 5 -4 4 -8 -1Z', hair)
          + line('M-3 -2C1 0 4 0 7 -1', light, 1.7, .72)
          + '</g>').join('');
        return fill('M59 96C56 75 62 56 78 47C96 36 110 39 124 46C141 55 144 76 141 95L136 97C133 85 129 77 123 72C109 72 103 64 100 58C94 65 90 69 77 73C70 80 68 89 65 98Z', hair)
          + line('M100 46V56', shade, 2)
          + braid
          + line('M61 79L68 83M134 83L141 79', accent, 3.3);
      },
    },
    {
      id: 'queue-bulles',

      vol: 1,

      back(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M128 50C129 37 143 35 150 45C157 52 152 61 147 67C159 68 165 80 159 88C163 95 166 108 158 115C161 123 160 133 152 137C156 144 149 155 140 157C145 151 139 146 140 138C131 132 133 120 139 116C130 109 132 96 140 88C131 82 131 68 137 61Z', shade)
          + ellipse(144, 52, 10, 13, hair, 31) + ellipse(147, 77, 12, 13, hair, 11)
          + ellipse(148, 103, 13, 14, hair, -8) + ellipse(146, 127, 10, 12, hair, 14)
          + line('M137 73Q142 67 146 69M140 100Q145 94 149 96M141 124Q145 119 149 121', light, 2.2)
          + line('M138 62L150 66M140 89L156 90M139 116L155 117M141 138L151 139', accent, 3.4);
      },
      draw(options) {
        const { hair, shade, light } = colors(options);
        return fill('M60 97C55 71 62 50 86 42C107 35 130 40 139 62C144 74 143 82 140 94H135C132 77 126 67 115 64C102 67 93 72 71 73C68 81 66 91 65 97Z', hair)
          + line('M68 66C86 58 96 54 120 53M79 56C92 49 103 48 112 48', light, 2.4)
          + line('M80 68C98 66 112 58 129 60', shade, 2);
      },
    },
    {
      id: 'shag-papillon',


      back(options) {
        const { hair, shade, light } = colors(options);
        return fill('M63 81C48 94 51 115 40 125L49 126C47 139 44 148 34 154C47 154 52 153 57 149C56 158 50 164 45 169C67 166 85 154 100 150C117 154 135 166 155 169C149 162 145 156 144 149C153 155 159 156 166 154C155 148 152 140 151 127L160 123C149 112 153 93 136 81C115 66 86 67 63 81Z', shade)
          + fill('M60 106C52 119 55 134 50 148C58 145 65 138 68 129L71 146C67 154 62 161 55 164C82 154 88 144 100 140C116 145 120 155 145 164C138 159 134 153 132 145L134 129C136 139 144 146 152 149C148 136 150 120 140 106Z', hair)
          + line('M59 127Q57 139 54 144M141 127Q143 139 147 144', light, 2, .7);
      },
      draw(options) {
        const { hair, shade, light } = colors(options);
        return fill('M58 91C52 66 66 43 89 39C108 34 127 39 139 56C146 67 146 82 142 94C142 111 149 121 154 125C140 124 127 113 127 101C131 92 130 80 123 74C111 72 101 64 96 55C91 66 81 72 72 75C68 84 70 92 72 101C70 115 60 122 48 124C54 117 57 107 58 91Z', hair)
          + line('M93 48C86 59 78 65 69 69M103 48C110 59 118 63 131 68', light, 2.8)
          + line('M61 99C62 109 58 116 54 119M138 99C137 109 142 116 148 121', shade, 2.2);
      },
    },
  ];

  hairOptions.push(...hairVariety.map(option => ({ ...option, slot: 'hair' })));
}

{
  // Propositions de coiffure sur le repère 200 × 200 du portrait Synapse.
  const fill = (path, color, opacity = 1) => `<path d="${path}" fill="${color}" opacity="${opacity}"/>`;
  const line = (path, color, width, opacity = 1) =>
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  const oval = (x, y, rx, ry, color, angle = 0) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" transform="rotate(${angle} ${x} ${y})"/>`;
  const mirror = fragment => `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;
  const hexColor = (color, fallback) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback;

  function colors({ hairColor, accent, hairShade, hairLight } = {}) {
    const hair = hexColor(hairColor, '#47301F');
    const rgb = parseInt(hair.slice(1), 16);
    const mix = (target, amount) => '#' + [16, 8, 0].map(shift => {
      const channel = (rgb >> shift) & 255;
      return Math.round(channel + (target - channel) * amount).toString(16).padStart(2, '0');
    }).join('');
    return {
      hair,
      shade: hexColor(hairShade, mix(20, .30)),
      light: hexColor(hairLight, mix(255, .36)),
      silver: mix(240, .73),
      accent: hexColor(accent, '#D6957F'),
    };
  }

  const hairSeriesThree = [
    {
      id: 'twists-epaule',


      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        const long = 'M63 75C47 83 52 98 48 109C45 120 50 131 47 142C45 149 49 155 51 157';
        const short = 'M64 85C54 95 60 105 55 116C53 124 55 130 58 135';
        const strands = line(long, shade, 15) + line(long, hair, 11)
          + line('M54 92L51 98M54 104L48 111M54 115L48 122M55 126L49 133M53 138L47 145M54 148L51 152', light, 2.8, .72)
          + line(short, shade, 11) + line(short, hair, 7)
          + line('M60 101L56 105M60 111L55 116M60 122L55 127', light, 2, .75);
        return fill('M59 96C55 63 77 41 100 41C123 41 145 63 141 96H136C134 83 130 73 123 67C112 70 106 64 100 59C93 65 88 70 77 67C70 73 66 83 64 96Z', hair)
          + line('M86 46C77 51 73 59 70 65M114 46C123 51 127 59 130 65M100 44V57', light, 2, .8)
          + strands + mirror(strands) + line('M45 142L52 145M148 145L155 142', accent, 3.1);
      },
    },
    {
      id: 'bol-retro',

      draw(options) {
        const { hair, shade, light } = colors(options);
        return fill('M58 93C56 83 58 70 62 63H138C142 70 144 83 142 93L135 96C135 87 134 83 131 79H69C66 83 65 87 65 96Z', shade)
          + fill('M55 80C55 54 74 40 95 39C117 36 142 49 145 69L146 77L135 77L129 79L124 77L104 80L99 77L84 80L78 78L68 80Z', hair)
          + line('M69 61C79 49 97 46 112 49M77 67Q94 58 110 59M129 53Q137 59 138 65', light, 2.8, .74)
          + line('M75 77L81 73M93 77L97 73M117 77L121 72', shade, 1.8);
      },
    },
    {
      id: 'crete-tressee',

      vol: 1,
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        const braid = [[103, 26, -20], [99, 34, 20], [104, 42, -24], [99, 50, 23], [104, 59, -17]];
        return fill('M61 94C57 65 77 42 100 42C123 42 143 65 139 94H135C132 80 125 71 116 68L100 73L84 68C75 72 69 80 65 94Z', shade, .55)
          + line('M65 70L82 57M65 77L79 66M135 70L118 57M135 77L121 66', light, 2.1, .77)
          + fill('M82 61C82 48 84 39 88 32C91 24 96 16 104 17C119 17 123 29 120 37C118 45 119 55 120 67L111 73H91Z', shade)
          + braid.map(([x, y, angle]) => oval(x, y, 14, 7, hair, angle)
            + `<g transform="rotate(${angle} ${x} ${y})">`
            + line(`M${x - 8} ${y}Q${x} ${y - 4.7} ${x + 8} ${y}`, light, 2.5, .82) + '</g>').join('')
          + line('M91 64L108 65', accent, 3.5)
          + fill('M91 67C93 71 99 74 103 77C106 74 108 70 109 67Z', hair);
      },
    },
    {
      id: 'meches-argentees',


      back(options) {
        const { hair, shade } = colors(options);
        return fill('M61 82C57 59 76 41 100 41C124 41 143 59 139 82C139 114 151 131 153 153C140 164 112 170 100 167C86 169 62 163 47 153C51 131 63 110 61 82Z', shade)
          + fill('M58 145C56 154 86 165 100 164C116 165 144 157 143 148C135 129 135 118 134 107H65C65 122 60 137 58 145Z', hair);
      },
      draw(options) {
        const { hair, light, silver, shade } = colors(options);
        return fill('M58 98C55 66 70 41 94 38C123 33 145 52 144 79C144 103 140 126 145 142C148 151 146 159 140 164C141 150 131 140 130 121C128 104 133 84 124 76C102 77 86 67 80 57C66 74 64 89 66 102C69 117 63 136 65 156C57 150 55 141 57 131C59 119 59 107 58 98Z', hair)
          + fill('M80 53C89 58 94 64 109 66C124 68 133 74 136 87C139 99 134 120 139 137C131 126 133 112 132 102C132 80 123 77 107 74C91 71 84 63 80 53Z', silver)
          + line('M80 52C94 43 112 44 126 52M65 87C64 105 64 119 61 128', light, 2.3)
          + line('M113 59C127 62 136 69 140 79M140 112C139 128 142 143 143 151', shade, 2.2);
      },
    },
    {
      id: 'frange-en-v',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M58 97C55 85 53 73 58 61C65 44 77 38 100 38C123 38 136 44 142 61C147 73 145 85 142 97L146 125L132 119L127 107L130 93L128 73L100 86L72 73L70 93L73 107L68 119L54 125Z', hair)
          + fill('M60 98L71 102L68 119L54 125Z', shade) + fill('M140 98L129 102L132 119L146 125Z', shade)
          + line('M68 68L100 82L132 68', accent, 2.8, .86)
          + line('M68 64Q78 48 95 47M105 47Q122 48 132 64', light, 2.3, .72)
          + line('M61 111L66 104M139 111L134 104', light, 1.8, .72);
      },
    },
    {
      id: 'chignon-bas',


      back(options) {
        const { hair, shade, light, accent } = colors(options);
        return oval(141, 122, 18, 19, shade, -31)
          + oval(143, 121, 15, 17, hair, -36)
          + line('M133 108C142 110 151 116 152 124C152 129 147 133 141 131C137 130 135 126 137 123C139 121 142 121 144 124', light, 2.3, .83)
          + line('M132 113L137 108', accent, 3.7);
      },
      draw(options) {
        const { hair, shade, light } = colors(options);
        return fill('M59 98C55 73 62 56 77 47C96 36 118 41 130 50C144 61 146 78 141 101L135 105C133 90 132 77 125 69C109 72 96 66 89 58C76 64 68 80 65 98Z', hair)
          + line('M86 49C100 60 115 61 129 60M94 45C107 51 118 51 126 52', light, 2.3, .84)
          + line('M68 75C74 60 78 55 85 51M134 73C136 83 137 92 137 100', shade, 2.2);
      },
    },
  ];

  hairOptions.push(...hairSeriesThree.map(option => ({ ...option, slot: 'hair' })));
}

{
  // Dix coiffures de la maquette sur le repère du portrait Synapse, 200 × 200.
  const fill = (path, color, opacity = 1) => `<path d="${path}" fill="${color}" opacity="${opacity}"/>`;
  const line = (path, color, width, opacity = 1) =>
    `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
  const ellipse = (x, y, rx, ry, color, angle = 0) =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" transform="rotate(${angle} ${x} ${y})"/>`;
  const mirror = fragment => `<g transform="translate(200 0) scale(-1 1)">${fragment}</g>`;
  const hexColor = (color, fallback) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback;

  function colors({ hairColor, accent, hairShade, hairLight } = {}) {
    const hair = hexColor(hairColor, '#47301F');
    const rgb = parseInt(hair.slice(1), 16);
    const mix = (target, amount) => '#' + [16, 8, 0].map(shift => {
      const channel = (rgb >> shift) & 255;
      return Math.round(channel + (target - channel) * amount).toString(16).padStart(2, '0');
    }).join('');
    return {
      hair,
      shade: hexColor(hairShade, mix(13, .32)),
      light: hexColor(hairLight, mix(255, .36)),
      accent: hexColor(accent, '#D6957F'),
    };
  }

  const diagonalRows = [
    'M65 70C72 51 84 46 99 42',
    'M69 77C81 57 94 52 113 44',
    'M80 76C90 62 105 59 125 48',
    'M92 74C103 65 119 63 135 55',
    'M104 72C115 69 132 66 138 62',
  ];
  const shortTwists = [
    [65, 73, -45], [72, 59, -35], [78, 70, -26], [84, 48, -32], [90, 62, -17],
    [99, 45, -8], [101, 57, 14], [107, 69, 17], [115, 49, 18], [120, 62, 26],
    [129, 55, 36], [130, 73, 33], [139, 66, 42],
  ];

  const hairSeriesFour = [
    {
      id: 'tresses-diagonales',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M59 96C56 69 71 50 89 43C107 36 129 44 138 58C143 66 143 84 139 96H134C133 82 128 75 119 70C108 74 87 78 73 76C67 80 66 90 65 96Z', shade)
          + diagonalRows.map(path => line(path, hair, 8) + line(path, light, 2.4, .58)).join('')
          + line('M70 62L74 64M82 61L86 64M95 60L98 64M109 60L112 64M123 62L125 65', shade, 1.65)
          + line('M135 77V87M130 75L131 81', accent, 2.7);
      },
    },
    {
      id: 'queue-haute',

      vol: 1,

      back(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M107 48C113 27 99 15 83 21C62 29 60 49 48 69C41 81 30 88 23 84C31 96 47 96 57 88C69 78 71 61 85 51C78 66 84 73 88 74C85 62 102 56 107 48Z', shade)
          + fill('M105 41C108 28 97 20 85 24C67 32 65 51 55 68C48 80 40 86 31 88C40 91 49 88 56 82C69 71 71 54 87 47C94 43 102 50 105 41Z', hair)
          + line('M91 28C74 33 72 49 61 64M81 42C78 50 71 61 64 68', light, 2.3)
          + line('M94 41L105 46', accent, 4.8);
      },
      draw(options) {
        const { hair, shade, light } = colors(options);
        return fill('M59 97C55 70 68 45 93 41C118 37 141 52 143 75L141 96H136C134 83 131 75 123 71C104 69 92 62 87 57C80 62 76 72 69 77L64 97Z', hair)
          + line('M68 69C74 55 81 50 92 46M96 48C109 54 126 57 132 62', light, 2.5)
          + line('M91 54C99 63 115 68 126 68', shade, 2.3);
      },
    },
    {
      id: 'microfrange-retro',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        const flip = fill('M60 80C55 101 54 112 39 113C43 122 59 125 67 114C73 107 72 100 69 90Z', shade)
          + fill('M58 90C56 101 56 110 48 115C57 117 64 113 67 105Z', hair)
          + line('M53 114Q61 112 64 105', light, 2.3);
        return flip + mirror(flip)
          + fill('M60 95C54 70 59 53 73 43C87 31 110 33 124 39C139 45 149 64 142 95H133C133 80 129 68 122 63C107 61 88 60 77 63C71 71 68 82 67 96Z', hair)
          + line('M79 44Q94 39 112 44M71 58Q76 51 82 50M119 49Q131 51 136 62', light, 2.6, .86)
          + line('M127 65L134 61M130 70L138 66', accent, 2.5);
      },
    },
    {
      id: 'rase-a-motifs',

      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M60 92C56 65 74 43 100 43C126 43 144 65 140 92L135 96C131 82 126 73 117 69C108 66 91 66 82 69C73 74 68 83 65 96Z', hair, .7)
          + line('M65 71L80 57L91 61L104 50L120 55L128 51M69 78L81 67L91 70L105 59L118 63L135 61', shade, 4.2, .92)
          + line('M65 70L80 56L91 60L104 49L120 54L128 50M69 77L81 66L91 69L105 58L118 62L135 60', light, 1.7)
          + line('M131 73L135 76L132 79', accent, 2.8);
      },
    },
    {
      id: 'rouleaux-glamour',

      vol: 1,

      back(options) {
        const { hair, shade } = colors(options);
        const curls = fill('M66 74C46 75 48 94 51 100C43 104 42 115 48 121C42 127 43 139 50 144C48 154 57 160 65 153C72 147 69 139 65 135C71 129 71 121 66 116C74 110 74 99 69 94C74 88 72 79 66 74Z', shade)
          + line('M50 104Q62 109 64 101M49 124Q58 131 64 124M51 143Q59 149 64 143', hair, 3.8);
        return curls + mirror(curls);
      },
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M59 98C55 79 60 60 72 48C71 35 82 24 95 28C106 19 123 24 127 39C139 47 148 63 142 98L136 99C134 83 131 74 122 68C102 79 87 67 82 61C73 72 68 82 66 99Z', hair)
          + line('M68 68C67 54 75 43 83 43C93 43 96 53 90 58C85 62 80 59 81 55M98 37C106 24 122 28 124 41C127 52 117 59 109 53C104 48 108 41 114 42', shade, 6)
          + line('M68 66C68 53 75 43 84 43C91 43 96 50 91 56M100 35C107 26 122 29 124 41C127 49 121 55 114 55', light, 2.4, .86)
          + line('M129 72L134 69', accent, 3.2);
      },
    },
    {
      id: 'afro-plateau',

      vol: 1,
      draw(options) {
        const { hair, shade, light } = colors(options);
        const texture = [[65, 39], [78, 34], [91, 39], [105, 33], [118, 37], [134, 34], [141, 45], [61, 52], [74, 49], [133, 50], [142, 58]];
        return fill('M61 95C53 81 51 67 53 51L55 33Q59 25 68 27Q74 22 82 26Q91 22 99 26Q109 22 117 26Q126 22 134 27Q142 24 146 32L148 51C150 67 147 82 139 95L135 95L134 78C125 74 116 71 100 71C84 71 75 74 66 78L65 95Z', hair)
          + fill('M53 56C60 59 64 68 66 78L65 95H61C55 85 52 70 53 56ZM147 56C140 59 136 68 134 78L135 95H139C145 85 148 70 147 56Z', shade)
          + texture.map(([x, y]) => line(`M${x - 3} ${y}q2 -2.5 5 -.8`, light, 2, .62)).join('');
      },
    },
    {
      id: 'mini-vanilles',

      vol: 1,
      draw(options) {
        const { hair, shade, light } = colors(options);
        const strands = shortTwists.map(([x, y, angle]) => `<g transform="translate(${x} ${y}) rotate(${angle})">`
          + fill('M-3 -10C0 -13 5 -11 4 -7C8 -4 5 0 4 2C7 6 3 10 0 10C-4 10 -6 6 -4 3C-7 0 -7 -3 -4 -6C-5 -8 -5 -9 -3 -10Z', shade)
          + fill('M-2 -10C1 -11 4 -9 3 -6C6 -3 3 0 3 2C4 6 2 8 0 8C-3 8 -4 5 -3 3C-6 0 -5 -3 -2 -5C-3 -7 -4 -8 -2 -10Z', hair)
          + line('M-3 -5L2 -3M-3 2L2 4', light, 1.5, .76)
          + '</g>').join('');
        return fill('M60 95C55 64 72 41 100 39C128 37 147 61 141 95L136 96C133 84 128 76 120 71C108 72 94 75 84 69C75 72 69 82 65 96Z', hair)
          + strands;
      },
    },
    {
      id: 'mulet-boucle',


      back(options) {
        const { hair, shade, light } = colors(options);
        const mane = fill('M67 71C53 77 52 94 55 104C47 108 45 119 50 124C43 133 47 142 54 144C48 152 54 164 61 165C68 170 76 163 75 157C83 152 79 141 75 138C84 129 77 117 75 114C86 109 79 95 74 91C82 86 77 73 67 71Z', shade)
          + line('M55 120C54 110 66 107 70 114C73 120 66 125 63 122M52 136C51 130 62 126 67 131C72 136 67 141 62 139M57 154C56 146 66 143 70 149C73 153 67 158 63 156', hair, 5)
          + line('M55 120C54 113 61 109 66 112M52 136C52 130 59 128 64 129M57 154C57 148 63 146 68 148', light, 1.8, .63);
        return mane + mirror(mane);
      },
      draw(options) {
        const { hair, light } = colors(options);
        return fill('M59 94C58 72 63 58 70 52C68 40 82 34 90 37C98 28 110 32 114 37C124 34 135 41 135 47C146 55 145 77 140 94L135 96C132 84 131 74 124 68C118 73 110 72 106 66C101 73 93 73 88 66C80 74 73 72 70 69C67 79 65 87 65 96Z', hair)
          + line('M72 52C80 48 85 53 84 57M90 45C93 40 100 42 103 47M111 45C117 40 124 44 125 48', light, 2.65);
      },
    },
    {
      id: 'meches-flamme',

      vol: 1,
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        return fill('M58 97C53 79 54 64 64 51C56 38 62 25 70 19C69 32 78 40 84 44C78 31 85 19 98 12C93 26 107 30 112 43C118 32 128 24 142 22C133 35 139 44 139 55C146 65 145 84 142 96H135C133 82 127 74 118 68C108 70 102 75 97 77C91 72 86 70 80 67C72 73 67 84 65 96Z', hair)
          + fill('M66 52C62 42 61 33 66 26C65 38 74 45 83 50C79 43 81 37 86 33C88 43 96 46 99 57C104 51 105 44 102 39C111 44 116 52 117 59C121 44 128 37 136 29C130 42 137 52 133 63C127 65 120 66 116 67C106 70 101 73 97 76C93 70 83 64 77 62C72 60 69 57 66 52Z', accent)
          + line('M64 70Q73 64 80 67M119 71Q129 69 135 77', shade, 2.3)
          + line('M88 27Q89 37 98 44M122 47L130 39', light, 2.25, .75);
      },
    },
    {
      id: 'chignon-locks',

      vol: 1,

      back(options) {
        const { hair, shade, light, accent } = colors(options);
        return ellipse(104, 35, 29, 22, shade, 12)
          + line('M84 38C75 30 91 22 99 22C112 18 126 24 129 31M81 40C86 29 101 28 111 29C123 29 128 33 130 39M87 45C91 39 105 35 116 37C122 37 129 40 130 45', hair, 6)
          + line('M81 30Q95 19 110 21M83 40Q99 26 114 29M90 45Q108 32 123 39', light, 2.2, .67)
          + line('M93 48L123 45', accent, 4.2);
      },
      draw(options) {
        const { hair, shade, light, accent } = colors(options);
        const lock = line('M65 75C59 85 61 99 57 109', shade, 9)
          + line('M65 75C59 85 61 99 57 109', hair, 6) + line('M61 94L62 99M57 103L61 104', accent, 2);
        return fill('M60 96C55 71 65 49 87 42C118 34 140 53 144 77L140 96H135C131 86 128 76 121 70C113 69 106 67 100 61C94 67 87 69 79 70C72 76 69 86 65 96Z', hair)
          + line('M68 67C75 53 86 48 97 46M77 67C83 57 91 52 99 49M132 68C126 55 116 49 106 47M122 67C117 57 109 52 104 49', light, 2.3, .7)
          + lock + mirror(lock);
      },
    },
  ];

  hairOptions.push(...hairSeriesFour.map(option => ({ ...option, slot: 'hair' })));
}
