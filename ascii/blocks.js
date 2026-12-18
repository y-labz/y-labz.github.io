// Building blocks for the art: each set is a bag of chars, in any order.
// make_art.js measures how much ink every char puts on the paper (in the
// browser, with the real font) and sorts them itself, so adding a set is
// just adding an entry here.
//
//   name:  shown in the select box
//   lang:  helps the browser to pick the right glyphs
//   font:  css font-family, all chars of a set must be equally wide in it
//   blank: the empty char of the set, if there is one
//   kind:  'ink'   chars are picked by brightness, drawn in ink color
//          'emoji' chars bring their own colors, picked by color
//   chars: the building blocks

const FONT_TC = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const FONT_JP = '"Hiragino Sans", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans TC", sans-serif';
const FONT_MONO = '"font0", "Courier New", Courier, monospace';
const FONT_EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

// option a, handpicked by y-labz admin :-)
// wuxing, yinyang, heaven and earth, numbers, tiangan, dizhi
const WUXING =
  "金木水火土風雨雷電冰陰陽天地" +
  "一二三四五六七八九十" +
  "甲乙丙丁戊己庚辛壬癸" +
  "子丑寅卯辰巳午未申酉戌亥" +
  "《〔〈（「『。、";

export const BLOCKS = [
  {
    id: 'wuxing',
    name: 'Wu Xing (classic)',
    lang: 'zh-Hant',
    font: FONT_TC,
    blank: '　',
    kind: 'ink',
    chars: WUXING,
  },
  {
    id: 'tao',
    name: 'Tao (extended)',
    lang: 'zh-Hant',
    font: FONT_TC,
    blank: '　',
    kind: 'ink',
    chars: WUXING +
      "乾坤震巽坎離艮兌" +       // bagua, the eight trigrams
      "春夏秋冬東南西北中" +     // seasons and directions
      "日月星山川河海雲霧霜雪露虹" + // nature
      "龍鳳龜麟虎鶴" +           // auspicious creatures
      "仁義禮智信" +             // the five virtues
      "道德精氣神靈魂魄" +       // tao te ching and inner alchemy
      "太極無元易卦爻" +         // i ching
      "青赤黃白黑玄" +           // the colors of the elements
      "琴棋書畫福祿壽禪鼎鐘" +   // arts and blessings
      "人入小大上下工干卜丶",    // light strokes for the bright end
  },
  {
    id: 'kana',
    name: 'Japanese',
    lang: 'ja',
    font: FONT_JP,
    blank: '　',
    kind: 'ink',
    chars:
      "あいうえおかきくけこさしすせそたちつてとなにぬねの" +
      "はひふへほまみむめもやゆよらりるれろわをん" +
      "アイウエオカキクケコサシスセソタチツテトナニヌネノ" +
      "ハヒフヘホマミムメモヤユヨラリルレロワヲン" +
      "桜雪月花風鳥夢愛侍禅道茶和侘寂嵐雷響鶴龍海空山川森" +
      "、。・ー「『〜",
  },
  {
    id: 'ascii',
    name: 'English (ASCII)',
    lang: 'en',
    font: FONT_MONO,
    blank: ' ',
    kind: 'ink',
    chars:
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789" +
      "@#$%&*+=-_~^<>()[]{}|/\\!?;:,.'\"`",
  },
  {
    id: 'blocks',
    name: 'Blocks',
    lang: 'en',
    font: FONT_MONO,
    blank: ' ',
    kind: 'ink',
    chars: "░▒▓█",
  },
  {
    id: 'emoji',
    name: 'Emoji mosaic',
    lang: 'en',
    font: FONT_EMOJI,
    kind: 'emoji',
    chars:
      "⬛⬜🟥🟧🟨🟩🟦🟪🟫⚫⚪🔴🟠🟡🟢🔵🟣🟤" +
      "🖤🤍🤎💛💚💙💜🧡🌑🌕🌚🌝" +
      "🍎🍊🍋🍏🍇🍑🍅🥑🥥🍫🍞🧀🥔🌰" +
      "🌲🌳🌵🍀🌊💧🔥🌸🌹🌻" +
      "🐷🐸🐻🐼🐵🦊🐯🦁🐘🐭🐔👽💩" +
      "🏀⚽🎱💎🔮🧿🧊🧱",
  },
  {
    id: 'moon',
    name: 'Moon phases',
    lang: 'en',
    font: FONT_EMOJI,
    kind: 'emoji',
    chars: "🌑🌒🌓🌔🌕🌖🌗🌘",
  },
];
