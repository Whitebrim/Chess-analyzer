import type { Color, Lang } from '../core/types';

export type BiText = Record<Lang, string>;

export interface ConceptArrow {
  from: string;
  to: string;
  kind?: 'idea' | 'warn';
}

export interface OpeningStep {
  /** Move in standard algebraic notation (SAN) */
  san: string;
  /** Why this move is played (or what threat the opponent just created) */
  explain: BiText;
  /** Conceptual clue shown on 1st mistake in Drill / Sparring (never spoils the square directly) */
  hint?: BiText;
  /** Common mistake / trap to avoid here */
  trap?: BiText;
  /** Visual idea/threat arrows shown in Learn mode */
  arrows?: ConceptArrow[];
  /** Key squares highlighted on the board in Learn mode */
  targets?: string[];
}

export interface OpeningBranch {
  id: string;
  name: BiText;
  /** Short badge of the opponent's branching move, e.g. "3…Nf6" */
  triggerMove: string;
  /** Human-readable "When opponent plays..." rule */
  triggerText: BiText;
  /** What you aim for in the middlegame after finishing this line */
  goal: BiText;
  steps: OpeningStep[];
}

export interface OpeningCourse {
  id: string;
  eco: string;
  color: Color;
  difficulty: 1 | 2 | 3;
  name: BiText;
  tagline: BiText;
  /** One-sentence visual memory anchor summarizing the IF → THEN decision map */
  memoryRule: BiText;
  /** Iconic position FEN for the catalog mini-board preview */
  previewFen: string;
  branches: OpeningBranch[];
}

