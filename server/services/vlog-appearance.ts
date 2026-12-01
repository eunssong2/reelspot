// Presets from feature/ui-prototype@7abcc4a. Values sent by clients are validated against these catalogs.
export const layouts = [
  {"id":"c1-full","cuts":1,"label":"전체","rects":[[0,0,1,1]]},
  {"id":"c1-frame","cuts":1,"label":"프레임","rects":[[0.12,0.12,0.76,0.76]]},
  {"id":"c1-cinema","cuts":1,"label":"시네마","rects":[[0,0.2,1,0.6]]},
  {"id":"c1-small","cuts":1,"label":"작은 프레임","rects":[[0.2,0.2,0.6,0.6]]},
  {"id":"c1-polaroid","cuts":1,"label":"폴라로이드","rects":[[0.08,0.08,0.84,0.7]]},
  {"id":"c1-tall","cuts":1,"label":"좁게","rects":[[0.15,0,0.7,1]]},
  {"id":"p1-card-tilt","cuts":1,"label":"기울인 카드","rects":[[0.1,0.12,0.8,0.7]],"rots":[-4],"look":"card","bg":"#111"},
  {"id":"p1-tilt","cuts":1,"label":"기울인 폴라로이드","rects":[[0.1,0.1,0.8,0.62]],"rots":[-3],"look":"polaroid","bg":"#111"},
  {"id":"c2-cols","cuts":2,"label":"좌우 2분할","rects":[[0,0,0.5,1],[0.5,0,0.5,1]]},
  {"id":"c2-rows","cuts":2,"label":"상하 2분할","rects":[[0,0,1,0.5],[0,0.5,1,0.5]]},
  {"id":"c2-wide","cuts":2,"label":"좌측 강조","rects":[[0,0,0.62,1],[0.62,0,0.38,1]]},
  {"id":"c2-top","cuts":2,"label":"상단 강조","rects":[[0,0,1,0.65],[0,0.65,1,0.35]]},
  {"id":"c2-pip","cuts":2,"label":"작은 창","rects":[[0,0,1,1],[0.54,0.6,0.4,0.34]]},
  {"id":"c2-pip-top","cuts":2,"label":"작은 창 (위)","rects":[[0,0,1,1],[0.06,0.06,0.4,0.3]]},
  {"id":"c2-right","cuts":2,"label":"우측 강조","rects":[[0,0,0.38,1],[0.38,0,0.62,1]]},
  {"id":"c2-bottom","cuts":2,"label":"하단 강조","rects":[[0,0,1,0.35],[0,0.35,1,0.65]]},
  {"id":"c2-card-cols","cuts":2,"label":"카드 2장","rects":[[0.04,0.1,0.44,0.8],[0.52,0.1,0.44,0.8]],"bg":"#111"},
  {"id":"c2-card-rows","cuts":2,"label":"카드 위아래","rects":[[0.08,0.04,0.84,0.44],[0.08,0.52,0.84,0.44]],"bg":"#111"},
  {"id":"p2-stack","cuts":2,"label":"폴라로이드 2장","rects":[[0.1,0.05,0.8,0.43],[0.1,0.5,0.8,0.43]],"rots":[-3,3],"look":"polaroid","bg":"#111"},
  {"id":"p2-side","cuts":2,"label":"나란히 폴라로이드","rects":[[0.04,0.2,0.46,0.5],[0.5,0.28,0.46,0.5]],"rots":[-5,5],"look":"polaroid","bg":"#111"},
  {"id":"p2-diag","cuts":2,"label":"사선 폴라로이드","rects":[[0.06,0.06,0.6,0.42],[0.34,0.5,0.6,0.42]],"rots":[-6,5],"look":"polaroid","bg":"#111"},
  {"id":"p2-tilt","cuts":2,"label":"기울인 카드","rects":[[0.06,0.08,0.6,0.4],[0.34,0.5,0.6,0.4]],"rots":[-5,5],"look":"card","bg":"#111"},
  {"id":"c2-overlap","cuts":2,"label":"겹치기","rects":[[0.05,0.08,0.62,0.55],[0.33,0.4,0.62,0.5]]},
  {"id":"c3-cols","cuts":3,"label":"세로 3분할","rects":[[0,0,0.3333333333333333,1],[0.3333333333333333,0,0.3333333333333333,1],[0.6666666666666666,0,0.3333333333333333,1]]},
  {"id":"c3-rows","cuts":3,"label":"가로 3분할","rects":[[0,0,1,0.3333333333333333],[0,0.3333333333333333,1,0.3333333333333333],[0,0.6666666666666666,1,0.3333333333333333]]},
  {"id":"c3-big","cuts":3,"label":"좌측 크게","rects":[[0,0,0.5,1],[0.5,0,0.5,0.5],[0.5,0.5,0.5,0.5]]},
  {"id":"c3-top","cuts":3,"label":"상단 크게","rects":[[0,0,1,0.5],[0,0.5,0.5,0.5],[0.5,0.5,0.5,0.5]]},
  {"id":"c3-mosaic","cuts":3,"label":"모자이크","rects":[[0,0,0.62,0.6],[0.62,0,0.38,0.6],[0,0.6,1,0.4]]},
  {"id":"c3-right","cuts":3,"label":"우측 크게","rects":[[0.5,0,0.5,1],[0,0,0.5,0.5],[0,0.5,0.5,0.5]]},
  {"id":"c3-bottom","cuts":3,"label":"하단 크게","rects":[[0,0,0.5,0.5],[0.5,0,0.5,0.5],[0,0.5,1,0.5]]},
  {"id":"c3-card-rows","cuts":3,"label":"카드 3장","rects":[[0.05,0.05,0.9,0.28],[0.05,0.36,0.9,0.28],[0.05,0.67,0.9,0.28]],"bg":"#111"},
  {"id":"p3-scatter","cuts":3,"label":"흩뿌린 폴라로이드","rects":[[0.06,0.04,0.56,0.3],[0.38,0.32,0.56,0.3],[0.06,0.6,0.56,0.3]],"rots":[-6,5,-4],"look":"polaroid","bg":"#111"},
  {"id":"p3-trio","cuts":3,"label":"삼각 폴라로이드","rects":[[0.04,0.08,0.5,0.34],[0.46,0.24,0.5,0.34],[0.2,0.58,0.6,0.34]],"rots":[-5,6,-3],"look":"polaroid","bg":"#111"},
  {"id":"p3-fan","cuts":3,"label":"부채꼴 폴라로이드","rects":[[0.1,0.1,0.55,0.5],[0.3,0.2,0.55,0.5],[0.2,0.4,0.6,0.5]],"rots":[-12,8,-2],"look":"polaroid","bg":"#111"},
  {"id":"p3-card","cuts":3,"label":"흩뿌린 카드","rects":[[0.06,0.04,0.56,0.3],[0.38,0.32,0.56,0.3],[0.06,0.6,0.56,0.3]],"rots":[-6,5,-4],"look":"card","bg":"#111"},
  {"id":"p3-pile","cuts":3,"label":"쌓아 놓은 사진","rects":[[0.12,0.08,0.76,0.46],[0.1,0.26,0.76,0.46],[0.14,0.44,0.76,0.46]],"rots":[-5,4,-2],"look":"polaroid","bg":"#111"},
  {"id":"c3-film","cuts":3,"label":"필름 스트립","rects":[[0,0.1,1,0.26],[0,0.37,1,0.26],[0,0.64,1,0.26]],"bg":"#000"},
  {"id":"c3-pip","cuts":3,"label":"작은 창 2개","rects":[[0,0,1,1],[0.05,0.05,0.3,0.22],[0.05,0.3,0.3,0.22]]},
  {"id":"c4-grid","cuts":4,"label":"2×2 격자","rects":[[0,0,0.5,0.5],[0.5,0,0.5,0.5],[0,0.5,0.5,0.5],[0.5,0.5,0.5,0.5]]},
  {"id":"c4-cols","cuts":4,"label":"세로 4분할","rects":[[0,0,0.25,1],[0.25,0,0.25,1],[0.5,0,0.25,1],[0.75,0,0.25,1]]},
  {"id":"c4-rows","cuts":4,"label":"가로 4분할","rects":[[0,0,1,0.25],[0,0.25,1,0.25],[0,0.5,1,0.25],[0,0.75,1,0.25]]},
  {"id":"c4-left","cuts":4,"label":"좌측 크게","rects":[[0,0,0.5,1],[0.5,0,0.5,0.3333333333333333],[0.5,0.3333333333333333,0.5,0.3333333333333333],[0.5,0.6666666666666666,0.5,0.3333333333333333]]},
  {"id":"c4-cards","cuts":4,"label":"카드 격자","rects":[[0.05,0.05,0.43,0.43],[0.52,0.05,0.43,0.43],[0.05,0.52,0.43,0.43],[0.52,0.52,0.43,0.43]],"bg":"#111"},
  {"id":"c4-right","cuts":4,"label":"우측 크게","rects":[[0.5,0,0.5,1],[0,0,0.5,0.3333333333333333],[0,0.3333333333333333,0.5,0.3333333333333333],[0,0.6666666666666666,0.5,0.3333333333333333]]},
  {"id":"c4-bottom","cuts":4,"label":"하단 크게","rects":[[0,0,0.3333333333333333,0.45],[0.3333333333333333,0,0.3333333333333333,0.45],[0.6666666666666666,0,0.3333333333333333,0.45],[0,0.45,1,0.55]]},
  {"id":"p4-scatter","cuts":4,"label":"흩뿌린 폴라로이드","rects":[[0.04,0.04,0.5,0.26],[0.46,0.1,0.5,0.26],[0.04,0.42,0.5,0.26],[0.46,0.5,0.5,0.26]],"rots":[-7,6,5,-6],"look":"polaroid","bg":"#111"},
  {"id":"p4-wall","cuts":4,"label":"폴라로이드 벽","rects":[[0.04,0.06,0.46,0.4],[0.5,0.04,0.46,0.4],[0.04,0.5,0.46,0.4],[0.5,0.52,0.46,0.4]],"rots":[-3,3,3,-3],"look":"polaroid","bg":"#111"},
  {"id":"p4-pile","cuts":4,"label":"쌓아 놓은 사진","rects":[[0.1,0.05,0.7,0.3],[0.2,0.22,0.7,0.3],[0.08,0.4,0.7,0.3],[0.2,0.58,0.7,0.3]],"rots":[-5,4,-3,3],"look":"polaroid","bg":"#111"},
  {"id":"p4-card","cuts":4,"label":"흩뿌린 카드","rects":[[0.04,0.04,0.5,0.26],[0.46,0.1,0.5,0.26],[0.04,0.42,0.5,0.26],[0.46,0.5,0.5,0.26]],"rots":[-7,6,5,-6],"look":"card","bg":"#111"},
  {"id":"c4-stagger","cuts":4,"label":"엇갈림","rects":[[0,0,0.5,0.6],[0.5,0,0.5,0.4],[0,0.6,0.5,0.4],[0.5,0.4,0.5,0.6]]},
  {"id":"c4-top","cuts":4,"label":"상단 크게","rects":[[0,0,1,0.55],[0,0.55,0.3333333333333333,0.45],[0.3333333333333333,0.55,0.3333333333333333,0.45],[0.6666666666666666,0.55,0.3333333333333333,0.45]]},
  {"id":"c5-mix","cuts":5,"label":"2+3 배열","rects":[[0,0,0.5,0.5],[0.5,0,0.5,0.5],[0,0.5,0.3333333333333333,0.5],[0.3333333333333333,0.5,0.3333333333333333,0.5],[0.6666666666666666,0.5,0.3333333333333333,0.5]]},
  {"id":"c5-cols","cuts":5,"label":"세로 5분할","rects":[[0,0,0.2,1],[0.2,0,0.2,1],[0.4,0,0.2,1],[0.6,0,0.2,1],[0.8,0,0.2,1]]},
  {"id":"c5-rows","cuts":5,"label":"가로 5분할","rects":[[0,0,1,0.2],[0,0.2,1,0.2],[0,0.4,1,0.2],[0,0.6,1,0.2],[0,0.8,1,0.2]]},
  {"id":"c5-cards","cuts":5,"label":"카드 5장","rects":[[0.05,0.04,0.9,0.3],[0.05,0.36,0.43,0.28],[0.52,0.36,0.43,0.28],[0.05,0.68,0.43,0.28],[0.52,0.68,0.43,0.28]],"bg":"#111"},
  {"id":"c5-bottom","cuts":5,"label":"하단 크게","rects":[[0,0,0.25,0.5],[0.25,0,0.25,0.5],[0.5,0,0.25,0.5],[0.75,0,0.25,0.5],[0,0.5,1,0.5]]},
  {"id":"p5-scatter","cuts":5,"label":"흩뿌린 폴라로이드","rects":[[0.04,0.03,0.46,0.24],[0.52,0.06,0.44,0.24],[0.3,0.31,0.42,0.24],[0.04,0.58,0.46,0.24],[0.5,0.62,0.46,0.24]],"rots":[-8,6,-3,5,-6],"look":"polaroid","bg":"#111"},
  {"id":"p5-wall","cuts":5,"label":"폴라로이드 벽","rects":[[0.04,0.03,0.46,0.3],[0.5,0.03,0.46,0.3],[0.04,0.35,0.46,0.3],[0.5,0.35,0.46,0.3],[0.27,0.67,0.46,0.3]],"rots":[-3,3,3,-3,0],"look":"polaroid","bg":"#111"},
  {"id":"p5-card","cuts":5,"label":"흩뿌린 카드","rects":[[0.04,0.03,0.46,0.24],[0.52,0.06,0.44,0.24],[0.3,0.31,0.42,0.24],[0.04,0.58,0.46,0.24],[0.5,0.62,0.46,0.24]],"rots":[-8,6,-3,5,-6],"look":"card","bg":"#111"},
  {"id":"p5-pile","cuts":5,"label":"쌓아 놓은 사진","rects":[[0.1,0.04,0.7,0.3],[0.2,0.16,0.7,0.3],[0.08,0.3,0.7,0.3],[0.22,0.45,0.7,0.3],[0.12,0.6,0.7,0.3]],"rots":[-6,5,-4,4,-2],"look":"polaroid","bg":"#111"},
  {"id":"c5-cross","cuts":5,"label":"X 배치","rects":[[0,0,0.4,0.4],[0.6,0,0.4,0.4],[0.35,0.35,0.3,0.3],[0,0.6,0.4,0.4],[0.6,0.6,0.4,0.4]]},
  {"id":"c5-top","cuts":5,"label":"상단 크게","rects":[[0,0,1,0.4],[0,0.4,0.5,0.3],[0.5,0.4,0.5,0.3],[0,0.7,0.5,0.3],[0.5,0.7,0.5,0.3]]},
  {"id":"c5-big","cuts":5,"label":"좌측 크게","rects":[[0,0,0.5,1],[0.5,0,0.25,0.5],[0.75,0,0.25,0.5],[0.5,0.5,0.25,0.5],[0.75,0.5,0.25,0.5]]}
] as const;
export const titleStyles = [
  {"id":"soft","label":"기본","bg":"#FDECEA","accent":"#F1706B","text":"#191F28","sub":"#8B95A1"},
  {"id":"frame","label":"액자","bg":"#FFF6E6","accent":"#B8793A","text":"#4A3420","sub":"#A88B6A"},
  {"id":"daynum","label":"큰 숫자","bg":"#FFF1EE","accent":"#F1706B","text":"#3A2420","sub":"#B07A74"},
  {"id":"polaroid","label":"폴라로이드","bg":"#161616","accent":"#F1706B","text":"#222222","sub":"#8B8B8B","photo":true},
  {"id":"ticket","label":"티켓","bg":"#CFEDE3","accent":"#2E8B73","text":"#143D33","sub":"#5E9B8B"},
  {"id":"split","label":"반반","bg":"#FFF6E6","accent":"#F1706B","text":"#3A2420","sub":"#B07A74"},
  {"id":"film","label":"필름","bg":"#0B0B0B","accent":"#BDBDBD","text":"#FFFFFF","sub":"#8A8A8A"},
  {"id":"poster","label":"포스터","bg":"#222222","accent":"#FFFFFF","text":"#FFFFFF","sub":"#E3E3E3","photo":true},
  {"id":"neon","label":"네온","bg":"#1B1038","accent":"#5CF2FF","text":"#FF7AD9","sub":"#A99BD6"},
  {"id":"stamp","label":"스탬프","bg":"#F5EEE0","accent":"#C0504D","text":"#3B2B26","sub":"#9A8B7E"},
  {"id":"pastel","label":"파스텔","bg":"#FFE8F0","accent":"#F27AA5","text":"#5A2A3C","sub":"#B07990"},
  {"id":"paper","label":"심플","bg":"#FFFFFF","accent":"#9AA3AD","text":"#191F28","sub":"#9AA3AD"}
] as const;
export const captionColors: Readonly<Record<string, string>> = {"white":"#FFFFFF","black":"#191F28","coral":"#F1706B","yellow":"#FFE14D","orange":"#FF9F43","red":"#FF4D4D","pink":"#FF8FB8","purple":"#B28DFF","sky":"#6EC6FF","navy":"#1E3A8A","mint":"#7FE5C4","lime":"#B6F04F","gold":"#E6B84A","cream":"#FFF3D6","gray":"#9AA3AD"};
export const stickers = ["📍","❤️","✨","🌊","🌸","🍀","☀️","🌙","🔥","🎉","📸","🍜","☕","🍺","🚗","✈️","🐾","😊","😂","👍"] as const;
export const backgrounds = { none: ['black', 0], dim: ['black', 0.5], solid: ['black', 1], white: ['white', 1] } as const;
export const animations = ['none', 'fade', 'up', 'pop'] as const;
export type Animation = (typeof animations)[number];
export type Background = keyof typeof backgrounds;
export type CaptionLine = { text: string; from: number; to: number };
export type CaptionStyle = { fontId: string; color: string; bg: Background; anim: Animation; px: number; x: number; y: number };
export type PlaceLabel = { pos: 'top' | 'bottom'; bg: Background; pin: boolean; anim: Animation; onlyAtStart: boolean };
export type Sticker = { emoji: (typeof stickers)[number]; x: number; y: number; px: number };
export const transitions: Readonly<Record<string, string>> = {
  none: 'fade', fade: 'fade', slide: 'slideleft', slideUp: 'slideup',
  zoom: 'fade', zoomOut: 'fade', flash: 'fadewhite', dip: 'fadeblack',
  blur: 'hblur', spin: 'fade', pop: 'fade', wipe: 'wiperight', iris: 'circleopen',
};
// FFmpeg translates only these fixed filter presets. User data never becomes a filter expression.
export const filterGraphs: Readonly<Record<string, string>> = {
  none: '', bright: 'colorchannelmixer=rr=1.3:gg=1.3:bb=1.3',
  dark: 'colorchannelmixer=rr=0.7:gg=0.7:bb=0.7', gray: 'hue=s=0',
  warm: 'colorbalance=rs=.10:gs=.04:bs=-.08,eq=saturation=1.2:brightness=.03',
  cool: 'colorbalance=rs=-.08:bs=.11,eq=saturation=.7:brightness=.03',
  film: 'colorbalance=rs=.10:bs=-.07,eq=contrast=1.1:saturation=.9',
  vintage: 'colorbalance=rs=.15:gs=.07:bs=-.12,eq=contrast=.9:saturation=.8:brightness=.03',
  vivid: 'eq=saturation=1.6:contrast=1.15',
  fade: 'eq=contrast=.82:brightness=.07:saturation=.85',
  cinema: 'colorbalance=rs=.05:bs=-.06,eq=contrast=1.2:saturation=.85:brightness=-.04',
  noir: 'hue=s=0,eq=contrast=1.4:brightness=-.05',
  dream: 'eq=brightness=.05:contrast=.9:saturation=1.3,gblur=sigma=.6',
  sunset: 'colorbalance=rs=.19:gs=.03:bs=-.16,eq=saturation=1.5:brightness=.02',
};