export const OPENINGS_COURSE: OpeningCourse[] = [
  // =========================================================================
  // 1. ITALIAN GAME (WHITE)
  // =========================================================================
  {
    id: 'italian',
    eco: 'C50',
    color: 'w',
    difficulty: 1,
    name: { ru: 'Итальянская партия', en: 'Italian Game' },
    tagline: {
      ru: 'Быстрое развитие, удар по слабому полю f7 и ясные планы против любого ответа чёрных.',
      en: 'Rapid development, pressure on f7, and crystal-clear plans against every Black reply.',
    },
    memoryRule: {
      ru: 'На 3…Bc5 готовь центр (c3 + d3/d4); на 3…Nf6 прыгай Ng5 на f7; на 3…Be7 бей по центру d4; на 3…Nd4?! НЕ бери e5 — меняй коней!',
      en: 'Against 3…Bc5 build the center (c3 + d3); vs 3…Nf6 strike f7 with Ng5; vs 3…Be7 break with d4; vs 3…Nd4?! trade knights — never grab e5!',
    },
    previewFen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    branches: [
      {
        id: 'giuoco-piano',
        name: { ru: 'Тихая игра (Giuoco Piano)', en: 'Giuoco Piano' },
        triggerMove: '3…Bc5',
        triggerText: {
          ru: 'Если чёрные отвечают симметрично 3…Bc5',
          en: 'When Black mirrors with 3…Bc5',
        },
        goal: {
          ru: 'Ты построил прочный центр, спрятал короля и готов наступать ходами Re1, Nbd2, d4.',
          en: 'Solid center, safe king, ready to expand with Re1, Nbd2, and d4.',
        },
        steps: [
          {
            san: 'e4',
            explain: {
              ru: 'Захватываем центр и сразу открываем дороги ферзю и белопольному слону.',
              en: 'Claim the center and immediately open diagonals for queen and bishop.',
            },
            hint: { ru: 'Классический первый шаг — захвати центр королевской пешкой.', en: 'Classic opening move — push the king pawn to the center.' },
            targets: ['d5', 'f5'],
          },
          {
            san: 'e5',
            explain: { ru: 'Чёрные симметрично борются за центр.', en: 'Black fights equally for the center.' },
          },
          {
            san: 'Nf3',
            explain: {
              ru: 'Развиваем коня с темпом: сразу нападаем на незащищённую пешку e5.',
              en: 'Develop the knight with tempo, attacking the undefended e5 pawn.',
            },
            hint: { ru: 'Выведи коня с нападением на центральную пешку чёрных.', en: 'Develop a knight while attacking Black’s center pawn.' },
            arrows: [{ from: 'f3', to: 'e5', kind: 'idea' }],
          },
          {
            san: 'Nc6',
            explain: { ru: 'Чёрные защищают пешку e5 естественным развитием коня.', en: 'Black defends e5 naturally with the knight.' },
          },
          {
            san: 'Bc4',
            explain: {
              ru: 'Визитная карточка Итальянской: слон прицеливается прямо в самую слабую точку чёрных — поле f7 (защищённое только королём!).',
              en: 'Signature Italian move: the bishop aims straight at f7, Black’s weakest square defended only by the king.',
            },
            hint: { ru: 'Выведи белопольного слона на активную диагональ с прицелом на f7.', en: 'Develop the light-squared bishop aiming directly at f7.' },
            targets: ['f7'],
            arrows: [{ from: 'c4', to: 'f7', kind: 'idea' }],
          },
          {
            san: 'Bc5',
            explain: {
              ru: 'Развилка! Чёрные вывели слона на c5 — теперь f7 прикрыт, а прыгать Ng5 нельзя (ферзь держит g5). Переходим к позиционному захвату центра.',
              en: 'Branch point! Black plays Bc5 — Ng5 is impossible (queen guards g5). Switch to building a strong pawn center.',
            },
          },
          {
            san: 'c3',
            explain: {
              ru: 'Ключевая последовательность: сначала c3, чтобы подготовить мощный прорыв d4 и открыть форточку слону на b3.',
              en: 'Key move order: c3 first to support d4 with a pawn recapture and give the bishop a retreat to b3.',
            },
            hint: { ru: 'Подготовь опору для будущей пешки d4 и отход слону.', en: 'Prepare pawn support for d4 and a retreat square for your bishop.' },
            trap: {
              ru: 'Сразу 4.d4? плохо: после 4…exd4 5.Nxd4? чёрные легко уравнивают или выигрывают темпы.',
              en: 'Playing 4.d4 immediately lets Black exchange cleanly without giving you a pawn center.',
            },
            targets: ['d4', 'b3'],
          },
          {
            san: 'Nf6',
            explain: { ru: 'Чёрные развивают коня и нападают на твою пешку e4.', en: 'Black develops the knight and attacks your e4 pawn.' },
          },
          {
            san: 'd3',
            explain: {
              ru: 'Спокойно укрепляем пешку e4 и открываем путь чернопольному слону. Это современная гроссмейстерская трактовка Тихой игры (Giuoco Pianissimo).',
              en: 'Calmly defend e4 and free the dark-squared bishop — the modern grandmaster Giuoco Pianissimo.',
            },
            hint: { ru: 'Защити пешку e4 пешкой, одновременно открывая слона c1.', en: 'Defend e4 with a pawn while freeing your c1 bishop.' },
          },
          {
            san: 'd6',
            explain: { ru: 'Чёрные укрепляют e5 и готовят выход своего слона.', en: 'Black reinforces e5 and prepares to develop.' },
          },
          {
            san: 'O-O',
            explain: {
              ru: 'Прячем короля в безопасность и подключаем ладью к линии e. Отличная гармоничная позиция!',
              en: 'Tuck the king to safety and bring the rook toward the e-file. Harmonious setup!',
            },
            hint: { ru: 'Пора обезопасить короля.', en: 'Time to castle your king to safety.' },
          },
        ],
      },
      {
        id: 'two-knights',
        name: { ru: 'Атака на f7 (Защита двух коней)', en: 'Fried Liver / Knight Attack' },
        triggerMove: '3…Nf6',
        triggerText: {
          ru: 'Если чёрные вместо слона сразу играют 3…Nf6',
          en: 'When Black develops the knight first with 3…Nf6',
        },
        goal: {
          ru: 'Ты выиграл здоровую пешку в центре и оттеснил коня чёрных на край доски (a5).',
          en: 'You won a clean central pawn and drove Black’s knight to the edge of the board.',
        },
        steps: [
          {
            san: 'e4',
            explain: { ru: 'Захватываем центр.', en: 'Take the center.' },
            hint: { ru: 'Первый ход королевской пешкой.', en: 'Push the king pawn.' },
          },
          { san: 'e5', explain: { ru: 'Чёрные отвечают симметрично.', en: 'Black mirrors in the center.' } },
          {
            san: 'Nf3',
            explain: { ru: 'Нападаем на пешку e5.', en: 'Attack the e5 pawn.' },
            hint: { ru: 'Развей коня с нападением на e5.', en: 'Develop the knight attacking e5.' },
          },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          {
            san: 'Bc4',
            explain: { ru: 'Слон берёт под прицел слабое поле f7.', en: 'Bishop targets f7.' },
            hint: { ru: 'Выведи слона с прицелом на f7.', en: 'Aim the bishop at f7.' },
            targets: ['f7'],
          },
          {
            san: 'Nf6',
            explain: {
              ru: 'Развилка! Конь f6 перекрыл своему ферзю дорогу на поле g5 — а значит, наш конь может безнаказанно прыгнуть на g5 и создать двойной удар по f7!',
              en: 'Branch point! Nf6 blocks the Black queen from guarding g5 — so our knight can leap to g5 and double-attack f7!',
            },
            targets: ['g5', 'f7'],
          },
          {
            san: 'Ng5',
            explain: {
              ru: 'Двойной удар по f7 конём и слоном! У чёрных остался ровно один способ перекрыть диагональ слона — ход d5.',
              en: 'Double attack on f7 with knight and bishop! Black is forced to block the diagonal with d5.',
            },
            hint: { ru: 'Ферзь чёрных перекрыт — атакуй слабое поле f7 второй фигурой!', en: 'Black’s queen is blocked — attack f7 with a second piece!' },
            arrows: [
              { from: 'g5', to: 'f7', kind: 'idea' },
              { from: 'c4', to: 'f7', kind: 'idea' },
            ],
          },
          {
            san: 'd5',
            explain: { ru: 'Единственная защита от вилки на f7: чёрные перекрывают слона c4.', en: 'The only defense: Black blocks the c4 bishop.' },
          },
          {
            san: 'exd5',
            explain: {
              ru: 'Забираем пешку и нападаем на коня c6. Если чёрные жадно возьмут 5…Nxd5??, последует жертва 6.Nxf7! (Жареная печень).',
              en: 'Capture the pawn attacking c6. If Black grabs 5…Nxd5??, White unleashes the Fried Liver 6.Nxf7!',
            },
            hint: { ru: 'Возьми подставленную центральную пешку.', en: 'Capture the central pawn.' },
          },
          {
            san: 'Na5',
            explain: { ru: 'Главная защита чёрных: уводят коня из-под боя и прогоняют нашего слона c4.', en: 'Black’s main line: rescue the knight and attack our c4 bishop.' },
          },
          {
            san: 'Bb5+',
            explain: {
              ru: 'Важнейший промежуточный шах! Мы спасаем слона с темпом, вынуждая чёрных ослабить ферзевый фланг ходом c6.',
              en: 'Crucial check! Save the bishop with tempo, forcing Black to block with c6.',
            },
            hint: { ru: 'Уведи слона из-под удара коня a5 с шахом королю!', en: 'Retreat the bishop from Na5 with check!' },
            trap: {
              ru: 'Не зевай слона на c4 и не отступай пассивно на f1 — шах на b5 сохраняет инициативу.',
              en: 'Don’t leave the bishop hanging or retreat passively — Bb5+ keeps the initiative.',
            },
          },
          { san: 'c6', explain: { ru: 'Чёрные вынуждены закрыться пешкой и жертвуют её ради активности.', en: 'Black blocks and offers a pawn for activity.' } },
          {
            san: 'dxc6',
            explain: { ru: 'Принимаем пешку, вскрывая линию и заставляя чёрных тратить время на отыгрыш.', en: 'Take the pawn, forcing Black to recapture.' },
            hint: { ru: 'Забери пешку c6.', en: 'Capture the c6 pawn.' },
          },
          { san: 'bxc6', explain: { ru: 'Чёрные берут с нападением на нашего слона b5.', en: 'Black recaptures and attacks your b5 bishop.' } },
          {
            san: 'Be2',
            explain: {
              ru: 'Спокойно уводим слона в тыл: он защищает коня g5, не мешает пешке d, а у белых осталась здоровая лишняя пешка!',
              en: 'Calmly retreat the bishop: it guards g5, clears the d-file, and leaves White a clean pawn up!',
            },
            hint: { ru: 'Уведи слона в безопасное место, откуда он прикроет королевский фланг.', en: 'Retreat the bishop safely where it also supports the kingside.' },
          },
        ],
      },
      {
        id: 'hungarian',
        name: { ru: 'Венгерская защита (Пассивный ответ)', en: 'Hungarian Defense' },
        triggerMove: '3…Be7',
        triggerText: {
          ru: 'Если чёрные играют пассивно 3…Be7',
          en: 'When Black plays passively with 3…Be7',
        },
        goal: {
          ru: 'Ты захватил пространство в центре и оттеснил коня чёрных обратно на начальное поле!',
          en: 'You seized central space and drove Black’s knight all the way back home!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Захватываем центр.', en: 'Take the center.' }, hint: { ru: 'Королевская пешка в центр.', en: 'King pawn to the center.' } },
          { san: 'e5', explain: { ru: 'Симметричный ответ.', en: 'Black mirrors.' } },
          { san: 'Nf3', explain: { ru: 'Нападаем на e5.', en: 'Attack e5.' }, hint: { ru: 'Конь на f3.', en: 'Knight to f3.' } },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          { san: 'Bc4', explain: { ru: 'Прицел на f7.', en: 'Aim at f7.' }, hint: { ru: 'Слон на c4.', en: 'Bishop to c4.' } },
          {
            san: 'Be7',
            explain: {
              ru: 'Развилка! Чёрные ушли в глухую оборону 3…Be7: не контролируют поле d4. Значит, можно НЕ тратить время на c3, а ударить d4 немедленно!',
              en: 'Branch point! Black plays passively with Be7 and leaves d4 unchallenged. Skip c3 and strike with d4 immediately!',
            },
            targets: ['d4'],
          },
          {
            san: 'd4',
            explain: {
              ru: 'Сразу вскрываем центр, пока чёрные отстают в развитии! Теперь у них неприятный выбор: сдать центр (exd4) или терпеть тесноту.',
              en: 'Strike the center immediately while Black lags in development!',
            },
            hint: { ru: 'Слон на e7 не контролирует d4 — нанеси удар по центру сразу!', en: 'Black’s bishop on e7 doesn’t guard d4 — strike the center now!' },
            arrows: [{ from: 'd4', to: 'e5', kind: 'idea' }],
          },
          { san: 'd6', explain: { ru: 'Чёрные пытаются удержать центр, но теперь их позиция крайне тесная.', en: 'Black tries to hold e5, accepting a cramped position.' } },
          {
            san: 'd5',
            explain: {
              ru: 'Захватываем пространство с темпом: прогоняем коня c6 обратно на b8 и зажимаем весь ферзевый фланг чёрных!',
              en: 'Grab space with tempo, kicking the c6 knight back to b8 and cramping Black’s entire army!',
            },
            hint: { ru: 'Продвинь центральную пешку дальше, прогоняя коня чёрных.', en: 'Push the central pawn forward to kick Black’s knight.' },
          },
          { san: 'Nb8', explain: { ru: 'Коню приходится позорно отступать домой.', en: 'The knight is forced all the way back to b8.' } },
          {
            san: 'O-O',
            explain: {
              ru: 'Заканчиваем рокировку с огромным перевесом в пространстве и развитии.',
              en: 'Castle safely with a massive lead in space and development.',
            },
            hint: { ru: 'Сделай рокировку.', en: 'Castle to safety.' },
          },
        ],
      },
      {
        id: 'blackburne-trap',
        name: { ru: 'Анти-ловушка Блэкберна', en: 'Refuting Blackburne Shilling Trap' },
        triggerMove: '3…Nd4?!',
        triggerText: {
          ru: 'Если чёрные ставят хитрую ловушку 3…Nd4?!',
          en: 'When Black tries the sneaky trap 3…Nd4?!',
        },
        goal: {
          ru: 'Ты не попался на мат по 2-й горизонтали и получил огромный перевес в развитии.',
          en: 'You dodged the famous trap and emerged with a huge development lead.',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Захватываем центр.', en: 'Take the center.' }, hint: { ru: 'Пешка на e4.', en: 'Pawn to e4.' } },
          { san: 'e5', explain: { ru: 'Ответ по центру.', en: 'Central reply.' } },
          { san: 'Nf3', explain: { ru: 'Развиваем коня.', en: 'Develop knight.' }, hint: { ru: 'Конь на f3.', en: 'Knight to f3.' } },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          { san: 'Bc4', explain: { ru: 'Итальянский слон.', en: 'Italian bishop.' }, hint: { ru: 'Слон на c4.', en: 'Bishop to c4.' } },
          {
            san: 'Nd4',
            explain: {
              ru: 'ВНИМАНИЕ — ЛОВУШКА! Чёрные «зевают» пешку e5. Если жадно взять 4.Nxe5??, последует 4…Qg5! с двойным ударом на g2 и e5 — и белые проигрывают!',
              en: 'TRAP ALERT! Black baits the e5 pawn. Grabbing 4.Nxe5?? walks into 4…Qg5! double-attacking g2 and e5.',
            },
            arrows: [{ from: 'd8', to: 'g5', kind: 'warn' }],
            targets: ['d4'],
          },
          {
            san: 'Nxd4',
            explain: {
              ru: 'Хладнокровно забираем наглого коня! Чёрные потратили два хода конём, испортили себе структуру сдвоенными пешками и отстали в развитии.',
              en: 'Calmly capture the intruder! Black wasted two tempos and ruins their pawn structure.',
            },
            hint: { ru: 'НЕ бери пешку e5 — просто убери назойливого коня с доски!', en: 'Do NOT take e5 — simply capture the intrusive knight!' },
            trap: {
              ru: '4.Nxe5?? — смертельная ошибка из-за 4…Qg5! 5.Nxf7 Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3# (спёртый мат!).',
              en: '4.Nxe5?? loses on the spot to 4…Qg5! 5.Nxf7 Qxg2 6.Rf1 Qxe4+ 7.Be2 Nf3#!',
            },
          },
          { san: 'exd4', explain: { ru: 'Чёрные отыгрывают коня, но пешка d4 слабая и мешает им развиваться.', en: 'Black recaptures, leaving a weak d4 pawn.' } },
          {
            san: 'O-O',
            explain: {
              ru: 'Рокировка! У белых уже развит слон и спрятан король, а у чёрных все фигуры спят дома.',
              en: 'Castle! White has a developed bishop and safe king while Black’s pieces are all asleep.',
            },
            hint: { ru: 'Быстро спрячь короля, опережая чёрных в развитии.', en: 'Castle quickly to maximize your lead in development.' },
          },
          { san: 'd6', explain: { ru: 'Чёрные пытаются открыть своего слона.', en: 'Black tries to free their bishop.' } },
          {
            san: 'd3',
            explain: {
              ru: 'Надёжно укрепляем e4 и выпускаем слона c1. В дальнейшем играем c3, подрывая слабую пешку d4.',
              en: 'Solidly defend e4 and free the c1 bishop; next up is c3 to undermine d4.',
            },
            hint: { ru: 'Укрепи центр и открой дорогу чернопольному слону.', en: 'Reinforce the center and open the dark-squared bishop.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 2. LONDON SYSTEM (WHITE)
  // =========================================================================
  {
    id: 'london',
    eco: 'D02',
    color: 'w',
    difficulty: 1,
    name: { ru: 'Лондонская система', en: 'London System' },
    tagline: {
      ru: 'Железная пирамида c3–d4–e3, понятная схема почти против любого ответа чёрных.',
      en: 'Rock-solid c3–d4–e3 pyramid with an intuitive plan against almost anything.',
    },
    memoryRule: {
      ru: 'Сначала выведи Bf4 ДО e3! На обычную игру строй пирамиду e3–Nd2–c3–Ngf3; на Qb6 смело ставь Qb3; на g6/Bg7 атакуй с Nc3 + h4!',
      en: 'Always develop Bf4 BEFORE e3! Build the e3–Nd2–c3 pyramid vs d5; meet Qb6 with Qb3; against g6/Bg7 attack with Nc3 + h4!',
    },
    previewFen: 'rn1qkb1r/pp2pppp/5n2/2pp4/3P1B2/2P1PN2/PP1N1PPP/R2QKB1R w KQkq - 2 6',
    branches: [
      {
        id: 'london-classic',
        name: { ru: 'Классическая пирамида', en: 'Classic Pyramid' },
        triggerMove: '1…d5',
        triggerText: { ru: 'Если чёрные спокойно отвечают 1…d5 и 2…Nf6', en: 'When Black replies classically with 1…d5 and 2…Nf6' },
        goal: {
          ru: 'Пирамида c3–d4–e3 готова! Дальше Bd3, O-O и захват форпоста e5 конём.',
          en: 'The c3–d4–e3 pyramid is complete! Next: Bd3, O-O, and plant a knight on e5.',
        },
        steps: [
          {
            san: 'd4',
            explain: { ru: 'Захватываем центр ферзевой пешкой и сразу открываем слона c1.', en: 'Claim the center and immediately open the c1 bishop.' },
            hint: { ru: 'Начни партию ферзевой пешкой.', en: 'Start with the queen pawn.' },
          },
          { san: 'd5', explain: { ru: 'Чёрные фиксируют центр.', en: 'Black stakes out d5.' } },
          {
            san: 'Bf4',
            explain: {
              ru: 'Золотое правило Лондона: выводим слона ЗА пределы пешечной цепи ДО хода e3, чтобы он не остался запертым!',
              en: 'Golden rule of the London: develop the bishop OUTSIDE the pawn chain BEFORE playing e3!',
            },
            hint: { ru: 'Сначала выпусти чернопольного слона, пока пешка e2 его не заперла.', en: 'Bring the dark-squared bishop outside before e3 locks it in.' },
            targets: ['f4'],
          },
          { san: 'Nf6', explain: { ru: 'Чёрные развивают коня и контролируют e4.', en: 'Black develops the knight and eyes e4.' } },
          {
            san: 'e3',
            explain: {
              ru: 'Теперь слон уже на свободе — можно спокойно закрыть цепь, защитив d4 и открыв слона f1.',
              en: 'Now that Bf4 is outside, play e3 to fortify d4 and free the f1 bishop.',
            },
            hint: { ru: 'Укрепи d4 пешкой и открой второго слона.', en: 'Support d4 and open your light-squared bishop.' },
          },
          { san: 'e6', explain: { ru: 'Чёрные тоже строят крепкий центр.', en: 'Black reinforces d5.' } },
          {
            san: 'Nd2',
            explain: {
              ru: 'Конь идёт именно на d2 (а НЕ на c3!), чтобы не мешать пешке c2 встать на c3 и завершить пирамиду.',
              en: 'Put the knight on d2 (not c3!) so your c-pawn stays free to build the pyramid on c3.',
            },
            hint: { ru: 'Развей ферзевого коня так, чтобы НЕ заблокировать пешку c2.', en: 'Develop the queenside knight without blocking the c-pawn.' },
            targets: ['c3'],
          },
          { san: 'c5', explain: { ru: 'Чёрные подрывают твой центр — классическая реакция против Лондона.', en: 'Black challenges your d4 pawn with c5.' } },
          {
            san: 'c3',
            explain: {
              ru: 'Пирамида c3–d4–e3 построена! На cxd4 мы всегда ответим exd4 (или cxd4), сохраняя каменный центр.',
              en: 'The c3–d4–e3 pyramid is complete! Against cxd4 you recapture cleanly and keep a rock-solid center.',
            },
            hint: { ru: 'Заверши знаменитую лондонскую треугольную пирамиду.', en: 'Complete the famous London pawn triangle.' },
            targets: ['c3', 'd4', 'e3'],
          },
          { san: 'Nc6', explain: { ru: 'Чёрные наращивают давление на d4.', en: 'Black adds pressure to d4.' } },
          {
            san: 'Ngf3',
            explain: {
              ru: 'Выводим второго коня с контролем ключевого форпоста e5. Впереди Bd3 и O-O!',
              en: 'Develop the second knight controlling the key e5 outpost. Bd3 and O-O come next!',
            },
            hint: { ru: 'Развей королевского коня с контролем поля e5.', en: 'Develop the kingside knight eyeing e5.' },
            targets: ['e5'],
          },
        ],
      },
      {
        id: 'london-qb6',
        name: { ru: 'Защита от набега Qb6 на b2', en: 'Meeting Early c5 + Qb6' },
        triggerMove: '4…Qb6',
        triggerText: { ru: 'Если чёрные рано бьют по b2 ходами c5 и Qb6', en: 'When Black attacks b2 early with c5 and Qb6' },
        goal: {
          ru: 'Ты спокойно защитил b2 без уступок; если чёрные меняются на b3, у тебя вскрывается линия a для ладьи!',
          en: 'b2 is safe; if Black trades queens on b3, you gain an open a-file for your rook!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Ферзевая пешка в центр.', en: 'Queen pawn to the center.' }, hint: { ru: 'Ход d4.', en: 'Play d4.' } },
          { san: 'd5', explain: { ru: 'Чёрные отвечают d5.', en: 'Black plays d5.' } },
          { san: 'Bf4', explain: { ru: 'Сначала выводим слона.', en: 'Bishop out first.' }, hint: { ru: 'Слон на f4.', en: 'Bishop to f4.' } },
          { san: 'c5', explain: { ru: 'Чёрные сразу атакуют центр и готовят выпад ферзя на b6.', en: 'Black attacks the center and prepares Qb6.' } },
          { san: 'e3', explain: { ru: 'Укрепляем d4.', en: 'Support d4.' }, hint: { ru: 'Пешка на e3.', en: 'Pawn to e3.' } },
          { san: 'Nc6', explain: { ru: 'Усиление давления на d4.', en: 'More pressure on d4.' } },
          { san: 'c3', explain: { ru: 'Строим пирамиду. Теперь на Qb6 у нас готов ответ!', en: 'Build the pyramid, ready for Qb6.' }, hint: { ru: 'Заверши треугольник пешкой c.', en: 'Complete the pawn triangle.' } },
          {
            san: 'Qb6',
            explain: {
              ru: 'Развилка! Главная головная боль новичков в Лондоне — чёрный ферзь напал на беззащитную пешку b2.',
              en: 'Branch point! The #1 trick against the London: Black’s queen attacks your undefended b2 pawn.',
            },
            arrows: [{ from: 'b6', to: 'b2', kind: 'warn' }],
          },
          {
            san: 'Qb3',
            explain: {
              ru: 'Самый надёжный ответ! Мы защищаем b2 и предлагаем размен ферзей: если 5…Qxb3 6.axb3, наша ладья a1 сразу оживает на открытой линии a!',
              en: 'The cleanest answer! Defend b2 and offer a queen trade — after Qxb3 axb3, your a1 rook rules the open a-file!',
            },
            hint: { ru: 'Защити b2 ферзём, предложив размен с выгодой для своей ладьи a1.', en: 'Defend b2 with your queen, welcoming a trade that opens your a-file.' },
            targets: ['b2', 'a1'],
          },
          { san: 'c4', explain: { ru: 'Чёрные отказываются от размена и толкают ферзя назад, захватывая пространство.', en: 'Black avoids the trade and pushes c4.' } },
          {
            san: 'Qc2',
            explain: {
              ru: 'Отходим на идеальную клетку c2: ферзь контролирует прорыв e4, держит b2 и не мешает развитию коня на d2!',
              en: 'Retreat to c2: the queen supports an eventual e4 break, guards b2, and leaves d2 open for the knight!',
            },
            hint: { ru: 'Отступи ферзём на поле, откуда он поддержит будущий прорыв e4.', en: 'Retreat the queen to a square that supports an e4 break.' },
            targets: ['e4'],
          },
        ],
      },
      {
        id: 'london-kid',
        name: { ru: 'Джобава-атака против g6/Bg7', en: 'Attacking the King’s Indian Setup' },
        triggerMove: '2…g6',
        triggerText: { ru: 'Если чёрные строят «домик» 1…Nf6 и 2…g6', en: 'When Black fianchettoes with 1…Nf6 and 2…g6' },
        goal: {
          ru: 'Ты подготовил штурм h4–h5 против короткой рокировки чёрных!',
          en: 'You launched a direct h4–h5 kingside attack against Black’s fianchetto!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Захватываем центр.', en: 'Claim the center.' }, hint: { ru: 'Ход d4.', en: 'Play d4.' } },
          { san: 'Nf6', explain: { ru: 'Гибкий ответ чёрных.', en: 'Flexible knight move.' } },
          { san: 'Bf4', explain: { ru: 'Лондонский слон на диагонали h2–b8.', en: 'London bishop takes the diagonal.' }, hint: { ru: 'Слон на f4.', en: 'Bishop to f4.' } },
          {
            san: 'g6',
            explain: {
              ru: 'Развилка! Чёрные готовят Bg7 и короткую рокировку — пешка на g6 станет «крючком» для нашей атаки пешкой h!',
              en: 'Branch point! Black prepares Bg7 and O-O — the g6 pawn gives us a hook to attack with h4–h5!',
            },
            targets: ['g6'],
          },
          {
            san: 'Nc3',
            explain: {
              ru: 'Против g6 ставим коня АКТИВНО на c3 (план Джобавы): грозим Nb5 на c7 и поддерживаем быстрый удар e4 или Qd2 + O-O-O!',
              en: 'Against g6, put the knight actively on c3 (Jobava setup): eyes b5 and prepares fast kingside play!',
            },
            hint: { ru: 'Против g6 играй острее — выведи ферзевого коня на самое активное центральное поле.', en: 'Against g6 play aggressively — put the queenside knight on its most active square.' },
          },
          { san: 'd5', explain: { ru: 'Чёрные не пускают пешку на e4 и прикрывают c6.', en: 'Black prevents e4 and guards c6.' } },
          { san: 'e3', explain: { ru: 'Укрепляем d4 и открываем слона f1.', en: 'Solidify d4 and free the f1 bishop.' }, hint: { ru: 'Поддержи центр ходом e3.', en: 'Support the center with e3.' } },
          { san: 'Bg7', explain: { ru: 'Чёрные завершают фианкетто.', en: 'Black completes the fianchetto.' } },
          {
            san: 'h4',
            explain: {
              ru: 'Главный приём против домика g6: тараним пешкой h4–h5, чтобы вскрыть линию h прямо на чёрного короля!',
              en: 'Key weapon against g6: march h4–h5 to rip open the h-file straight at Black’s king!',
            },
            hint: { ru: 'Пешка g6 — зацепка! Начни таран крайней пешкой королевского фланга.', en: 'The g6 pawn is a hook! Launch your rook pawn up the kingside.' },
            arrows: [{ from: 'h4', to: 'h5', kind: 'idea' }],
          },
          { san: 'O-O', explain: { ru: 'Чёрные всё равно уходят в короткую рокировку под нашу атаку.', en: 'Black castles straight into the attack.' } },
          {
            san: 'Be2',
            explain: {
              ru: 'Поддерживаем прорыв h5 (если чёрные сыграют h5, наш слон прикроет g4, а ладья h1 уже в бою).',
              en: 'Supports h5 and keeps the kingside fully protected while your h1 rook is already active.',
            },
            hint: { ru: 'Выведи белопольного слона, чтобы поддержать дальнейшее продвижение h5.', en: 'Develop the light-squared bishop to back up h5.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 3. QUEEN'S GAMBIT (WHITE)
  // =========================================================================
  {
    id: 'queens-gambit',
    eco: 'D30',
    color: 'w',
    difficulty: 2,
    name: { ru: 'Ферзевый гамбит', en: 'Queen’s Gambit' },
    tagline: {
      ru: 'Королевская классика: борьба за центр и перевес в пространстве с первых ходов.',
      en: 'Classical powerhouse: central domination and lasting spatial advantage.',
    },
    memoryRule: {
      ru: 'После 2.c4: на 2…e6 развивайся Nc3–Bg5–e3; на 2…dxc4 сразу хватай центр 3.e4!; на 2…c6 играй Nf3–Nc3 и останови …b5 ходом a4!',
      en: 'After 2.c4: vs 2…e6 play Nc3–Bg5–e3; vs 2…dxc4 seize the center with 3.e4!; vs 2…c6 play Nf3–Nc3 and stop …b5 with a4!',
    },
    previewFen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',
    branches: [
      {
        id: 'qgd',
        name: { ru: 'Отказанный (2…e6)', en: 'Queen’s Gambit Declined' },
        triggerMove: '2…e6',
        triggerText: { ru: 'Если чёрные защищают d5 ходом 2…e6', en: 'When Black defends d5 with 2…e6' },
        goal: {
          ru: 'У белых идеальное развитие, неприятная связка на f6, а белопольный слон чёрных c8 заперт пешкой e6.',
          en: 'Ideal development, annoying pin on f6, while Black’s c8 bishop is trapped behind e6.',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Захват центра.', en: 'Occupy the center.' }, hint: { ru: 'Ход d4.', en: 'Play d4.' } },
          { san: 'd5', explain: { ru: 'Чёрные отвечают в центре.', en: 'Black meets d4.' } },
          {
            san: 'c4',
            explain: {
              ru: 'Ферзевый гамбит! Мы предлагаем фланговую пешку c4 в обмен на центральную пешку d5 чёрных (и легко её отыграем).',
              en: 'The Queen’s Gambit! Offer a wing pawn to deflect Black’s central d5 pawn.',
            },
            hint: { ru: 'Атакуй центральную пешку d5 с фланга.', en: 'Challenge Black’s d5 pawn from the flank.' },
            arrows: [{ from: 'c4', to: 'd5', kind: 'idea' }],
          },
          { san: 'e6', explain: { ru: 'Развилка! Чёрные укрепляют центр, но запирают своего слона c8.', en: 'Branch point! Black reinforces d5, locking in the c8 bishop.' } },
          {
            san: 'Nc3',
            explain: { ru: 'Усиливаем давление на d5 и берём под контроль e4.', en: 'Add pressure to d5 and eye e4.' },
            hint: { ru: 'Развей ферзевого коня с давлением на центр.', en: 'Develop the queenside knight pressuring d5.' },
          },
          { san: 'Nf6', explain: { ru: 'Чёрные выводят коня на защиту d5.', en: 'Black defends d5 with the knight.' } },
          {
            san: 'Bg5',
            explain: {
              ru: 'Знаменитая связка! Выводим слона до хода e3 и связываем защитника поля d5.',
              en: 'Classic pin! Develop the bishop before e3 and pin the defender of d5.',
            },
            hint: { ru: 'Выведи слона до хода e3 и свяжи коня f6.', en: 'Develop the bishop before e3 and pin the f6 knight.' },
            arrows: [{ from: 'g5', to: 'd8', kind: 'idea' }],
          },
          { san: 'Be7', explain: { ru: 'Чёрные развязывают коня и готовят рокировку.', en: 'Black breaks the pin and prepares to castle.' } },
          {
            san: 'e3',
            explain: { ru: 'Открываем слона f1 и защищаем пешку c4.', en: 'Open the f1 bishop and guard c4.' },
            hint: { ru: 'Открой слона f1 и укрепи центр.', en: 'Free the f1 bishop and solidify.' },
          },
          { san: 'O-O', explain: { ru: 'Рокировка чёрных.', en: 'Black castles.' } },
          {
            san: 'Nf3',
            explain: { ru: 'Завершаем развитие коней. Впереди Bd3/Rc1 и гармоничная борьба за центр.', en: 'Complete knight development; Bd3 and Rc1 come next.' },
            hint: { ru: 'Выведи второго коня.', en: 'Develop the kingside knight.' },
          },
        ],
      },
      {
        id: 'qga',
        name: { ru: 'Принятый (2…dxc4)', en: 'Queen’s Gambit Accepted' },
        triggerMove: '2…dxc4',
        triggerText: { ru: 'Если чёрные берут пешку 2…dxc4', en: 'When Black accepts the pawn with 2…dxc4' },
        goal: {
          ru: 'Ты захватил весь центр, легко отыграл пешку и перегнал чёрных в развитии!',
          en: 'You seized the full center, won the pawn back easily, and lead in development!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Центр.', en: 'Center.' }, hint: { ru: 'Ход d4.', en: 'Play d4.' } },
          { san: 'd5', explain: { ru: 'Ответ чёрных.', en: 'Black responds.' } },
          { san: 'c4', explain: { ru: 'Предлагаем гамбит.', en: 'Offer the gambit.' }, hint: { ru: 'Ход c4.', en: 'Play c4.' } },
          {
            san: 'dxc4',
            explain: {
              ru: 'Развилка! Чёрные сдали центр ради пешки c4. Попытка удержать её (…b5) обычно проигрывает — а мы сейчас захватим ВЕСЬ центр!',
              en: 'Branch point! Black gives up the center for c4. Now seize the entire center!',
            },
          },
          {
            san: 'e4',
            explain: {
              ru: 'Занимаем весь центр двумя пешками сразу и открываем слона f1, чтобы мгновенно вернуть пешку c4!',
              en: 'Build a massive two-pawn center and immediately attack c4 with the f1 bishop!',
            },
            hint: { ru: 'Чёрные ушли из центра — поставь вторую центральную пешку сразу на две клетки!', en: 'Black abandoned the center — push your e-pawn two squares!' },
            arrows: [{ from: 'f1', to: 'c4', kind: 'idea' }],
          },
          { san: 'Nf6', explain: { ru: 'Чёрные контратакуют пешку e4.', en: 'Black counterattacks e4.' } },
          {
            san: 'e5',
            explain: {
              ru: 'Не защищаемся пассивно — двигаем пешку вперёд с нападением на коня!',
              en: 'Don’t defend passively — push forward and kick the knight!',
            },
            hint: { ru: 'Уведи пешку e4 из-под боя с нападением на чёрного коня.', en: 'Advance the e-pawn to attack Black’s knight.' },
          },
          { san: 'Nd5', explain: { ru: 'Конь занимает центральное поле.', en: 'The knight hops to d5.' } },
          {
            san: 'Bxc4',
            explain: {
              ru: 'Возвращаем пешку с развитием слона на отличную диагональ (прицел на d5 и f7)!',
              en: 'Regain the pawn with tempo, activating the bishop toward d5 and f7!',
            },
            hint: { ru: 'Отыграй пешку слоном.', en: 'Recapture the c4 pawn with your bishop.' },
          },
          { san: 'Nb6', explain: { ru: 'Чёрные прогоняют слона.', en: 'Black kicks the bishop.' } },
          {
            san: 'Bb3',
            explain: {
              ru: 'Сохраняем грозного слона на диагонали a2–g8. У белых шикарное пространство и лёгкое развитие!',
              en: 'Keep the dangerous bishop on the a2–g8 diagonal with a great space advantage!',
            },
            hint: { ru: 'Уведи слона, сохранив прицел на f7.', en: 'Retreat the bishop while keeping the a2–g8 diagonal.' },
          },
        ],
      },
      {
        id: 'slav',
        name: { ru: 'Славянская защита (2…c6)', en: 'Slav Defense' },
        triggerMove: '2…c6',
        triggerText: { ru: 'Если чёрные защищают d5 ходом 2…c6', en: 'When Black supports d5 with 2…c6' },
        goal: {
          ru: 'Ты не дал чёрным удержать пешку c4 ходом …b5 и сохранил сильный центр.',
          en: 'You prevented …b5 from holding the c4 pawn and kept full central control.',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Центр.', en: 'Center.' }, hint: { ru: 'Ход d4.', en: 'Play d4.' } },
          { san: 'd5', explain: { ru: 'Ответ чёрных.', en: 'Black plays d5.' } },
          { san: 'c4', explain: { ru: 'Ферзевый гамбит.', en: 'Queen’s Gambit.' }, hint: { ru: 'Ход c4.', en: 'Play c4.' } },
          {
            san: 'c6',
            explain: {
              ru: 'Развилка! Славянская защита: чёрные защищают d5, НЕ запирая своего слона c8, и готовы забрать dxc4 с поддержкой …b5.',
              en: 'Branch point! The Slav supports d5 without locking in c8, preparing dxc4 + …b5.',
            },
          },
          {
            san: 'Nf3',
            explain: { ru: 'Гибко развиваем коня, контролируя e5 и избегая острых гамбитов после 3.Nc3 e5.', en: 'Develop the knight first, guarding e5 flexibly.' },
            hint: { ru: 'Начни развитие с королевского коня.', en: 'Develop the kingside knight first.' },
          },
          { san: 'Nf6', explain: { ru: 'Чёрные выводят коня.', en: 'Black develops the knight.' } },
          {
            san: 'Nc3',
            explain: { ru: 'Усиливаем давление на центр.', en: 'Increase central pressure.' },
            hint: { ru: 'Выведи второго коня на c3.', en: 'Develop the second knight to c3.' },
          },
          { san: 'dxc4', explain: { ru: 'Чёрные берут c4 и грозят удержать пешку ходом 5…b5!', en: 'Black captures c4 and threatens to keep it with 5…b5!' }, targets: ['b5'] },
          {
            san: 'a4',
            explain: {
              ru: 'Ключевой ход против Славянской! Жёстко запрещаем …b5 — теперь пешка c4 обречена.',
              en: 'Essential Slav move! Strictly stops …b5 so Black cannot keep the c4 pawn.',
            },
            hint: { ru: 'Не дай чёрным укрепить пешку c4 ходом …b5!', en: 'Stop Black from defending c4 with …b5!' },
            targets: ['b5'],
          },
          { san: 'Bf5', explain: { ru: 'Чёрные выводят своего «славянского» слона до хода e6.', en: 'Black brings out the Slav bishop before playing e6.' } },
          {
            san: 'e3',
            explain: {
              ru: 'Спокойно открываем слона f1, чтобы на следующем ходу забрать пешку c4 и рокировать.',
              en: 'Calmly open the f1 bishop to win back c4 next move and castle.',
            },
            hint: { ru: 'Открой слона f1 для взятия пешки c4.', en: 'Open the f1 bishop to recapture on c4.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 4. RUY LOPEZ / SPANISH GAME (WHITE)
  // =========================================================================
  {
    id: 'ruy-lopez',
    eco: 'C65',
    color: 'w',
    difficulty: 2,
    name: { ru: 'Испанская партия', en: 'Ruy Lopez (Spanish Game)' },
    tagline: {
      ru: 'Любимый дебют чемпионов мира: долгосрочное давление на центр чёрных.',
      en: 'Favorite of world champions: lasting strategic pressure on Black’s center.',
    },
    memoryRule: {
      ru: 'После 3.Bb5: на 3…a6 отходи Ba4 → O-O → Re1 → c3 (или бей Bxc6!); на 3…Nf6 (Берлин) не бойся отдавать e4 — 4.O-O и 5.Re1 всё отыгрывают!',
      en: 'After 3.Bb5: vs 3…a6 play Ba4 → O-O → Re1 → c3 (or trade Bxc6); vs 3…Nf6 (Berlin) castle anyway — 5.Re1 wins the e5 pawn back!',
    },
    previewFen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
    branches: [
      {
        id: 'morphy',
        name: { ru: 'Классика (Защита Морфи 3…a6)', en: 'Morphy Defense (3…a6)' },
        triggerMove: '3…a6',
        triggerText: { ru: 'Если чёрные сразу спрашивают слона 3…a6', en: 'When Black challenges the bishop with 3…a6' },
        goal: {
          ru: 'Испанский слон занял идеальное гнездо на b3, ладья на e1, и ты готов нанести удар d4!',
          en: 'Your Spanish bishop sits safely on b3, rook on e1, ready for the d4 central break!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Захват центра.', en: 'Claim the center.' }, hint: { ru: 'Ход e4.', en: 'Play e4.' } },
          { san: 'e5', explain: { ru: 'Ответ чёрных.', en: 'Black replies.' } },
          { san: 'Nf3', explain: { ru: 'Нападение на e5.', en: 'Attack e5.' }, hint: { ru: 'Конь на f3.', en: 'Knight to f3.' } },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          {
            san: 'Bb5',
            explain: {
              ru: 'Испанская партия: слон давит на защитника пешки e5 — коня c6.',
              en: 'The Ruy Lopez: put immediate pressure on the c6 knight defending e5.',
            },
            hint: { ru: 'Выведи слона с давлением на коня c6.', en: 'Develop the bishop pressuring c6.' },
            arrows: [{ from: 'b5', to: 'c6', kind: 'idea' }],
          },
          { san: 'a6', explain: { ru: 'Развилка! Чёрные прогоняют слона.', en: 'Branch point! Black kicks the bishop.' } },
          {
            san: 'Ba4',
            explain: { ru: 'Сохраняем давление по диагонали a4–e8.', en: 'Keep the pressure along the a4–e8 diagonal.' },
            hint: { ru: 'Отступи слоном, сохранив связку/давление на c6.', en: 'Retreat while keeping pressure on c6.' },
          },
          { san: 'Nf6', explain: { ru: 'Чёрные нападают на пешку e4.', en: 'Black attacks e4.' } },
          {
            san: 'O-O',
            explain: {
              ru: 'Не защищаемся пассивно — рокируем! Пешка e4 косвенно защищена будущим Re1.',
              en: 'Castle calmly! The e4 pawn is tactically protected by Re1.',
            },
            hint: { ru: 'Игнорируй угрозу e4 и сделай рокировку!', en: 'Ignore the e4 threat and castle!' },
          },
          { san: 'Be7', explain: { ru: 'Чёрные не рискуют брать e4 и готовят рокировку.', en: 'Black declines e4 and prepares to castle.' } },
          {
            san: 'Re1',
            explain: { ru: 'Надёжно защищаем e4 ладьёй — теперь реально грозим Bxc6 + Nxe5!', en: 'Defend e4 with the rook — now Bxc6 + Nxe5 is a real threat!' },
            hint: { ru: 'Защити пешку e4 ладьёй, освобождая королевский фланг.', en: 'Defend e4 with your rook.' },
          },
          { san: 'b5', explain: { ru: 'Чёрные оттесняют слона, чтобы спасти пешку e5.', en: 'Black pushes b5 to drive the bishop away.' } },
          {
            san: 'Bb3',
            explain: { ru: 'Легендарный испанский слон на b3 целится в f7.', en: 'The iconic Spanish bishop aims at f7 from b3.' },
            hint: { ru: 'Отведи слона на диагональ a2–g8.', en: 'Retreat the bishop to the a2–g8 diagonal.' },
          },
          { san: 'd6', explain: { ru: 'Чёрные укрепляют e5.', en: 'Black solidly defends e5.' } },
          {
            san: 'c3',
            explain: {
              ru: 'Двойная польза: готовим прорыв d4 и открываем слону b3 убежище на c2 от …Na5!',
              en: 'Dual purpose: prepare d4 AND give the b3 bishop a hideout on c2 against …Na5!',
            },
            hint: { ru: 'Подготовь d4 и отход слона b3 на c2.', en: 'Prepare d4 and a c2 retreat for the b3 bishop.' },
            targets: ['d4', 'c2'],
          },
        ],
      },
      {
        id: 'berlin',
        name: { ru: 'Берлинская защита (3…Nf6)', en: 'Berlin Defense (3…Nf6)' },
        triggerMove: '3…Nf6',
        triggerText: { ru: 'Если чёрные сразу контратакуют e4 ходом 3…Nf6', en: 'When Black counterattacks e4 immediately with 3…Nf6' },
        goal: {
          ru: 'Ты спокойно отыграл пешку, избежал скучного эндшпиля и сохранил преимущество в развитии.',
          en: 'You won the pawn back cleanly while keeping a lively middlegame edge.',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Центр.', en: 'Center.' }, hint: { ru: 'Ход e4.', en: 'Play e4.' } },
          { san: 'e5', explain: { ru: 'Ответ чёрных.', en: 'Black replies.' } },
          { san: 'Nf3', explain: { ru: 'Нападаем на e5.', en: 'Attack e5.' }, hint: { ru: 'Конь на f3.', en: 'Knight to f3.' } },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          { san: 'Bb5', explain: { ru: 'Испанский слон.', en: 'Spanish bishop.' }, hint: { ru: 'Слон на b5.', en: 'Bishop to b5.' } },
          { san: 'Nf6', explain: { ru: 'Развилка! Берлинская защита: чёрные бьют по e4.', en: 'Branch point! The Berlin attacks your e4 pawn.' } },
          {
            san: 'O-O',
            explain: { ru: 'Хладнокровно рокируем — брать на e4 безопасно для нас, потому что мы вскроем линию e против чёрного короля!', en: 'Castle coolly — if Black takes e4, the open e-file targets their uncastled king!' },
            hint: { ru: 'Не защищай e4 — сделай рокировку!', en: 'Don’t defend e4 — castle!' },
          },
          { san: 'Nxe4', explain: { ru: 'Чёрные забрали e4.', en: 'Black captures e4.' } },
          {
            san: 'Re1',
            explain: {
              ru: 'Против Берлина 5.Re1 — практичный и ясный путь (без зубрежки длинного эндшпиля после 5.d4): прогоняем коня и отыгрываем e5!',
              en: 'Practical weapon against the Berlin: kick the knight and win e5 back without memorizing deep endgame theory!',
            },
            hint: { ru: 'Поставь ладью на открывшуюся линию e с нападением на коня!', en: 'Put your rook on the open e-file attacking the knight!' },
            arrows: [{ from: 'e1', to: 'e8', kind: 'idea' }],
          },
          { san: 'Nd6', explain: { ru: 'Конь уходит и нападает на нашего слона b5.', en: 'The knight retreats and hits our b5 bishop.' } },
          {
            san: 'Nxe5',
            explain: {
              ru: 'Сначала забираем e5! Чёрные НЕ могут бить 6…Nxb5?? из-за смертельного вскрытого шаха 7.Nxc6+ с выигрышем ферзя!',
              en: 'Take e5 first! Black CANNOT capture 6…Nxb5?? because of the devastating discovered check 7.Nxc6+ winning the queen!',
            },
            hint: { ru: 'Не убирай слона — забери пешку e5! Бить слона нельзя из-за вскрытого шаха.', en: 'Don’t retreat yet — grab e5! Your bishop is tactically immune due to a discovered check.' },
            arrows: [{ from: 'e5', to: 'c6', kind: 'idea' }],
          },
          { san: 'Be7', explain: { ru: 'Чёрные закрывают линию e, теперь наш слон b5 действительно под боем.', en: 'Black blocks the e-file — now b5 is actually threatened.' } },
          {
            san: 'Bf1',
            explain: {
              ru: 'Фирменный отход слона на f1: сохраняем пару слонов, конь d6 мешает чёрным развить пешку d7, а мы играем d4 с перевесом!',
              en: 'Classic retreat to f1: preserve the bishop, leave Nd6 awkward, and play d4 next!',
            },
            hint: { ru: 'Уведи слона из-под боя на безопасное поле, не закрывая пешку d2.', en: 'Retreat the bishop safely without blocking the d-pawn.' },
          },
        ],
      },
      {
        id: 'exchange',
        name: { ru: 'Разменный вариант (4.Bxc6)', en: 'Exchange Variation (4.Bxc6)' },
        triggerMove: '3…a6 (4.Bxc6)',
        triggerText: { ru: 'Простая стратегическая опция против 3…a6 — портим пешки чёрным!', en: 'Simple strategic weapon vs 3…a6 — damage Black’s pawn structure!' },
        goal: {
          ru: 'Если разменять все фигуры, твои 4 пешки против 3 на королевском фланге легко дадут проходную!',
          en: 'In any king-and-pawn endgame, your healthy 4-vs-3 kingside majority wins!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Центр.', en: 'Center.' }, hint: { ru: 'Ход e4.', en: 'Play e4.' } },
          { san: 'e5', explain: { ru: 'Ответ чёрных.', en: 'Black replies.' } },
          { san: 'Nf3', explain: { ru: 'Нападаем на e5.', en: 'Attack e5.' }, hint: { ru: 'Конь на f3.', en: 'Knight to f3.' } },
          { san: 'Nc6', explain: { ru: 'Защита e5.', en: 'Defends e5.' } },
          { san: 'Bb5', explain: { ru: 'Испанский слон.', en: 'Spanish bishop.' }, hint: { ru: 'Слон на b5.', en: 'Bishop to b5.' } },
          { san: 'a6', explain: { ru: 'Чёрные прогоняют слона.', en: 'Black kicks the bishop.' } },
          {
            san: 'Bxc6',
            explain: {
              ru: 'Разменный вариант Фишера! Мы сдваиваем чёрным пешки на линии c, создавая себе здоровое пешечное большинство 4 на 3 на королевском фланге.',
              en: 'Fischer’s Exchange Variation! Double Black’s c-pawns to create a winning 4-vs-3 kingside majority.',
            },
            hint: { ru: 'Испорть пешечную структуру чёрных на ферзевом фланге.', en: 'Capture on c6 to damage Black’s pawn structure.' },
          },
          { san: 'dxc6', explain: { ru: 'Чёрные открывают ферзя и слона.', en: 'Black opens lines for queen and bishop.' } },
          {
            san: 'O-O',
            explain: {
              ru: 'Опять ловушка наоборот: брать 5.Nxe5? рано из-за 5…Qd4! (двойной удар на e5 и e4). Сначала рокируем — и теперь e5 действительно висит!',
              en: 'Don’t grab 5.Nxe5? right away (5…Qd4! wins e4 back). Castle first — now Nxe5 is a real threat!',
            },
            hint: { ru: 'Не бери e5 сразу (из-за Qd4!) — сначала рокируй!', en: 'Don’t take e5 yet (Qd4!) — castle first!' },
            trap: { ru: '5.Nxe5? Qd4! 6.Nf3 Qxe4+ — чёрные легко отыгрывают пешку.', en: '5.Nxe5? Qd4! immediately regains the pawn with activity.' },
          },
          { san: 'f6', explain: { ru: 'Чёрные защищают пешку e5 пешкой f6.', en: 'Black defends e5 with f6.' } },
          {
            san: 'd4',
            explain: { ru: 'Сразу вскрываем центр, пока чёрный король не успел рокировать!', en: 'Open the center immediately while Black’s king is still in the middle!' },
            hint: { ru: 'Ударь по центру второй центральной пешкой.', en: 'Break open the center with d4.' },
          },
          { san: 'exd4', explain: { ru: 'Чёрные вынуждены разменяться.', en: 'Black trades in the center.' } },
          {
            san: 'Nxd4',
            explain: { ru: 'Превосходный центральный конь и чистый стратегический план на всю партию!', en: 'Dominant central knight and a crystal-clear strategic plan!' },
            hint: { ru: 'Возьми пешку d4 конём.', en: 'Recapture on d4 with the knight.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 5. CARO-KANN DEFENSE (BLACK)
  // =========================================================================
  {
    id: 'caro-kann',
    eco: 'B12',
    color: 'b',
    difficulty: 1,
    name: { ru: 'Защита Каро-Канн', en: 'Caro-Kann Defense' },
    tagline: {
      ru: 'Сверхнадёжный ответ на 1.e4: твёрдый центр, активный белопольный слон и минимум ловушек.',
      en: 'Ultra-solid answer to 1.e4: tough structure, active light-squared bishop, zero traps.',
    },
    memoryRule: {
      ru: 'Главный секрет Каро-Канна: выпусти слона Bf5 (или Bg4) ДО хода e6! На 3.e5 бей базу ходом …c5; на 3.Nc3 бери dxe4 и выводи Bf5.',
      en: 'Caro-Kann secret: develop Bf5 (or Bg4) BEFORE playing e6! Vs 3.e5 undermine d4 with …c5; vs 3.Nc3 take dxe4 and play Bf5.',
    },
    previewFen: 'rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 1 4',
    branches: [
      {
        id: 'ck-advance',
        name: { ru: 'Закрытый вариант (3.e5)', en: 'Advance Variation (3.e5)' },
        triggerMove: '3.e5',
        triggerText: { ru: 'Если белые двигают пешку вперёд 3.e5', en: 'When White pushes past with 3.e5' },
        goal: {
          ru: 'Ты вывел слона на свободу до e6 и уже атакуешь базу цепи d4 ходом …c5!',
          en: 'Your c8 bishop is free outside the pawn chain and …c5 strikes the base of White’s center!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые открывают партию ходом e4.', en: 'White opens with e4.' } },
          {
            san: 'c6',
            explain: { ru: 'Готовим удар d5 с поддержкой пешки c6 (чтобы слон c8 не оказался заперт, как во Французской!).', en: 'Prepare d5 with c-pawn support so our c8 bishop stays free!' },
            hint: { ru: 'Подготовь будущий ход d5 пешкой ферзевого фланга.', en: 'Prepare d5 using the c-pawn.' },
          },
          { san: 'd4', explain: { ru: 'Белые занимают весь центр.', en: 'White builds a full pawn center.' } },
          {
            san: 'd5',
            explain: { ru: 'Сразу бьём по пешке e4 — заставляем белых определиться с веткой!', en: 'Strike e4 right away, forcing White to choose a variation!' },
            hint: { ru: 'Нанеси подготовленный удар по центру.', en: 'Deliver the prepared central thrust.' },
          },
          { san: 'e5', explain: { ru: 'Развилка! Закрытый вариант: белые захватывают пространство, но освобождают нам диагональ для слона c8.', en: 'Branch point! Advance Variation: White grabs space, freeing our c8 bishop.' } },
          {
            san: 'Bf5',
            explain: {
              ru: 'Ключевая последовательность! Выводим слона на f5 ДО того, как сыграем e6 — во Французской защите чёрные о таком только мечтают.',
              en: 'Key move order! Bring the bishop out to f5 BEFORE e6 — French Defense players can only dream of this.',
            },
            hint: { ru: 'Выпусти белопольного слона ЗА пределы будущей пешечной цепи!', en: 'Develop your light-squared bishop OUTSIDE before playing e6!' },
            targets: ['f5'],
          },
          { san: 'Nf3', explain: { ru: 'Белые развивают коня и защищают d4.', en: 'White develops and guards d4.' } },
          {
            san: 'e6',
            explain: { ru: 'Теперь слон уже на свободе — можно спокойно закрыть цепь и открыть слона f8.', en: 'Now that Bf5 is active, lock down the center with e6 and free the f8 bishop.' },
            hint: { ru: 'Укрепи d5 и открой чернопольного слона.', en: 'Solidify d5 and free your dark-squared bishop.' },
          },
          { san: 'Be2', explain: { ru: 'Белые готовят рокировку.', en: 'White prepares to castle.' } },
          {
            san: 'c5',
            explain: {
              ru: 'Главный стратегический удар! Атакуем базу пешечной цепи белых (d4) и открываем путь коню на c6 и ферзю на b6.',
              en: 'Main strategic break! Attack the base of White’s pawn chain on d4 and clear c6 for your knight!',
            },
            hint: { ru: 'Подрывай базу пешечной цепи белых (пешку d4)!', en: 'Undermine the base of White’s pawn chain on d4!' },
            arrows: [{ from: 'c5', to: 'd4', kind: 'idea' }],
          },
        ],
      },
      {
        id: 'ck-classical',
        name: { ru: 'Классический вариант (3.Nc3)', en: 'Classical Variation (3.Nc3)' },
        triggerMove: '3.Nc3',
        triggerText: { ru: 'Если белые защищают e4 конём 3.Nc3 (или 3.Nd2)', en: 'When White defends e4 with 3.Nc3 (or 3.Nd2)' },
        goal: {
          ru: 'Ты сохранил отличного слона (предусмотрительно открыв форточку h6!) и получил крепчайшую позицию.',
          en: 'Your active bishop is safe thanks to the h6 hideout, with a rock-solid game ahead.',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'c6', explain: { ru: 'Защита Каро-Канн.', en: 'Caro-Kann Defense.' }, hint: { ru: 'Ход c6.', en: 'Play c6.' } },
          { san: 'd4', explain: { ru: 'Захват центра.', en: 'White claims the center.' } },
          { san: 'd5', explain: { ru: 'Контрудар по центру.', en: 'Challenge e4.' }, hint: { ru: 'Ход d5.', en: 'Play d5.' } },
          { san: 'Nc3', explain: { ru: 'Развилка! Белые защищают e4 конём.', en: 'Branch point! White defends e4 with the knight.' } },
          {
            san: 'dxe4',
            explain: { ru: 'Снимаем напряжение, выманивая белого коня в центр под наш темповый выход слона.', en: 'Release the tension, luring White’s knight to e4 where our bishop can attack it.' },
            hint: { ru: 'Забери центральную пешку белых.', en: 'Capture the e4 pawn.' },
          },
          { san: 'Nxe4', explain: { ru: 'Белый конь занял центр.', en: 'White recaptures in the center.' } },
          {
            san: 'Bf5',
            explain: { ru: 'Выводим слона с темпом, нападая на коня e4!', en: 'Develop the bishop with tempo, attacking the e4 knight!' },
            hint: { ru: 'Выведи белопольного слона с нападением на коня e4.', en: 'Develop your light-squared bishop attacking e4.' },
          },
          { san: 'Ng3', explain: { ru: 'Белые отступают конём и контратакуют нашего слона f5.', en: 'White retreats and hits your f5 bishop.' } },
          {
            san: 'Bg6',
            explain: { ru: 'Остаёмся на важной диагонали h7–b1.', en: 'Stay on the active h7–b1 diagonal.' },
            hint: { ru: 'Отступи слоном, сохраняя диагональ.', en: 'Retreat the bishop along the diagonal.' },
          },
          {
            san: 'h4',
            explain: {
              ru: 'ВНИМАНИЕ! Белые грозят поймать слона ходом 6.h5! Срочно делаем форточку!',
              en: 'ALERT! White threatens to trap your bishop with 6.h5! Create an escape square right now!',
            },
            arrows: [{ from: 'h4', to: 'h5', kind: 'warn' }],
          },
          {
            san: 'h6',
            explain: {
              ru: 'Точный рефлекс! Открываем слону спасительное поле h7, после чего спокойно играем Nd7, e6, Ngf6.',
              en: 'Essential reflex! Opens the h7 hideout for your bishop; next come Nd7, e6, Ngf6.',
            },
            hint: { ru: 'Открой слону g6 дорогу для отступления на h7!', en: 'Give your g6 bishop a safe retreat square on h7!' },
            targets: ['h7'],
          },
        ],
      },
      {
        id: 'ck-exchange',
        name: { ru: 'Разменный вариант (3.exd5)', en: 'Exchange Variation (3.exd5)' },
        triggerMove: '3.exd5',
        triggerText: { ru: 'Если белые меняются в центре 3.exd5', en: 'When White exchanges with 3.exd5' },
        goal: {
          ru: 'Все лёгкие фигуры чёрных вышли на активные позиции, линия c открыта, игра полностью уравнена!',
          en: 'All minor pieces are active, the c-file is yours, and Black stands comfortably!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White opens e4.' } },
          { san: 'c6', explain: { ru: 'Каро-Канн.', en: 'Caro-Kann.' }, hint: { ru: 'Ход c6.', en: 'Play c6.' } },
          { san: 'd4', explain: { ru: 'Центр.', en: 'Center.' } },
          { san: 'd5', explain: { ru: 'Удар по e4.', en: 'Strike e4.' }, hint: { ru: 'Ход d5.', en: 'Play d5.' } },
          { san: 'exd5', explain: { ru: 'Развилка! Белые упрощают центр.', en: 'Branch point! White trades in the center.' } },
          {
            san: 'cxd5',
            explain: { ru: 'Возвращаем пешку: у нас открылась полуоткрытая линия c и отличное поле c6 для коня!', en: 'Recapture: you gain a half-open c-file and the c6 square for your knight!' },
            hint: { ru: 'Забери на d5 пешкой.', en: 'Recapture on d5.' },
          },
          { san: 'Bd3', explain: { ru: 'Белые нацеливают слона на королевский фланг.', en: 'White aims the bishop at the kingside.' } },
          {
            san: 'Nc6',
            explain: { ru: 'Развиваем коня с мгновенным нападением на пешку d4!', en: 'Develop the knight immediately attacking d4!' },
            hint: { ru: 'Выведи коня с нападением на пешку d4.', en: 'Develop a knight attacking d4.' },
          },
          { san: 'c3', explain: { ru: 'Белые защищают d4.', en: 'White guards d4.' } },
          {
            san: 'Nf6',
            explain: { ru: 'Развиваем второго коня, контролируя центр.', en: 'Develop the second knight controlling the center.' },
            hint: { ru: 'Выведи королевского коня.', en: 'Develop the kingside knight.' },
          },
          { san: 'Bf4', explain: { ru: 'Белые выводят слона.', en: 'White develops the bishop.' } },
          {
            san: 'Bg4',
            explain: {
              ru: 'И снова правило Каро-Канна: выпускаем слона на активную связку ДО хода e6!',
              en: 'Again the Caro-Kann rule: bring the c8 bishop out to an active square BEFORE playing e6!',
            },
            hint: { ru: 'Выведи белопольного слона на активную диагональ до e6.', en: 'Develop the light-squared bishop actively before e6.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 6. SICILIAN DEFENSE (BLACK)
  // =========================================================================
  {
    id: 'sicilian',
    eco: 'B90',
    color: 'b',
    difficulty: 2,
    name: { ru: 'Сицилианская защита', en: 'Sicilian Defense' },
    tagline: {
      ru: 'Главное оружие на победу чёрными против 1.e4: асимметрия и острая контригра.',
      en: 'Black’s sharpest fighting weapon against 1.e4: asymmetry and counterattack.',
    },
    memoryRule: {
      ru: 'На 2.Nf3 + 3.d4 меняй cxd4 → Nf6 → a6 (Найдорф!); на 2.c3 (Алапин) сразу бей по центру 2…d5!; на 2.Nc3 фианкеттируй Nc6 → g6 → Bg7!',
      en: 'Vs 2.Nf3 + 3.d4 trade cxd4 → Nf6 → a6 (Najdorf); vs 2.c3 (Alapin) strike immediately with 2…d5!; vs 2.Nc3 fianchetto Nc6 → g6 → Bg7!',
    },
    previewFen: 'rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6',
    branches: [
      {
        id: 'sic-open',
        name: { ru: 'Открытая Сицилианка (Найдорф)', en: 'Open Sicilian (Najdorf)' },
        triggerMove: '2.Nf3 & 3.d4',
        triggerText: { ru: 'Если белые вскрывают центр 2.Nf3 и 3.d4', en: 'When White opens the center with 2.Nf3 and 3.d4' },
        goal: {
          ru: 'Классическая табия Найдорфа: 2 центральные пешки против одной, полуоткрытая линия c и поле b5 под контролем!',
          en: 'Iconic Najdorf tabiya: extra central pawn, open c-file, and b5 fully locked down!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые начинают с e4.', en: 'White plays e4.' } },
          {
            san: 'c5',
            explain: { ru: 'Берём под контроль d4 фланговой пешкой: если белые пойдут d4, мы отдадим фланговую пешку за их центральную!', en: 'Fight for d4 with a wing pawn — trading your c-pawn for White’s d-pawn gives you a central majority!' },
            hint: { ru: 'Сделай асимметричный сицилианский ход пешкой c.', en: 'Play the asymmetrical Sicilian c-pawn move.' },
            targets: ['d4'],
          },
          { san: 'Nf3', explain: { ru: 'Белые готовят d4.', en: 'White prepares d4.' } },
          {
            san: 'd6',
            explain: { ru: 'Контролируем поле e5 (чтобы на …Nf6 белые не прогнали коня ходом e5!) и открываем слона c8.', en: 'Control e5 so White can’t kick your f6 knight with e5, and open the c8 bishop.' },
            hint: { ru: 'Возьми под контроль поле e5 короткой центральной пешкой.', en: 'Control e5 with the d-pawn.' },
            targets: ['e5'],
          },
          { san: 'd4', explain: { ru: 'Развилка! Белые вскрывают Открытую Сицилианку.', en: 'Branch point! White enters the Open Sicilian.' } },
          {
            san: 'cxd4',
            explain: { ru: 'Всегда меняем фланговую пешку на центральную! Открываем линию c для будущей ладьи.', en: 'Always trade your wing pawn for White’s central d-pawn and open the c-file!' },
            hint: { ru: 'Разменяй фланговую пешку на центральную d4.', en: 'Trade the c-pawn for the central d4 pawn.' },
          },
          { san: 'Nxd4', explain: { ru: 'Белый конь занимает центр.', en: 'White’s knight lands on d4.' } },
          {
            san: 'Nf6',
            explain: { ru: 'Развиваем коня с темпом — атакуем пешку e4 и заставляем белых закрыться конём c3.', en: 'Develop with tempo, attacking e4 and forcing Nc3.' },
            hint: { ru: 'Выведи коня с нападением на e4.', en: 'Develop your knight attacking e4.' },
          },
          { san: 'Nc3', explain: { ru: 'Белые защищают e4.', en: 'White defends e4.' } },
          {
            san: 'a6',
            explain: {
              ru: 'Знаменитый ход Найдорфа! Одним движением запрещаем белым коням и слону вторгаться на b5 и готовим …e5 или …b5.',
              en: 'The famous Najdorf move! Stops every White piece from using b5 and prepares …e5 or …b5.',
            },
            hint: { ru: 'Отбери у белых фигур поле b5 и подготовь контригру на ферзевом фланге.', en: 'Take away the b5 square from White’s pieces.' },
            targets: ['b5'],
          },
        ],
      },
      {
        id: 'sic-alapin',
        name: { ru: 'Анти-Алапин (2.c3)', en: 'Countering the Alapin (2.c3)' },
        triggerMove: '2.c3',
        triggerText: { ru: 'Если белые избегают теории ходом 2.c3', en: 'When White sidelines with 2.c3' },
        goal: {
          ru: 'Ты не дал белым построить центр c3+d4 и мгновенно уравнял с активными фигурами!',
          en: 'You denied White an easy pawn center and equalized effortlessly!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'c5', explain: { ru: 'Сицилианская защита.', en: 'Sicilian Defense.' }, hint: { ru: 'Ход c5.', en: 'Play c5.' } },
          {
            san: 'c3',
            explain: {
              ru: 'Развилка! Вариант Алапина: белые хотят построить центр d4 с пешкой c3, но при этом ОТНЯЛИ поле c3 у собственного коня!',
              en: 'Branch point! The Alapin prepares d4, but steals c3 from White’s own knight!',
            },
          },
          {
            san: 'd5',
            explain: {
              ru: 'Мгновенный удар по центру! Поскольку конь b1 не может встать на c3 и прогнать нашего ферзя с d5, мы смело бьём в центр на 2-м ходу!',
              en: 'Immediate central strike! Since White’s knight can’t jump to c3 to kick your queen from d5, 2…d5 works like magic!',
            },
            hint: { ru: 'Поле c3 занято пешкой — смело ударь по центру ходом d5!', en: 'c3 is blocked by a pawn — strike the center immediately!' },
          },
          { san: 'exd5', explain: { ru: 'Белые забирают пешку.', en: 'White captures.' } },
          {
            san: 'Qxd5',
            explain: { ru: 'Забираем ферзём! Конь не может напасть с c3, так что ферзь в центре абсолютно неуязвим.', en: 'Recapture with the queen — no Nc3 to harass it!' },
            hint: { ru: 'Смело забери на d5 ферзём.', en: 'Recapture on d5 with your queen.' },
          },
          { san: 'd4', explain: { ru: 'Белые пытаются перехватить центр.', en: 'White challenges the center.' } },
          {
            san: 'Nf6',
            explain: { ru: 'Спокойно развиваем коня и усиливаем контроль над d5 и e4.', en: 'Develop the knight reinforcing d5 and e4.' },
            hint: { ru: 'Выведи королевского коня.', en: 'Develop the kingside knight.' },
          },
          { san: 'Nf3', explain: { ru: 'Белые развиваются.', en: 'White develops.' } },
          {
            san: 'e6',
            explain: { ru: 'Укрепляем центр и открываем слона f8 — у чёрных комфортная, свободная игра.', en: 'Solidify and open the f8 bishop — Black is completely comfortable.' },
            hint: { ru: 'Открой чернопольного слона коротким ходом пешки.', en: 'Free the dark-squared bishop.' },
          },
        ],
      },
      {
        id: 'sic-closed',
        name: { ru: 'Закрытая Сицилианка (2.Nc3)', en: 'Closed Sicilian (2.Nc3)' },
        triggerMove: '2.Nc3',
        triggerText: { ru: 'Если белые играют закрыто 2.Nc3 и 3.g3', en: 'When White plays the Closed Sicilian 2.Nc3 & 3.g3' },
        goal: {
          ru: 'Твой слон g7 простреливает всю большую диагональ, а ты готов наступать на ферзевом фланге (…Rb8, …b5)!',
          en: 'Your g7 bishop rules the long diagonal while you prepare queenside expansion (…Rb8, …b5)!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'c5', explain: { ru: 'Сицилианская защита.', en: 'Sicilian Defense.' }, hint: { ru: 'Ход c5.', en: 'Play c5.' } },
          { san: 'Nc3', explain: { ru: 'Развилка! Закрытая Сицилианка: белые не торопятся с d4.', en: 'Branch point! Closed Sicilian — White delays d4.' } },
          {
            san: 'Nc6',
            explain: { ru: 'Занимаем контроль над центральным полем d4.', en: 'Clamp down on the central d4 square.' },
            hint: { ru: 'Усиль контроль над d4 ферзевым конём.', en: 'Control d4 with your queenside knight.' },
            targets: ['d4'],
          },
          { san: 'g3', explain: { ru: 'Белые готовят фианкетто Bg2.', en: 'White prepares Bg2.' } },
          {
            san: 'g6',
            explain: { ru: 'Отвечаем встречным фианкетто: наш слон g7 станет главным снайпером на диагонали a1–h8!', en: 'Mirror with g6: your g7 bishop will dominate the long a1–h8 diagonal!' },
            hint: { ru: 'Подготовь вывод чернопольного слона на большую диагональ.', en: 'Prepare to fianchetto your dark-squared bishop.' },
          },
          { san: 'Bg2', explain: { ru: 'Белый слон выходит на g2.', en: 'White places the bishop on g2.' } },
          {
            san: 'Bg7',
            explain: { ru: 'Слон на g7 вместе с конём c6 и пешкой c5 намертво зажимают поле d4!', en: 'Together with Nc6 and c5, your g7 bishop puts an iron grip on d4!' },
            hint: { ru: 'Поставь слона на большую диагональ.', en: 'Place the bishop on the long diagonal.' },
            arrows: [{ from: 'g7', to: 'd4', kind: 'idea' }],
          },
          { san: 'd3', explain: { ru: 'Белые укрепляют e4.', en: 'White reinforces e4.' } },
          {
            san: 'd6',
            explain: { ru: 'Открываем слона c8 и запрещаем e5. Дальше …e6, …Nge7, …O-O и штурм …b5!', en: 'Open the c8 bishop and stop e5; next …e6, …Nge7, …O-O, and …b5!' },
            hint: { ru: 'Открой слона c8 и прикрой e5.', en: 'Free the c8 bishop and cover e5.' },
          },
        ],
      },
    ],
  },

  // =========================================================================
  // 7. FRENCH DEFENSE (BLACK)
  // =========================================================================
  {
    id: 'french',
    eco: 'C02',
    color: 'b',
    difficulty: 2,
    name: { ru: 'Французская защита', en: 'French Defense' },
    tagline: {
      ru: 'Упругая контратака по центру: заманиваем белые пешки вперёд и подрываем их с фланга.',
      en: 'Resilient counterattack: invite White’s center forward, then dismantle it with …c5.',
    },
    memoryRule: {
      ru: 'Твой главный таран во Французской — ход …c5 по базе d4! На 3.e5 играй c5 → Nc6 → Qb6; на 3.Nc3 вымани 4.e5 ходом 3…Nf6 и бей c5; на 3.exd5 спокойно развивайся Bd6 → Nf6 → O-O.',
      en: 'Your battering ram in the French is …c5 against d4! Vs 3.e5 play c5 → Nc6 → Qb6; vs 3.Nc3 provoke e5 with 3…Nf6 then strike c5; vs 3.exd5 develop cleanly.',
    },
    previewFen: 'r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R w KQkq - 3 6',
    branches: [
      {
        id: 'fr-advance',
        name: { ru: 'Закрытый вариант (3.e5)', en: 'Advance Variation (3.e5)' },
        triggerMove: '3.e5',
        triggerText: { ru: 'Если белые сразу толкают 3.e5', en: 'When White pushes 3.e5 immediately' },
        goal: {
          ru: 'Ты навалился на пешку d4 всеми силами (c5, Nc6, Qb6) и давишь на b2!',
          en: 'Maximum pressure on White’s d4 base (c5, Nc6, Qb6) while eyeing b2!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'e6', explain: { ru: 'Готовим удар d5.', en: 'Prepare d5.' }, hint: { ru: 'Подготовь d5 ходом e6.', en: 'Prepare d5 with e6.' } },
          { san: 'd4', explain: { ru: 'Белые захватывают центр.', en: 'White takes the center.' } },
          { san: 'd5', explain: { ru: 'Нападаем на пешку e4.', en: 'Attack e4.' }, hint: { ru: 'Ударь по центру ходом d5.', en: 'Strike the center with d5.' } },
          { san: 'e5', explain: { ru: 'Развилка! Белые фиксируют пешечную цепь — пора ломать её основание d4!', en: 'Branch point! White locks the center — time to smash the base on d4!' }, targets: ['d4'] },
          {
            san: 'c5',
            explain: { ru: 'Обязательный и немедленный подрыв базы цепи! Без …c5 чёрные задохнутся в тесноте.', en: 'Mandatory break at the base of the pawn chain! Without …c5 Black gets suffocated.' },
            hint: { ru: 'Немедленно атакуй основание цепи белых (пешку d4)!', en: 'Immediately attack the base of White’s pawn chain on d4!' },
            arrows: [{ from: 'c5', to: 'd4', kind: 'idea' }],
          },
          { san: 'c3', explain: { ru: 'Белые укрепляют d4.', en: 'White reinforces d4.' } },
          {
            san: 'Nc6',
            explain: { ru: 'Подключаем вторую фигуру к осаде d4.', en: 'Add a second attacker to d4.' },
            hint: { ru: 'Добавь давление на d4 ферзевым конём.', en: 'Increase pressure on d4 with your knight.' },
          },
          { san: 'Nf3', explain: { ru: 'Белые защищают d4 конём.', en: 'White adds a defender to d4.' } },
          {
            san: 'Qb6',
            explain: {
              ru: 'Классическая связка ходов Французской: ферзь атакует d4 в третий раз и одновременно давит на b2, приковывая белого слона c1 к защите!',
              en: 'Classic French trio (c5 + Nc6 + Qb6): triple-attack d4 AND hit b2, tying down White’s c1 bishop!',
            },
            hint: { ru: 'Подключи ферзя к атаке на d4 и одновременно создай давление на b2!', en: 'Bring your queen to pile up on d4 and pressure b2!' },
            arrows: [
              { from: 'b6', to: 'd4', kind: 'idea' },
              { from: 'b6', to: 'b2', kind: 'idea' },
            ],
          },
        ],
      },
      {
        id: 'fr-classical',
        name: { ru: 'Классический вариант (3.Nc3)', en: 'Classical Variation (3.Nc3)' },
        triggerMove: '3.Nc3',
        triggerText: { ru: 'Если белые защищают e4 ходом 3.Nc3', en: 'When White defends e4 with 3.Nc3' },
        goal: {
          ru: 'Ты спровоцировал e5+f4 и нанёс фирменный контрудар …c5 по центру!',
          en: 'You provoked e5+f4 and launched the signature …c5 counterstrike!',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'e6', explain: { ru: 'Французская защита.', en: 'French Defense.' }, hint: { ru: 'Ход e6.', en: 'Play e6.' } },
          { san: 'd4', explain: { ru: 'Центр.', en: 'Center.' } },
          { san: 'd5', explain: { ru: 'Атакуем e4.', en: 'Attack e4.' }, hint: { ru: 'Ход d5.', en: 'Play d5.' } },
          { san: 'Nc3', explain: { ru: 'Развилка! Белые защищают e4 конём.', en: 'Branch point! White defends e4 with Nc3.' } },
          {
            san: 'Nf6',
            explain: { ru: 'Второй удар по пешке e4! Вынуждаем белых либо двинуть e5, либо отдать пару слонов.', en: 'Second attack on e4, forcing White to show their hand!' },
            hint: { ru: 'Напади на e4 второй раз — развивай коня.', en: 'Attack e4 a second time with your knight.' },
          },
          { san: 'e5', explain: { ru: 'Белые гонят нашего коня.', en: 'White kicks the knight.' } },
          {
            san: 'Nfd7',
            explain: { ru: 'Отходим на d7 — отсюда конь прикрывает e5, готовит …c5 и не мешает ферзю.', en: 'Retreat to d7: eyes e5, supports …c5, and keeps the queen’s diagonal open.' },
            hint: { ru: 'Уведи коня на поле, откуда он поддержит подрыв …c5.', en: 'Retreat the knight to support …c5.' },
          },
          { san: 'f4', explain: { ru: 'Белые строят мощную стену d4–e5–f4 (вариант Стейница).', en: 'White builds the Steinitz pawn wall d4–e5–f4.' } },
          {
            san: 'c5',
            explain: { ru: 'Как всегда во Французской — немедленно рушим центр ходом …c5!', en: 'As always in the French — immediately smash the center with …c5!' },
            hint: { ru: 'Нанеси главный французский удар по d4!', en: 'Launch the key French break against d4!' },
          },
          { san: 'Nf3', explain: { ru: 'Белые развиваются.', en: 'White develops.' } },
          {
            san: 'Nc6',
            explain: { ru: 'Наращиваем давление на d4 — у чёрных отличная контригра!', en: 'Pile more pressure onto d4 — great counterplay!' },
            hint: { ru: 'Подключи второго коня к атаке на d4.', en: 'Bring the other knight into the attack on d4.' },
          },
        ],
      },
      {
        id: 'fr-exchange',
        name: { ru: 'Разменный вариант (3.exd5)', en: 'Exchange Variation (3.exd5)' },
        triggerMove: '3.exd5',
        triggerText: { ru: 'Если белые сразу меняются 3.exd5', en: 'When White trades immediately with 3.exd5' },
        goal: {
          ru: 'Никакого запертого слона c8! Быстрое гармоничное развитие и полная свобода.',
          en: 'No locked-in c8 bishop! Fast, harmonious development and complete equality.',
        },
        steps: [
          { san: 'e4', explain: { ru: 'Белые играют e4.', en: 'White plays e4.' } },
          { san: 'e6', explain: { ru: 'Французская защита.', en: 'French Defense.' }, hint: { ru: 'Ход e6.', en: 'Play e6.' } },
          { san: 'd4', explain: { ru: 'Центр.', en: 'Center.' } },
          { san: 'd5', explain: { ru: 'Удар по e4.', en: 'Strike e4.' }, hint: { ru: 'Ход d5.', en: 'Play d5.' } },
          { san: 'exd5', explain: { ru: 'Развилка! Белые сами освобождают нам белопольного слона.', en: 'Branch point! White voluntarily frees your c8 bishop.' } },
          {
            san: 'exd5',
            explain: { ru: 'Забираем пешкой: открылась линия e и дорога обоим нашим слонам!', en: 'Recapture: the e-file and both bishop diagonals are wide open!' },
            hint: { ru: 'Отыграй пешку на d5.', en: 'Recapture on d5.' },
          },
          { san: 'Nf3', explain: { ru: 'Белые развиваются.', en: 'White develops.' } },
          {
            san: 'Bd6',
            explain: { ru: 'Ставим слона на активную диагональ (прицел на h2) — в симметрии важна активность!', en: 'Place the bishop actively aimed at h2!' },
            hint: { ru: 'Выведи чернопольного слона на самую активную диагональ.', en: 'Develop your dark-squared bishop to its most active diagonal.' },
          },
          { san: 'Bd3', explain: { ru: 'Белые отвечают тем же.', en: 'White mirrors.' } },
          { san: 'Nf6', explain: { ru: 'Развиваем коня и готовим рокировку.', en: 'Develop the knight and prepare to castle.' }, hint: { ru: 'Выведи королевского коня.', en: 'Develop the kingside knight.' } },
          { san: 'O-O', explain: { ru: 'Рокировка белых.', en: 'White castles.' } },
          { san: 'O-O', explain: { ru: 'Завершаем рокировку с полностью свободной и равной игрой.', en: 'Castle into a completely free, active position.' }, hint: { ru: 'Сделай рокировку.', en: 'Castle your king.' } },
        ],
      },
    ],
  },

  // =========================================================================
  // 8. KING'S INDIAN DEFENSE (BLACK)
  // =========================================================================
  {
    id: 'kings-indian',
    eco: 'E90',
    color: 'b',
    difficulty: 3,
    name: { ru: 'Староиндийская защита', en: 'King’s Indian Defense' },
    tagline: {
      ru: 'Универсальная боевая система против 1.d4: сначала домик Bg7 + O-O, затем взрыв в центре!',
      en: 'Dynamic universal weapon against 1.d4: fianchetto & castle first, then blow up the center!',
    },
    memoryRule: {
      ru: 'Первые 5 ходов почти всегда одни: Nf6 → g6 → Bg7 → d6 → O-O! Дальше решаешь, чем взрывать центр: против классики e4 бей …e5!; против Лондона или Земиша (f3) бей …c5!',
      en: 'First 5 moves are nearly automatic: Nf6 → g6 → Bg7 → d6 → O-O! Then choose your central break: …e5! vs classical e4; …c5! vs London or Sämisch (f3)!',
    },
    previewFen: 'rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N2N2/PP2BPPP/R1BQK2R w KQ - 0 7',
    branches: [
      {
        id: 'kid-classic',
        name: { ru: 'Классический подрыв …e5!', en: 'Classical …e5 Break' },
        triggerMove: '4.e4 & 6.Be2',
        triggerText: { ru: 'Если белые строят большой центр c4–d4–e4', en: 'When White builds the big c4–d4–e4 center' },
        goal: {
          ru: 'Ты взорвал центр ходом …e5! Если белые закроют d5, тебя ждёт знаменитая атака на короля ходами …f5–f4!',
          en: 'Center challenged with …e5! If White closes with d5, launch the famous …f5–f4 kingside storm!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Белые открывают d4.', en: 'White opens with d4.' } },
          { san: 'Nf6', explain: { ru: 'Контролируем e4 и сохраняем гибкость.', en: 'Control e4 flexibly.' }, hint: { ru: 'Выведи королевского коня.', en: 'Develop the kingside knight.' } },
          { san: 'c4', explain: { ru: 'Белые захватывают ферзевый фланг.', en: 'White expands with c4.' } },
          { san: 'g6', explain: { ru: 'Готовим короля староиндийской — слона на g7.', en: 'Prepare the mighty King’s Indian bishop on g7.' }, hint: { ru: 'Открой фианкетто для слона f8.', en: 'Prepare to fianchetto the f8 bishop.' } },
          { san: 'Nc3', explain: { ru: 'Белые готовят e4.', en: 'White prepares e4.' } },
          { san: 'Bg7', explain: { ru: 'Слон выходит на главную диагональ.', en: 'Bishop takes the long diagonal.' }, hint: { ru: 'Поставь слона на g7.', en: 'Place the bishop on g7.' } },
          { san: 'e4', explain: { ru: 'Развилка! Белые построили огромный центр — отдадим им его ненадолго, чтобы потом взорвать!', en: 'Branch point! White builds a huge center — now prepare to blow it up!' } },
          {
            san: 'd6',
            explain: { ru: 'Обязательно d6 ДО …e5: берём под контроль e5 и готовим подрыв!', en: 'Always d6 BEFORE …e5 to support the break and keep e5 protected!' },
            hint: { ru: 'Подготовь будущий удар …e5 короткой пешкой.', en: 'Support the upcoming …e5 break with d6.' },
          },
          { san: 'Nf3', explain: { ru: 'Белые развиваются.', en: 'White develops.' } },
          { san: 'O-O', explain: { ru: 'Сначала прячем короля в крепость, и только потом открываем огонь!', en: 'Castle into safety first — then strike!' }, hint: { ru: 'Сначала сделай рокировку!', en: 'Castle first!' } },
          { san: 'Be2', explain: { ru: 'Классическая система белых.', en: 'White’s Classical setup.' } },
          {
            san: 'e5',
            explain: {
              ru: 'Взрыв центра! Если 7.d5 — мы готовим …Nh5 и таран …f5–f4 на белого короля. Если 7.dxe5 dxe5 — отличная равная игра!',
              en: 'Strike the center! After 7.d5, launch …Nh5 and …f5–f4 straight at White’s king!',
            },
            hint: { ru: 'Король в безопасности — время взорвать центр пешкой e!', en: 'King is safe — strike the center with your e-pawn!' },
            arrows: [{ from: 'e5', to: 'd4', kind: 'idea' }],
          },
        ],
      },
      {
        id: 'kid-london',
        name: { ru: 'Против Лондонской системы (2.Bf4)', en: 'Against the London (2.Bf4)' },
        triggerMove: '2.Bf4',
        triggerText: { ru: 'Если белые играют Лондонскую 2.Bf4 вместо 2.c4', en: 'When White plays the London 2.Bf4 instead of 2.c4' },
        goal: {
          ru: 'Ты использовал ту же привычную расстановку и нанёс удар …c5 по центру белых!',
          en: 'Same comfortable setup, now striking White’s pyramid with …c5!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Белые играют d4.', en: 'White opens d4.' } },
          { san: 'Nf6', explain: { ru: 'Староиндийский конь.', en: 'King’s Indian knight.' }, hint: { ru: 'Конь на f6.', en: 'Knight to f6.' } },
          { san: 'Bf4', explain: { ru: 'Развилка! Белые выбирают Лондонскую систему.', en: 'Branch point! White chooses the London System.' } },
          { san: 'g6', explain: { ru: 'Наша схема работает и здесь — строим фианкетто!', en: 'Your setup works here too — fianchetto!' }, hint: { ru: 'Ход g6.', en: 'Play g6.' } },
          { san: 'e3', explain: { ru: 'Белые закрывают пирамиду.', en: 'White builds the pyramid.' } },
          { san: 'Bg7', explain: { ru: 'Слон на g7.', en: 'Bishop to g7.' }, hint: { ru: 'Слон на g7.', en: 'Bishop to g7.' } },
          { san: 'Nf3', explain: { ru: 'Развитие белых.', en: 'White develops.' } },
          { san: 'O-O', explain: { ru: 'Быстрая рокировка.', en: 'Fast castling.' }, hint: { ru: 'Сделай рокировку.', en: 'Castle.' } },
          { san: 'h3', explain: { ru: 'Белые делают форточку своему слону f4.', en: 'White makes a hideout on h2 for Bf4.' } },
          { san: 'd6', explain: { ru: 'Готовим удар по центру (…c5 или …Nbd7 + …e5).', en: 'Prepare a central strike (…c5 or …e5).' }, hint: { ru: 'Ход d6.', en: 'Play d6.' } },
          { san: 'Be2', explain: { ru: 'Белые готовят рокировку.', en: 'White prepares to castle.' } },
          {
            san: 'c5',
            explain: {
              ru: 'Против Лондона (где нет белой пешки на c4) удар …c5 особенно силён: вскрываем диагональ слону g7 и давим на d4 и b2!',
              en: 'Against the London, …c5 is super effective: opens the g7 bishop and pressures d4 and b2!',
            },
            hint: { ru: 'Атакуй центр белых с ферзевого фланга — открой слона g7!', en: 'Strike White’s center from the queenside to unleash your g7 bishop!' },
            arrows: [{ from: 'g7', to: 'b2', kind: 'idea' }],
          },
        ],
      },
      {
        id: 'kid-samisch',
        name: { ru: 'Против системы Земиша (5.f3)', en: 'Against the Sämisch (5.f3)' },
        triggerMove: '5.f3',
        triggerText: { ru: 'Если белые укрепляют e4 ходом 5.f3 (готовя штурм короля)', en: 'When White cements e4 with 5.f3' },
        goal: {
          ru: 'Ты встретил тяжёлую схему белых острым подрывом …c5 по центру, не дав им спокойно рокировать в длинную!',
          en: 'You hit White’s heavy setup with a sharp …c5 break before they can castle queenside!',
        },
        steps: [
          { san: 'd4', explain: { ru: 'Белые играют d4.', en: 'White plays d4.' } },
          { san: 'Nf6', explain: { ru: 'Конь f6.', en: 'Knight f6.' }, hint: { ru: 'Конь f6.', en: 'Knight f6.' } },
          { san: 'c4', explain: { ru: 'Белые играют c4.', en: 'White plays c4.' } },
          { san: 'g6', explain: { ru: 'Фианкетто.', en: 'Fianchetto.' }, hint: { ru: 'Пешка g6.', en: 'Pawn g6.' } },
          { san: 'Nc3', explain: { ru: 'Конь c3.', en: 'Knight c3.' } },
          { san: 'Bg7', explain: { ru: 'Слон g7.', en: 'Bishop g7.' }, hint: { ru: 'Слон g7.', en: 'Bishop g7.' } },
          { san: 'e4', explain: { ru: 'Большой центр.', en: 'Big center.' } },
          { san: 'd6', explain: { ru: 'Ход d6.', en: 'Play d6.' }, hint: { ru: 'Пешка d6.', en: 'Pawn d6.' } },
          {
            san: 'f3',
            explain: {
              ru: 'Развилка! Система Земиша: белые намертво укрепили e4 и готовят Be3, Qd2, O-O-O и штурм на твоего короля!',
              en: 'Branch point! The Sämisch cements e4 and prepares Be3, Qd2, O-O-O, and a kingside attack!',
            },
          },
          { san: 'O-O', explain: { ru: 'Спокойно рокируем.', en: 'Castle cleanly.' }, hint: { ru: 'Сделай рокировку.', en: 'Castle.' } },
          { san: 'Be3', explain: { ru: 'Белые защищают d4 и готовят Qd2.', en: 'White backs up d4 and prepares Qd2.' } },
          {
            san: 'c5',
            explain: {
              ru: 'Поскольку белые затормозили развитие королевского фланга ходом f3, немедленно вскрываем центр ходом …c5 — это гамбит Земиша с мощнейшей активностью слона g7!',
              en: 'Since f3 slowed White’s development, strike the center right now with …c5 to unleash your g7 bishop!',
            },
            hint: { ru: 'Белые отстали в развитии из-за f3 — вскрой центр ходом …c5!', en: 'White lagged in development after f3 — blast the center open with …c5!' },
            arrows: [{ from: 'c5', to: 'd4', kind: 'idea' }],
          },
        ],
      },
    ],
  },
];
